export const DEFAULT_CONFIG = Object.freeze({
  owner: 'novenix',
  repo: 'gta-tracker-data',
  branch: 'main',
  csvPath: 'activities.csv',
  progressPath: 'progress.json',
  todoPath: 'todo.json',
  jeanropkeUrl: 'https://jeanropke.github.io/GTAVIMap/',
});

export const CSV_COLUMNS = Object.freeze([
  'id',
  'fecha_nota_usuario',
  'link_original',
  'plataforma',
  'estado_acceso',
  'categoria',
  'titulo_o_tema',
  'actividad_por_hacer',
  'pasos_detallados',
  'ubicacion_para_buscar_en_jeanropke',
  'recompensa_o_requisito',
  'info_adicional_duplicados_relacionados',
  'notas_no_perder',
  'hecho_pendiente',
]);

export const MACRO_CATEGORIES = Object.freeze([
  { id: 'all', label: 'Todas', icon: '◈', accent: 'neutral', freq: '100.0', station: 'VICE ALL WAVE' },
  { id: 'vehiculos', label: 'Vehículos', icon: '🚗', accent: 'vice', freq: '88.5', station: 'VICE MOTOR FM' },
  { id: 'armas_mejoras', label: 'Armas & Mejoras', icon: '🔫', accent: 'teal', freq: '94.1', station: 'ARMORY TAC' },
  { id: 'robos_dinero', label: 'Robos & Dinero', icon: '💰', accent: 'amber', freq: '99.7', station: 'HEIST VAULT' },
  { id: 'secretos', label: 'Secretos & Lore', icon: '🕵️', accent: 'violet', freq: '103.3', station: 'DARK SIGNAL' },
  { id: 'mundo_estilo', label: 'Mundo & Estilo', icon: '🌴', accent: 'sky', freq: '106.9', station: 'LEONIDA SUN' },
  { id: 'humor', label: 'Humor', icon: '😂', accent: 'neutral', freq: '69.0', station: 'BRAINROT AM' },
  { id: 'por_revisar', label: 'Por revisar', icon: '🔍', accent: 'amber', freq: '00.0', station: 'STATIC SCAN' },
]);

export const MACRO_BY_ID = Object.freeze(
  Object.fromEntries(MACRO_CATEGORIES.map((m) => [m.id, m])),
);

const CATEGORY_TO_MACROS = Object.freeze({
  auto: ['vehiculos'],
  autos: ['vehiculos'],
  auto_blindado: ['vehiculos'],
  auto_secreto: ['vehiculos', 'secretos'],
  auto_y_arma: ['vehiculos', 'armas_mejoras'],
  auto_y_dinero: ['vehiculos', 'robos_dinero'],
  secreto_auto_arma: ['secretos', 'vehiculos', 'armas_mejoras'],
  secreto_tanque: ['secretos', 'vehiculos'],
  clima_y_auto: ['vehiculos', 'mundo_estilo'],

  armas: ['armas_mejoras'],
  secreto_armas: ['armas_mejoras', 'secretos'],
  armas_y_coleccionable: ['armas_mejoras', 'secretos'],
  armas_y_dinero: ['armas_mejoras', 'robos_dinero'],
  mejoras: ['armas_mejoras'],
  mejora_y_armas: ['armas_mejoras'],
  evento_secreto_mejora: ['armas_mejoras', 'secretos'],

  robo: ['robos_dinero'],
  robo_auto: ['robos_dinero', 'vehiculos'],
  robo_armas_vehiculo: ['robos_dinero', 'armas_mejoras', 'vehiculos'],
  robo_dinero: ['robos_dinero'],
  robo_joyeria: ['robos_dinero'],
  dinero_secreto: ['robos_dinero', 'secretos'],
  dinero_glitch: ['robos_dinero'],
  dinero_joyas: ['robos_dinero'],
  loot: ['robos_dinero'],

  secreto: ['secretos'],
  secreto_submarino: ['secretos'],
  secreto_easter_egg: ['secretos'],
  easter_egg: ['secretos'],
  easter_egg_coleccionable: ['secretos'],
  secreto_mision: ['secretos', 'mundo_estilo'],
  secreto_lugar: ['secretos', 'mundo_estilo'],
  secreto_traje: ['secretos', 'mundo_estilo'],
  secreto_clones: ['secretos'],

  mision: ['mundo_estilo'],
  lugar: ['mundo_estilo'],
  clima: ['mundo_estilo'],
  estetica: ['mundo_estilo'],
  relacion: ['mundo_estilo'],
  relacion_perfil: ['mundo_estilo'],
  mecanicas: ['mundo_estilo'],
  curiosidad_logro: ['mundo_estilo', 'secretos'],

  humor: ['humor'],
  desconocida: ['por_revisar'],
});

