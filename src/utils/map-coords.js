/**
 * Matemática de coordenadas de GTA VI compatible con:
 * - Open GTA 6 Map (fbritoferreira/gta6, CC BY 4.0): unidades de mapa 0..1024 + tiles WebP
 * - JeanRopke GTAVIMap / motor GTA VI: coordenadas nativas game-world (-16384..+16384)
 */

export const WORLD = 8192;
export const OFFSET = 3072;
export const TILES_BOUNDS = Object.freeze({ minX: 160, minY: 160, maxX: 832, maxY: 800 });
export const ZOOM_SHIFT = Math.log2(WORLD / 512); // 4
export const OPEN_GTA6_MAP_BASE = 'https://gta6.fbritoferreira.com';

export function toMapZoom(leafletZoom) {
  return leafletZoom + ZOOM_SHIFT;
}

export function toLeafletZoom(mapZoom) {
  return mapZoom - ZOOM_SHIFT;
}

export function clampMapUnits(x, y) {
  return {
    x: Math.max(0, Math.min(1024, Number(x) || 0)),
    y: Math.max(0, Math.min(1024, Number(y) || 0)),
  };
}

/**
 * Convierte unidades del mapa (0..1024) a coordenadas nativas game-world (gx, gy).
 */
export function mapUnitsToGame(x, y) {
  return {
    gx: Math.round(x * 32 - 16384),
    gy: Math.round(16384 - y * 32),
  };
}

/**
 * Convierte coordenadas nativas game-world (gx, gy) a unidades del mapa (0..1024).
 */
export function gameToMapUnits(gx, gy) {
  return clampMapUnits((Number(gx) + 16384) / 32, (16384 - Number(gy)) / 32);
}

/**
 * Proyecta unidades de mapa (0..1024) a [lng, lat] dentro del mundo Web Mercator de MapLibre.
 */
export function unitsToLngLat(x, y) {
  const mx = (x + OFFSET) / WORLD;
  const my = (y + OFFSET) / WORLD;
  const lng = mx * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180) / Math.PI;
  return [lng, lat];
}

/**
 * Convierte [lng, lat] de MapLibre de vuelta a unidades de mapa (0..1024).
 */
export function lngLatToUnits({ lng, lat }) {
  const mx = (lng + 180) / 360;
  const sinLat = Math.sin((lat * Math.PI) / 180);
  const clampedSin = Math.max(-0.999999, Math.min(0.999999, sinLat));
  const my = 0.5 - Math.log((1 + clampedSin) / (1 - clampedSin)) / (4 * Math.PI);
  return {
    x: mx * WORLD - OFFSET,
    y: my * WORLD - OFFSET,
  };
}

/**
 * Construye la URL de mosaicos WebP día/noche (tiles / tiles-low) de Open GTA 6 Map.
 */
export function buildOpenGta6TileUrl(style, z, x, y) {
  const f = z - 5;
  const shift = (OFFSET / 1024) * 4 * (2 ** f);
  const tx = x - shift;
  const ty = y - shift;
  const cleanStyle = style === 'day' ? 'day' : 'night';
  const folder = f < 0 ? 'tiles-low' : 'tiles';
  return `${OPEN_GTA6_MAP_BASE}/${folder}/${cleanStyle}/${f}/${f},${ty},${tx}.webp`;
}

/**
 * Genera enlace directo al punto exacto en Open GTA 6 Map (?view=zoom/x/y&style=...).
 */
export function buildOpenGta6MapUrl(x, y, zoom = 4, style = 'night') {
  const cleanStyle = style === 'day' ? 'day' : 'night';
  return `${OPEN_GTA6_MAP_BASE}/?view=${zoom}/${Number(x).toFixed(1)}/${Number(y).toFixed(1)}&style=${cleanStyle}`;
}

/**
 * Extrae coordenadas si un enlace incluye parámetros de vista (?view=z/x/y o ?gx=&gy=).
 */
export function parseMapUrlCoords(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl.trim());
    const viewParam = parsed.searchParams.get('view');
    if (viewParam) {
      const parts = viewParam.split('/').map(Number);
      if (parts.length === 3 && parts.every(Number.isFinite)) {
        const { x, y } = clampMapUnits(parts[1], parts[2]);
        const { gx, gy } = mapUnitsToGame(x, y);
        return { x, y, gx, gy };
      }
    }
    const gx = Number(parsed.searchParams.get('gx'));
    const gy = Number(parsed.searchParams.get('gy'));
    if (Number.isFinite(gx) && Number.isFinite(gy)) {
      const { x, y } = gameToMapUnits(gx, gy);
      return { x, y, gx: Math.round(gx), gy: Math.round(gy) };
    }
  } catch {
    return null;
  }
  return null;
}
