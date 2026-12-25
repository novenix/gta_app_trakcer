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
  { id: 'all', label: 'Todas', icon: '◈', accent: 'neutral' },
  { id: 'vehiculos', label: 'Vehículos', icon: '🚗', accent: 'vice' },
  { id: 'armas_mejoras', label: 'Armas & Mejoras', icon: '🔫', accent: 'teal' },
  { id: 'robos_dinero', label: 'Robos & Dinero', icon: '💰', accent: 'amber' },
  { id: 'secretos', label: 'Secretos & Lore', icon: '🕵️', accent: 'violet' },
  { id: 'mundo_estilo', label: 'Mundo & Estilo', icon: '🌴', accent: 'sky' },
  { id: 'humor', label: 'Humor', icon: '😂', accent: 'neutral' },
  { id: 'por_revisar', label: 'Por revisar', icon: '🔍', accent: 'amber' },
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