export function isAccessIncomplete(estadoAcceso) {
  const val = String(estadoAcceso || '').trim().toLowerCase();
  return (
    val === 'pendiente_revision_manual' ||
    val === 'no_carga_en_meta_api_revisado_2_veces' ||
    val.startsWith('accedido_parcial')
  );
}

export function isAccessBrokenOrManual(estadoAcceso) {
  const val = String(estadoAcceso || '').trim().toLowerCase();
  return (
    val === 'pendiente_revision_manual' ||
    val === 'no_carga_en_meta_api_revisado_2_veces'
  );
}

export function classifyMacros(item) {
  const cat = String(item.categoria || '').trim().toLowerCase();
  let macros = CATEGORY_TO_MACROS[cat] ? [...CATEGORY_TO_MACROS[cat]] : [];

  if (macros.length === 0 && cat) {
    if (cat.includes('humor')) macros.push('humor');
    if (cat.includes('auto') || cat.includes('vehicul') || cat.includes('tanque')) macros.push('vehiculos');
    if (cat.includes('arma') || cat.includes('mejora')) macros.push('armas_mejoras');
    if (cat.includes('robo') || cat.includes('dinero') || cat.includes('loot')) macros.push('robos_dinero');
    if (cat.includes('secret') || cat.includes('easter') || cat.includes('coleccion')) macros.push('secretos');
    if (
      cat.includes('clima') ||
      cat.includes('estetica') ||
      cat.includes('relacion') ||
      cat.includes('lugar') ||
      cat.includes('mision') ||
      cat.includes('mecanic')
    ) {
      macros.push('mundo_estilo');
    }
    if (macros.length === 0) macros.push('mundo_estilo');
  }

  if (macros.length === 0) {
    macros.push('por_revisar');
  }

  const needsReview =
    !item.rawTitle ||
    cat === 'desconocida' ||
    isAccessIncomplete(item.estadoAcceso);

  if (needsReview && !macros.includes('por_revisar')) {
    macros.push('por_revisar');
  }

  const primaryMacro = macros[0];
  return {
    primaryMacro,
    macros,
    needsReview,
  };
}

export function isSafeHttpUrl(raw) {
  const str = String(raw || '').trim();
  if (!/^https?:\/\//i.test(str)) return false;
  try {
    const parsed = new URL(str);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Extrae el ID de 11 caracteres de URLs de video/Shorts de YouTube.
 * Devuelve null para YouTube Community Posts (/post/...) u URLs no válidas.
 */
export function extractYouTubeVideoId(rawUrl) {
  if (!isSafeHttpUrl(rawUrl)) return null;
  try {
    const url = new URL(rawUrl);
    const host = url.hostname.replace(/^www\./i, '').toLowerCase();
    let candidate = '';

    if (host === 'youtu.be') {
      candidate = url.pathname.split('/').filter(Boolean)[0] || '';
    } else if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (url.pathname === '/watch') {
        candidate = url.searchParams.get('v') || '';
      } else {
        const parts = url.pathname.split('/').filter(Boolean);
        if (parts.length >= 2 && ['shorts', 'embed', 'live', 'v'].includes(parts[0])) {
          candidate = parts[1];
        }
      }
    }

    return /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

/**
 * Metadatos visuales y etiqueta legible para enlaces externos (incluso nuevos dominios futuros).
 */
export function getPlatformMeta(item) {
  const rawPlatform = String(item.plataforma || '').trim();
  const lowerPlat = rawPlatform.toLowerCase();
  let host = '';

  if (item.hasSafeUrl) {
    try {
      host = new URL(item.linkOriginal).hostname.replace(/^www\./i, '').toLowerCase();
    } catch {
      host = '';
    }
  }

  let kind = 'note';
  if (item.hasSafeUrl) {
    if (host.includes('youtube.com') || host === 'youtu.be' || lowerPlat.includes('youtube')) {
      kind = 'youtube';
    } else if (host.includes('instagram.com') || lowerPlat.includes('instagram')) {
      kind = 'instagram';
    } else if (host.includes('threads.') || lowerPlat.includes('threads')) {
      kind = 'threads';
    } else {
      kind = 'web';
    }
  }

  let label = rawPlatform || 'Abrir';
  if (item.hasSafeUrl && (!rawPlatform || lowerPlat === 'nota')) {
    label = host || 'Abrir link';
  }

  return { kind, label, host };
}

/**
 * Resuelve una miniatura real segura para la tarjeta:
 * 1) Columna opcional imagen_url/miniatura del CSV si existe
 * 2) Miniatura pública nativa de YouTube Video/Shorts (i.ytimg.com)
 */
export function resolveItemThumbnail(item) {
  if (item.thumbnailUrl && isSafeHttpUrl(item.thumbnailUrl)) {
    return item.thumbnailUrl;
  }
  const ytId = extractYouTubeVideoId(item.linkOriginal);
  if (ytId) {
    return `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
  }
  return '';
}
