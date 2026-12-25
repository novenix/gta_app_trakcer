import { CSV_COLUMNS, MACRO_CATEGORIES, isAccessBrokenOrManual, isAccessIncomplete } from '../config.js';
import { normalizeForSearch } from '../csv-parser.js';
import { resolveItemMapPoint } from './geocoder.js';

export const STATUS_TABS = Object.freeze([
  { id: 'pending', label: 'Pendientes' },
  { id: 'favorites', label: 'Favoritas' },
  { id: 'review', label: 'Por revisar' },
  { id: 'done', label: 'Hechas' },
  { id: 'skipped', label: 'Descartadas' },
  { id: 'all', label: 'Todas' },
]);

function matchesAccessFilter(item, accessFilter) {
  if (accessFilter === 'all') return true;
  const val = String(item.estadoAcceso || '').trim().toLowerCase();
  if (accessFilter === 'complete') {
    return val === 'accedido' || val === 'sin_link' || (!isAccessIncomplete(val) && val !== '');
  }
  if (accessFilter === 'partial') {
    return val.startsWith('accedido_parcial') || val.startsWith('accedido_carrusel');
  }
  if (accessFilter === 'manual') {
    return isAccessBrokenOrManual(val);
  }
  return true;
}

function matchesStatusTab(item, state, statusTab) {
  switch (statusTab) {
    case 'pending':
      return !state.done && !state.skipped;
    case 'favorites':
      return Boolean(state.favorite) && !state.skipped;
    case 'review':
      return Boolean(item.needsReview) && !state.done && !state.skipped;
    case 'done':
      return Boolean(state.done);
    case 'skipped':
      return Boolean(state.skipped);
    case 'all':
    default:
      return true;
  }
}

/**
 * Filtra y ordena el catálogo de misiones según los filtros activos del store.
 */
