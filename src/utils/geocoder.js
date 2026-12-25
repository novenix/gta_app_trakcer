import { LEONIDA_PLACES } from '../data/leonida-places.js';
import { normalizeForSearch } from '../csv-parser.js';
import { clampMapUnits, gameToMapUnits, mapUnitsToGame } from './map-coords.js';

const TIER_SCORE = Object.freeze({
  poi: 34,
  place: 30,
  area: 28,
  district: 26,
  county: 10,
});

function normText(text) {
  return normalizeForSearch(text).replace(/[’‘`´]/g, "'");
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function expandSpanishGeo(raw) {
  const t = normText(raw);
  if (!t) return '';
  const variants = [t];
  const swaps = [
    [/\bisla\s+(?:de\s+)?([a-z0-9']+)/g, '$1 island'],
    [/\blago\s+(?:de\s+)?([a-z0-9']+)/g, 'lake $1'],
    [/\bcondado\s+(?:de\s+)?([a-z0-9'-]+)/g, '$1 county'],
    [/\bprision\s+estatal\s+(?:de\s+)?([a-z0-9']+)/g, '$1 state prison'],
    [/\bpuerto\s+(?:de\s+)?vice city\b/g, 'port vice city'],
    [/\bhotel\s+([a-z0-9']+)/g, '$1 hotel'],
    [/\bmotel\s+([a-z0-9']+)/g, '$1 motel'],
  ];
  for (const [rx, rep] of swaps) {
    const next = t.replace(rx, rep);
    if (next !== t) variants.push(next);
  }
  return variants.join(' | ');
}

const COMPILED_PLACES = LEONIDA_PLACES.map(([name, x, y, tier]) => {
  const normName = normText(name);
  return {
    name,
    normName,
    x,
    y,
    tier,
    tierScore: TIER_SCORE[tier] || 18,
    regex: new RegExp(`(?<![a-z0-9])${escapeRegExp(normName)}(?![a-z0-9])`),
  };
});

export const DISTRICT_LABELS = Object.freeze(
  LEONIDA_PLACES.filter(([, , , tier]) => tier === 'district').map(([name, x, y]) => ({
    name,
    x,
    y,
  })),
);

function findBestInText(haystack, sourceBonus, prioritizePosition = true) {
  if (!haystack) return null;
  let best = null;
  const hayLen = Math.max(1, haystack.length);
  for (const entry of COMPILED_PLACES) {
    const m = entry.regex.exec(haystack);
    if (!m) continue;
    const posBonus = prioritizePosition ? (1 - m.index / hayLen) * 24 : 0;
    const lenBonus = Math.min(entry.normName.length, 24) * 0.2;
    const score = sourceBonus + entry.tierScore + posBonus + lenBonus;
    if (!best || score > best.score) {
      best = { score, entry };
    }
  }
  return best;
}

/**
 * Deduce ubicación aproximada (o POI nombrado) desde el texto en español/inglés del CSV.
 */
export function autoGeocodeActivity(item) {
  const rawUbi = String(item?.ubicacionJeanropke || '').trim();
  const normUbi = normText(rawUbi);
  const hasExplicitUnknownLead =
    !normUbi ||
    /^sin ubicaci[oó]n\b|^sin punto concreto\b|^ciudad\/zona no visible\b/i.test(normUbi);

  if (hasExplicitUnknownLead) {
    return null;
  }

  // 1) Probar primero la cláusula principal antes de ';' o '(' (ej. "Balsero, condado de Vice-Dale")
  const leadClause = rawUbi.split(/[;(]/)[0].trim();
  let match = findBestInText(expandSpanishGeo(leadClause), 55, true);

  // 2) Si la cláusula inicial no matcheó un punto no-condado, probar toda la columna ubicación
  if (!match || match.entry.tier === 'county') {
    const fullMatch = findBestInText(expandSpanishGeo(rawUbi), 38, true);
    if (fullMatch && (!match || fullMatch.score > match.score || fullMatch.entry.tier !== 'county')) {
      match = fullMatch;
    }
  }

  // 3) Solo caer al título si la columna ubicación no contenía frase explícita de "zona no visible"
  const forbidsTitleFallback = /\b(zona no visible|sin edificio|no legible|en general)\b/.test(normUbi);
  if (!match && !forbidsTitleFallback && item?.cleanTitle) {
    match = findBestInText(expandSpanishGeo(item.cleanTitle), 18, false);
  }

  if (!match) return null;

  const { entry } = match;
  const { gx, gy } = mapUnitsToGame(entry.x, entry.y);
  const isGeneralHint = /\ben general\b/.test(normUbi);
  const isSpot = !isGeneralHint && (entry.tier === 'poi' || entry.tier === 'place');

  return {
    x: entry.x,
    y: entry.y,
    gx,
    gy,
    source: 'auto',
    precision: isSpot ? 'spot' : 'zone',
    matchedName: entry.name,
    tier: entry.tier,
    label: entry.name,
    isManual: false,
  };
}

/**
 * Resuelve la coordenada final de una actividad con jerarquía clara:
 * 1) Pin manual en progress.json -> 2) Coordenada explícita CSV -> 3) Auto-Pin bilingüe.
 */
export function resolveItemMapPoint(item, itemState) {
  const saved = itemState?.coords;
  if (saved && typeof saved === 'object') {
    if (Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      const clamped = clampMapUnits(saved.x, saved.y);
      const { gx, gy } =
        Number.isFinite(saved.gx) && Number.isFinite(saved.gy)
          ? { gx: Math.round(saved.gx), gy: Math.round(saved.gy) }
          : mapUnitsToGame(clamped.x, clamped.y);
      return {
        x: clamped.x,
        y: clamped.y,
        gx,
        gy,
        source: 'manual',
        precision: 'exact',
        matchedName: saved.label || 'Pin manual',
        label: saved.label || 'Pin manual',
        isManual: true,
      };
    }
    if (Number.isFinite(saved.gx) && Number.isFinite(saved.gy)) {
      const { x, y } = gameToMapUnits(saved.gx, saved.gy);
      return {
        x,
        y,
        gx: Math.round(saved.gx),
        gy: Math.round(saved.gy),
        source: 'manual',
        precision: 'exact',
        matchedName: saved.label || 'Pin manual',
        label: saved.label || 'Pin manual',
        isManual: true,
      };
    }
  }

  if (item?.csvCoords && Number.isFinite(item.csvCoords.x) && Number.isFinite(item.csvCoords.y)) {
    const { x, y, gx, gy } = item.csvCoords;
    return {
      x,
      y,
      gx,
      gy,
      source: 'csv',
      precision: 'exact',
      matchedName: 'Coordenada CSV',
      label: 'Coordenada CSV',
      isManual: false,
    };
  }

  return autoGeocodeActivity(item);
}

/**
 * Dispersa visualmente pines que comparten exactamente el mismo centroide de zona
 * en una micro-espiral determinística (solo para el dibujo visual en mapa).
 */
export function spreadOverlappingPins(mappedEntries) {
  const buckets = new Map();
  for (const entry of mappedEntries) {
    if (!entry.point) continue;
    const key = `${Math.round(entry.point.x * 2)}:${Math.round(entry.point.y * 2)}`;
    const list = buckets.get(key) || [];
    list.push(entry);
    buckets.set(key, list);
  }

  return mappedEntries.map((entry) => {
    if (!entry.point) return entry;
    const key = `${Math.round(entry.point.x * 2)}:${Math.round(entry.point.y * 2)}`;
    const bucket = buckets.get(key);
    if (!bucket || bucket.length === 1) {
      return {
        ...entry,
        displayX: entry.point.x,
        displayY: entry.point.y,
      };
    }
    const idx = bucket.indexOf(entry);
    if (idx === 0) {
      return {
        ...entry,
        displayX: entry.point.x,
        displayY: entry.point.y,
      };
    }
    const angle = idx * 2.399963229728653;
    const radius = Math.min(10.5, 3.2 + Math.sqrt(idx) * 2.4);
    const shifted = clampMapUnits(
      entry.point.x + Math.cos(angle) * radius,
      entry.point.y + Math.sin(angle) * radius,
    );
    return {
      ...entry,
      displayX: shifted.x,
      displayY: shifted.y,
    };
  });
}
