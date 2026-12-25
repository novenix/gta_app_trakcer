import { CSV_COLUMNS, classifyMacros, isSafeHttpUrl } from './config.js';
import { clampMapUnits, gameToMapUnits, mapUnitsToGame } from './utils/map-coords.js';

/**
 * Elimina acentos para permitir búsqueda tolerante (ej. "camion" encuentra "camión").
 */
export function normalizeForSearch(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Parsea texto CSV completo conforme a RFC-4180 (comillas dobles, comillas escapadas "",
 * saltos de línea dentro de comillas, CRLF/LF y UTF-8 BOM).
 */
export function parseCsvMatrix(rawText) {
  const text = String(rawText || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (inQuotes) {
    throw new Error('El CSV tiene comillas sin cerrar. Revisa el formato antes de continuar.');
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  // Filtrar líneas totalmente vacías al final
  return rows.filter((r) => r.length > 1 || (r.length === 1 && r[0].trim() !== ''));
}

function parseDateSortKey(fechaNota) {
  const match = String(fechaNota || '').match(/(\d{1,2})\/(\d{1,2})/);
  if (!match) return 0;
  const day = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  return month * 100 + day;
}

function splitTitleAttribution(title) {
  const idx = title.lastIndexOf(' | ');
  if (idx <= 0) {
    return { cleanTitle: title, sourceAttribution: '' };
  }
  return {
    cleanTitle: title.slice(0, idx).trim(),
    sourceAttribution: title.slice(idx + 3).trim(),
  };
}

/**
 * Parsea y normaliza el CSV al catálogo de actividades tipado de la app.
 */
export function parseActivitiesCsv(rawText) {
  const matrix = parseCsvMatrix(rawText);
  if (matrix.length < 2) {
    throw new Error('El archivo CSV está vacío o no contiene filas de datos.');
  }

  const headers = matrix[0].map((h) => h.trim());
  const missingCols = CSV_COLUMNS.filter((col) => !headers.includes(col));
  if (missingCols.length > 0) {
    throw new Error(`Faltan columnas obligatorias en el CSV: ${missingCols.join(', ')}`);
  }

  const colIdx = Object.fromEntries(headers.map((h, i) => [h, i]));
  const items = [];
  const seenIds = new Set();

  for (let r = 1; r < matrix.length; r += 1) {
    const row = matrix[r];
    const read = (col) => String(row[colIdx[col]] ?? '').trim();

    const rawId = read('id');
    const id = Number.parseInt(rawId, 10);
    if (!Number.isFinite(id) || id <= 0) {
      throw new Error(`Fila ${r + 1}: columna "id" inválida ("${rawId}").`);
    }
    if (seenIds.has(id)) {
      throw new Error(`ID duplicado en el CSV: #${id}. Cada fila debe tener un id único.`);
    }
    seenIds.add(id);

    const rawTitle = read('titulo_o_tema');
    const title = rawTitle || `Actividad #${id} (Sin título)`;
    const { cleanTitle, sourceAttribution } = splitTitleAttribution(title);
    const linkOriginal = read('link_original');
    const estadoAcceso = read('estado_acceso');
    const categoria = read('categoria') || 'desconocida';
    const infoRelacionados = read('info_adicional_duplicados_relacionados');
    const fechaNotaUsuario = read('fecha_nota_usuario');

    let thumbnailUrl = '';
    for (const optCol of ['imagen_url', 'miniatura', 'thumbnail', 'og_image']) {
      if (colIdx[optCol] !== undefined) {
        const candidate = read(optCol);
        if (isSafeHttpUrl(candidate)) {
          thumbnailUrl = candidate;
          break;
        }
      }
    }

    let csvCoords = null;
    const rawGx = colIdx.coord_gx !== undefined ? Number.parseFloat(read('coord_gx')) : Number.NaN;
    const rawGy = colIdx.coord_gy !== undefined ? Number.parseFloat(read('coord_gy')) : Number.NaN;
    const rawX = colIdx.coord_x !== undefined ? Number.parseFloat(read('coord_x')) : Number.NaN;
    const rawY = colIdx.coord_y !== undefined ? Number.parseFloat(read('coord_y')) : Number.NaN;
    if (Number.isFinite(rawGx) && Number.isFinite(rawGy)) {
      const mapped = gameToMapUnits(rawGx, rawGy);
      csvCoords = { x: mapped.x, y: mapped.y, gx: Math.round(rawGx), gy: Math.round(rawGy) };
    } else if (Number.isFinite(rawX) && Number.isFinite(rawY)) {
      const mapped = clampMapUnits(rawX, rawY);
      const { gx, gy } = mapUnitsToGame(mapped.x, mapped.y);
      csvCoords = { x: mapped.x, y: mapped.y, gx, gy };
    }

    const baseItem = {
      id,
      idKey: String(id),
      fechaNotaUsuario,
      dateSortKey: parseDateSortKey(fechaNotaUsuario),
      linkOriginal,
      hasSafeUrl: isSafeHttpUrl(linkOriginal),
      thumbnailUrl,
      csvCoords,
      plataforma: read('plataforma') || 'nota',
      estadoAcceso,
      categoria,
      rawTitle,
      title,
      cleanTitle,
      sourceAttribution,
      actividadPorHacer: read('actividad_por_hacer'),
      pasosDetallados: read('pasos_detallados'),
      ubicacionJeanropke: read('ubicacion_para_buscar_en_jeanropke'),
      recompensaRequisito: read('recompensa_o_requisito'),
      infoRelacionados,
      notasNoPerder: read('notas_no_perder'),
      hechoPendienteCsv: read('hecho_pendiente'),
      isDoneDefault: read('hecho_pendiente').toLowerCase() === 'hecho',
      isDuplicateHint: /duplicado|solape|mismo coche|corresponde directamente/i.test(
        `${infoRelacionados} ${fechaNotaUsuario}`,
      ),
    };

    const { primaryMacro, macros, needsReview } = classifyMacros(baseItem);

    const searchBlob = normalizeForSearch(
      [
        `#${id}`,
        id,
        fechaNotaUsuario,
        baseItem.plataforma,
        categoria,
        title,
        baseItem.actividadPorHacer,
        baseItem.pasosDetallados,
        baseItem.ubicacionJeanropke,
        baseItem.recompensaRequisito,
        infoRelacionados,
        baseItem.notasNoPerder,
      ].join(' '),
    );

    items.push({
      ...baseItem,
      primaryMacro,
      macros,
      needsReview,
      searchBlob,
    });
  }

  return items;
}

/**
 * Calcula un diff legible entre el catálogo actual y un CSV candidato nuevo.
 */
export function diffCsvCatalogs(currentItems, nextItems) {
  const currentMap = new Map(currentItems.map((item) => [item.idKey, item]));
  const nextMap = new Map(nextItems.map((item) => [item.idKey, item]));

  let added = 0;
  let updated = 0;
  let unchanged = 0;
  let removed = 0;

  const signature = (item) =>
    JSON.stringify([
      item.fechaNotaUsuario,
      item.linkOriginal,
      item.plataforma,
      item.estadoAcceso,
      item.categoria,
      item.rawTitle,
      item.actividadPorHacer,
      item.pasosDetallados,
      item.ubicacionJeanropke,
      item.recompensaRequisito,
      item.infoRelacionados,
      item.notasNoPerder,
      item.hechoPendienteCsv,
      item.csvCoords ? `${item.csvCoords.gx},${item.csvCoords.gy}` : '',
    ]);

  for (const [idKey, nextItem] of nextMap.entries()) {
    const prevItem = currentMap.get(idKey);
    if (!prevItem) {
      added += 1;
    } else if (signature(prevItem) !== signature(nextItem)) {
      updated += 1;
    } else {
      unchanged += 1;
    }
  }

  const removedItems = [];
  for (const [idKey, prevItem] of currentMap.entries()) {
    if (!nextMap.has(idKey)) {
      removedItems.push({
        id: prevItem.id,
        title: prevItem.cleanTitle || prevItem.title,
      });
    }
  }

  return {
    added,
    updated,
    unchanged,
    removed: removedItems.length,
    removedItems,
    totalNext: nextItems.length,
  };
}