export function computeFilteredItems(store, { ignoreStatusTab = false, ignoreMacro = false } = {}) {
  const { statusTab, macro, search, platform, category, access, sortBy, hideHumor } = store.filters;
  const searchNeedle = normalizeForSearch(search.trim());
  const idNeedleMatch = search.trim().match(/^#?(\d+)$/);

  const result = [];

  for (const item of store.items) {
    const state = store.getItemState(item.idKey);

    if (
      hideHumor &&
      item.primaryMacro === 'humor' &&
      macro !== 'humor' &&
      statusTab !== 'done' &&
      statusTab !== 'skipped'
    ) {
      continue;
    }

    if (!ignoreStatusTab && !matchesStatusTab(item, state, statusTab)) {
      continue;
    }

    if (!ignoreMacro && macro !== 'all' && !item.macros.includes(macro)) {
      continue;
    }

    if (platform !== 'all' && item.plataforma !== platform) {
      continue;
    }

    if (category !== 'all' && item.categoria !== category) {
      continue;
    }

    if (!matchesAccessFilter(item, access)) {
      continue;
    }

    if (searchNeedle) {
      if (idNeedleMatch && item.idKey === idNeedleMatch[1]) {
        // Exact #ID always matches
      } else {
        const noteBlob = normalizeForSearch(state.note || '');
        if (!item.searchBlob.includes(searchNeedle) && !noteBlob.includes(searchNeedle)) {
          continue;
        }
      }
    }

    result.push({ item, state });
  }

  result.sort((a, b) => {
    switch (sortBy) {
      case 'id-desc':
        return b.item.id - a.item.id;
      case 'date-desc':
        return b.item.dateSortKey - a.item.dateSortKey || b.item.id - a.item.id;
      case 'fav-first':
        return Number(b.state.favorite) - Number(a.state.favorite) || a.item.id - b.item.id;
      case 'id-asc':
      default:
        return a.item.id - b.item.id;
    }
  });

  return result;
}

export function computeStatusCounts(store) {
  const entries = computeFilteredItems(store, { ignoreStatusTab: true });
  const counts = Object.fromEntries(STATUS_TABS.map((t) => [t.id, 0]));
  for (const { item, state } of entries) {
    counts.all += 1;
    if (!state.done && !state.skipped) counts.pending += 1;
    if (state.favorite && !state.skipped) counts.favorites += 1;
    if (item.needsReview && !state.done && !state.skipped) counts.review += 1;
    if (state.done) counts.done += 1;
    if (state.skipped) counts.skipped += 1;
  }
  return counts;
}

export function computeMacroCounts(store) {
  const entries = computeFilteredItems(store, { ignoreMacro: true });
  const counts = Object.fromEntries(MACRO_CATEGORIES.map((m) => [m.id, 0]));
  for (const { item } of entries) {
    counts.all += 1;
    for (const macroId of item.macros) {
      if (counts[macroId] !== undefined) counts[macroId] += 1;
    }
  }
  if (store.filters.hideHumor && counts.humor === 0) {
    counts.humor = store.items.filter((i) => i.primaryMacro === 'humor').length;
  }
  return counts;
}

export function formatShortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

export function formatShortDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${min}`;
}

export function buildAiPromptPayload(exportItems, catalogItems) {
  const maxId = catalogItems.reduce((acc, item) => Math.max(acc, item.id), 0);
  const nextId = maxId + 1;
  const cleanList = exportItems.map((item) => ({
    todo_id: item.id,
    fecha: formatShortDate(item.createdAt),
    tema_o_idea: item.title,
    link_o_referencia: item.link || '',
    etiqueta: item.tag || '',
    nota_usuario: item.note || '',
  }));

  return [
    `Investiga estas ${cleanList.length} ideas/links pendientes de GTA VI y conviértelas al formato CSV exacto de nuestro catálogo (activities.csv).`,
    `El último ID existente en el catálogo es ${maxId}, así que empieza asignando id desde ${nextId} en adelante.`,
    '',
    'Columnas exactas requeridas (14 columnas, UTF-8 con comillas dobles cuando haya comas):',
    CSV_COLUMNS.join(','),
    '',
    'Reglas importantes:',
    '- Responde con las filas CSV listas para pegar en activities.csv (sin romper columnas).',
    '- fecha_nota_usuario: formato DD/MM (puedes incluir nota breve si aplica).',
    '- hecho_pendiente: siempre "pendiente".',
    '- pasos_detallados: en una sola línea numerada (1. ... 2. ...).',
    '- ubicacion_para_buscar_en_jeanropke: referencia clara de mapa si existe; no inventar coordenadas.',
    '- No inventar datos no verificables; si un link no carga, usa estado_acceso apropiado.',
    '',
    'Ítems seleccionados desde todo.json:',
    JSON.stringify(cleanList, null, 2),
  ].join('\n');
}

export function downloadTextFile(filename, text, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([text], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export async function copyToClipboard(text, notify) {
  try {
    await navigator.clipboard.writeText(text);
    notify?.('Copiado al portapapeles.', 'success');
    return true;
  } catch {
    notify?.('No se pudo copiar automáticamente al portapapeles.', 'error');
    return false;
  }
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Genera el CSV actual añadiendo columnas coord_gx y coord_gy con los pines resueltos
 * (prioriza pin manual en progress.json -> coordenada CSV -> auto-pin).
 */
export function buildCatalogCsvWithCoords(store) {
  const headers = [...CSV_COLUMNS, 'coord_gx', 'coord_gy'];
  const lines = [headers.join(',')];

  for (const item of store.items) {
    const state = store.getItemState(item.idKey);
    const pt = resolveItemMapPoint(item, state);
    const cols = [
      item.id,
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
      state.done ? 'hecho' : item.hechoPendienteCsv || 'pendiente',
      pt ? pt.gx : '',
      pt ? pt.gy : '',
    ];
    lines.push(cols.map(escapeCsvCell).join(','));
  }

  return `\uFEFF${lines.join('\r\n')}\r\n`;
}
