/**
 * Dibuja sprites vectoriales nítidos en canvas para MapLibre GL (pines con #ID y clusters),
 * evitando dependencias de servidores externos de fuentes PBF.
 */

export const MACRO_PIN_COLORS = Object.freeze({
  vehiculos: '#ff2e88',
  armas_mejoras: '#2dd4bf',
  robos_dinero: '#ffb703',
  secretos: '#b565ff',
  mundo_estilo: '#00e5ff',
  humor: '#94a3b8',
  por_revisar: '#fb923c',
  all: '#00e5ff',
});

export function drawClusterSprite(count, color = '#00e5ff') {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const r = Math.round(16 + Math.min(10, Math.log2(Math.max(2, count)) * 2.4));
  const pad = 10;
  const size = (r + pad) * 2;
  const c = document.createElement('canvas');
  c.width = Math.ceil(size * dpr);
  c.height = Math.ceil(size * dpr);

  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const cx = size / 2;
  const cy = size / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(9, 14, 28, 0.94)';
  ctx.fill();
  ctx.restore();

  ctx.lineWidth = 2.6;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 1.5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 ${r > 20 ? 13 : 12}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.fillText(String(count), cx, cy + 0.5);

  return { data: ctx.getImageData(0, 0, c.width, c.height), dpr };
}

export function drawPinSprite({ idLabel, color, precision, status, selected, favorite, missable }) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const isSelected = selected === '1';
  const isDone = status === 'done';
  const isZone = precision === 'zone';
  const isManual = precision === 'exact';

  const r = isSelected ? 15 : 12.5;
  const pad = isSelected ? 12 : 9;
  const tail = 6;
  const w = (r + pad) * 2;
  const h = (r + pad) * 2 + tail;

  const c = document.createElement('canvas');
  c.width = Math.ceil(w * dpr);
  c.height = Math.ceil(h * dpr);

  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const cx = w / 2;
  const cy = pad + r;

  // Halo de selección o zona aproximada
  if (isSelected) {
    ctx.beginPath();
    ctx.arc(cx, cy, r + 6.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 229, 255, 0.22)';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#00e5ff';
    ctx.stroke();
  } else if (isZone && !isDone) {
    ctx.save();
    ctx.setLineDash([3.5, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4.5, 0, Math.PI * 2);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.72;
    ctx.stroke();
    ctx.restore();
  }

  // Cola táctica inferior
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
  ctx.shadowBlur = 9;
  ctx.shadowOffsetY = 2.5;

  const fill = isDone ? '#475569' : color;
  ctx.fillStyle = isZone && !isDone ? 'rgba(10, 15, 30, 0.92)' : fill;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  if (!isZone) {
    ctx.beginPath();
    ctx.moveTo(cx - 4.8, cy + r - 1.5);
    ctx.lineTo(cx, cy + r + tail);
    ctx.lineTo(cx + 4.8, cy + r - 1.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Borde nítido exterior
  ctx.lineWidth = isSelected ? 2.4 : isManual ? 2.2 : 1.7;
  ctx.strokeStyle = isSelected
    ? '#ffffff'
    : favorite === '1'
      ? '#ffb703'
      : missable === '1' && !isDone
        ? '#ff5b6e'
        : isZone && !isDone
          ? color
          : '#f8fafc';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  // Número #ID legible dentro del pin
  ctx.fillStyle = isDone ? '#cbd5e1' : isZone ? '#f8fafc' : '#05070c';
  if (!isZone && !isDone && ['#b565ff', '#ff2e88'].includes(color)) {
    ctx.fillStyle = '#ffffff';
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fontSize = String(idLabel).length >= 3 ? 9 : 10.5;
  ctx.font = `800 ${fontSize}px "JetBrains Mono", ui-monospace, monospace`;
  ctx.fillText(String(idLabel), cx, cy + 0.6);

  // Micro badge superior derecho para favorita / manual exacto / hecha
  if (favorite === '1' || isManual || isDone) {
    const bx = cx + r * 0.72;
    const by = cy - r * 0.72;
    ctx.beginPath();
    ctx.arc(bx, by, 4.8, 0, Math.PI * 2);
    ctx.fillStyle = isDone ? '#2dd4bf' : favorite === '1' ? '#ffb703' : '#00e5ff';
    ctx.fill();
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = '#05070c';
    ctx.stroke();
  }

  return { data: ctx.getImageData(0, 0, c.width, c.height), dpr };
}
