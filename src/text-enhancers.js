/**
 * Divide una cadena de pasos en una sola línea (ej. "1 ... 2 ... 3 ..." o "0. ... 1. ...")
 * usando incremento numérico secuencial estricto para no romper horarios (10:49),
 * fracciones (1/4), precios ($100) ni sub-pasos ((1), (a)).
 */
export function parseNumberedSteps(rawText) {
  const text = String(rawText || '').trim();
  if (!text) {
    return { preamble: '', steps: [] };
  }
  if (/^sin pasos$/i.test(text)) {
    return { preamble: '', steps: [{ num: null, text: 'Sin pasos registrados todavía.' }] };
  }

  const candidateRegex = /(?:^|\s)(\d{1,2})(\.)?\s+(?=[^\s])/g;
  const candidates = [];

  for (const match of text.matchAll(candidateRegex)) {
    const fullMatch = match[0];
    const leadingOffset = fullMatch.length - fullMatch.trimStart().length;
    const tokenStart = match.index + leadingOffset;
    const num = Number.parseInt(match[1], 10);
    const hasDot = Boolean(match[2]);
    const contentStart = match.index + fullMatch.length;
    const nextChar = text[contentStart] || '';

    // Evitar números precedidos de paréntesis o prefijos que no inician paso
    const prevSlice = text.slice(Math.max(0, tokenStart - 12), tokenStart);
    if (/[(\/$#:\-]$/.test(prevSlice)) continue;
    if (/\b(?:Cap\.|IDs?|Fase|Nivel|Puesto|Lámina|Parte|Autos|Spots|paso|pasos)\s*$/i.test(prevSlice)) {
      continue;
    }

    // Si no tiene punto ("1 Ir a..."), exigir que comience con mayúscula, corchete o paréntesis
    if (!hasDot && !/^[A-ZÁÉÍÓÚÑ¡¿\[("«]/.test(nextChar)) {
      continue;
    }

    // Descartar formatos tipo "1.ª", "2.º" o decimales
    if (/^[ªº%]/.test(nextChar)) continue;

    candidates.push({
      tokenStart,
      contentStart,
      num,
      hasDot,
    });
  }

  // Buscar secuencia monotónica empezando en 0 o 1
  const startIdx = candidates.findIndex((c) => c.num === 0 || c.num === 1);
  if (startIdx === -1) {
    return { preamble: '', steps: [{ num: null, text }] };
  }

  const sequence = [candidates[startIdx]];
  let expected = candidates[startIdx].num + 1;

  for (let i = startIdx + 1; i < candidates.length; i += 1) {
    if (candidates[i].num === expected) {
      sequence.push(candidates[i]);
      expected += 1;
    }
  }

  if (sequence.length < 2) {
    return { preamble: '', steps: [{ num: null, text }] };
  }

  const preamble = text.slice(0, sequence[0].tokenStart).trim();
  const steps = sequence.map((entry, idx) => {
    const end = idx + 1 < sequence.length ? sequence[idx + 1].tokenStart : text.length;
    const stepText = text.slice(entry.contentStart, end).trim();
    return {
      num: entry.num,
      text: stepText,
    };
  });

  return { preamble, steps };
}

/**
 * Extrae posibles códigos de cajas fuertes / keypads presentes en el texto.
 */
export function extractSafeCodes(item) {
  const sources = [
    item.recompensaRequisito,
    item.notasNoPerder,
    item.actividadPorHacer,
    item.pasosDetallados,
  ]
    .filter(Boolean)
    .join(' | ');

  if (!sources) return [];

  const found = new Set();
  const patterns = [
    /(?:c[oó]digo(?:\s+(?:de\s+)?(?:caja(?:\s+fuerte)?|trampilla|b[uú]nker|garaje|keypad|puerta|hq))?|keypad|safe|pin)\s*(?:es|:|->|actualizado)?\s*[:#]?\s*(\d{4,8}(?:-\d{2}){0,2})/gi,
    /(?:introducir|ingresar|marcar|teclado|verificado)\s+(?:el\s+)?(\d{4,8})/gi,
    /(?:Blanc & Giroux|Covgari|Joyería Roval)\s*->\s*(\d{4,6})/gi,
  ];

  for (const regex of patterns) {
    for (const match of sources.matchAll(regex)) {
      const code = match[1].trim();
      if (/^(19\d{2}|20[0-2]\d)$/.test(code)) continue;
      found.add(code);
    }
  }

  return [...found];
}

/**
 * Extrae IDs de actividades relacionadas (ej. "ID 5", "IDs 64/70", "IDs 49, 50 y 53").
 */
export function extractRelatedIds(item, itemsById) {
  const text = `${item.infoRelacionados || ''} ${item.notasNoPerder || ''}`;
  if (!text.trim()) return [];

  const ids = new Set();
  const clusterRegex = /\bIDs?\s*(\d+(?:\s*(?:,|\/|\by\b|\be\b|\bo\b|-)\s*(?:ID\s*)?\d+)*)/gi;

  for (const match of text.matchAll(clusterRegex)) {
    const numMatches = match[1].match(/\d+/g);
    if (!numMatches) continue;
    for (const rawNum of numMatches) {
      const parsed = Number.parseInt(rawNum, 10);
      if (parsed > 0 && parsed !== item.id && itemsById.has(String(parsed))) {
        ids.add(String(parsed));
      }
    }
  }

  return [...ids].map((idKey) => itemsById.get(idKey));
}

export function hasMissableWarning(item) {
  const combined = `${item.recompensaRequisito || ''} ${item.notasNoPerder || ''} ${item.pasosDetallados || ''}`;
  return /perdible|no vuelve a aparecer|vendido\s*=\s*perdido|advertencia cr[ií]tica|ya no se puede conseguir/i.test(
    combined,
  );
}
