import {
  MACRO_BY_ID,
  MACRO_CATEGORIES,
  getPlatformMeta,
  isAccessBrokenOrManual,
  isAccessIncomplete,
  isSafeHttpUrl,
  resolveItemThumbnail,
} from './config.js';
import { normalizeForSearch } from './csv-parser.js';
import { extractSafeCodes, hasMissableWarning, parseNumberedSteps } from './text-enhancers.js';
import { copyToClipboard, makeEl } from './briefing-renderer.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const STATUS_TABS = [
  { id: 'pending', label: 'Pendientes' },
  { id: 'favorites', label: 'Favoritas' },
  { id: 'review', label: 'Por revisar' },
  { id: 'done', label: 'Hechas' },
  { id: 'skipped', label: 'Descartadas' },
  { id: 'all', label: 'Todas' },
];

const HERO_THEME_LABELS = {
  vehiculos: 'GARAGE // TRANSPORTE',
  armas_mejoras: 'ARMERÍA // TÁCTICA',
  robos_dinero: 'ATRACO // BOTÍN',
  secretos: 'EXPEDIENTE CLASIFICADO',
  mundo_estilo: 'LEONIDA // EXPLORACIÓN',
  humor: 'MOMENTO LEONIDA',
  por_revisar: 'VERIFICACIÓN PENDIENTE',
};

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function createPlatformIconSvg(kind, size = 'sm') {
  const px = size === 'lg' ? '22' : '13';
  const svg = svgEl('svg', {
    class: size === 'lg' ? 'platform-emblem-lg' : 'platform-emblem-sm',
    width: px,
    height: px,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false',
  });

  if (kind === 'youtube') {
    svg.append(
      svgEl('rect', { x: '2', y: '5', width: '20', height: '14', rx: '4' }),
      svgEl('polygon', { points: '10,9 16,12 10,15', fill: 'currentColor', stroke: 'none' }),
    );
  } else if (kind === 'instagram') {
    svg.append(
      svgEl('rect', { x: '3', y: '3', width: '18', height: '18', rx: '5' }),
      svgEl('circle', { cx: '12', cy: '12', r: '4' }),
      svgEl('circle', { cx: '17.5', cy: '6.5', r: '1', fill: 'currentColor', stroke: 'none' }),
    );
  } else if (kind === 'threads') {
    svg.append(
      svgEl('circle', { cx: '12', cy: '12', r: '9' }),
      svgEl('path', { d: 'M15.5 11.8c0 2.5-1.5 3.7-3.5 3.7-1.9 0-3.2-1.2-3.2-3 0-1.9 1.3-3.1 3.4-3.1 1.7 0 2.9.8 3.3 2.4zm0 0v-1.3c0-2.6-1.5-4.3-3.9-4.3-1.4 0-2.5.5-3.2 1.3' }),
    );
  } else {
    svg.append(
      svgEl('circle', { cx: '12', cy: '12', r: '9' }),
      svgEl('path', { d: 'M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18' }),
    );
  }

  return svg;
}

function createThumbImg(src, className, eager = false) {
  const img = makeEl('img', {
    className,
    attrs: {
      src,
      alt: '',
      loading: eager ? 'eager' : 'lazy',
      decoding: 'async',
      referrerpolicy: 'no-referrer',
    },
  });
  img.addEventListener('error', () => {
    const coverParent = img.closest('.ps5-tile-cover');
    if (coverParent) delete coverParent.dataset.hasThumb;
    img.remove();
  });
  return img;
}

function createDirectLinkBtn(item, platformMeta) {
  const link = makeEl('a', {
    className: 'tile-link-btn',
    attrs: {
      href: item.linkOriginal,
      target: '_blank',
      rel: 'noopener noreferrer',
      'data-platform': platformMeta.kind,
      title: `Abrir enlace original (${platformMeta.host || platformMeta.label})`,
    },
  });
  link.append(createPlatformIconSvg(platformMeta.kind, 'sm'));
  link.append(makeEl('span', { className: 'tile-link-label', text: `${platformMeta.label} ↗` }));
  link.addEventListener('click', (e) => e.stopPropagation());
  return link;
}

/**
 * Genera arte vectorial procedural estilo Leonida OS / PS5 cover art.
 * Usa exclusivamente createElementNS (sin inyección de HTML crudo).
 */
function createMacroArtSvg(macroId, seed = 1, variant = 'tile') {
  const idSuffix = `${variant}-${macroId}-${seed}-${Math.random().toString(36).slice(2, 6)}`;
  const svg = svgEl('svg', {
    class: variant === 'hero' ? 'ps5-hero-art-svg' : 'ps5-tile-art-svg',
    viewBox: '0 0 320 140',
    preserveAspectRatio: 'xMidYMid slice',
    'aria-hidden': 'true',
    focusable: 'false',
  });

  const defs = svgEl('defs');
  const grad = svgEl('linearGradient', {
    id: `grad-${idSuffix}`,
    x1: '0%',
    y1: '0%',
    x2: '100%',
    y2: '100%',
  });

  const palettes = {
    vehiculos: ['#0d2438', '#09384d', '#38bdf8'],
    armas_mejoras: ['#2a1029', '#3f113c', '#ff4ecd'],
    robos_dinero: ['#281d0a', '#422e08', '#fbbf24'],
    secretos: ['#1d1136', '#2e1a57', '#a78bfa'],
    mundo_estilo: ['#2b1322', '#172940', '#ff7b54'],
    humor: ['#2a190c', '#3d240f', '#fb923c'],
    por_revisar: ['#171c29', '#252e42', '#94a3b8'],
  };

  const [c1, c2, accent] = palettes[macroId] || palettes.mundo_estilo;
  grad.append(
    svgEl('stop', { offset: '0%', 'stop-color': c1 }),
    svgEl('stop', { offset: '55%', 'stop-color': c2 }),
    svgEl('stop', { offset: '100%', 'stop-color': accent, 'stop-opacity': '0.35' }),
  );
  defs.append(grad);
  svg.append(defs);

  svg.append(svgEl('rect', { width: '320', height: '140', fill: `url(#grad-${idSuffix})` }));

  const shiftX = ((seed * 19) % 36) - 18;
  const group = svgEl('g', {
    opacity: variant === 'hero' ? '0.68' : '0.82',
    transform: `translate(${shiftX}, 0)`,
  });

  // Horizon / perspective grid lines subtle
  for (let i = 0; i < 4; i += 1) {
    const y = 92 + i * 12;
    group.append(
      svgEl('line', {
        x1: '-30',
        y1: y,
        x2: '350',
        y2: y,
        stroke: accent,
        'stroke-opacity': 0.14 + i * 0.04,
        'stroke-width': '1',
      }),
    );
  }

  if (macroId === 'vehiculos') {
    group.append(
      svgEl('circle', { cx: '248', cy: '52', r: '36', fill: accent, 'fill-opacity': '0.16' }),
      svgEl('path', {
        d: 'M74 96 L112 66 L208 66 L248 86 L268 96 Z',
        fill: 'none',
        stroke: accent,
        'stroke-width': '2.4',
        'stroke-opacity': '0.85',
      }),
      svgEl('circle', { cx: '118', cy: '98', r: '12', fill: c1, stroke: accent, 'stroke-width': '2.5' }),
      svgEl('circle', { cx: '228', cy: '98', r: '12', fill: c1, stroke: accent, 'stroke-width': '2.5' }),
      svgEl('line', { x1: '20', y1: '54', x2: '104', y2: '54', stroke: accent, 'stroke-width': '2', 'stroke-opacity': '0.55' }),
      svgEl('line', { x1: '38', y1: '42', x2: '128', y2: '42', stroke: accent, 'stroke-width': '1.4', 'stroke-opacity': '0.35' }),
    );
  } else if (macroId === 'armas_mejoras') {
    group.append(
      svgEl('circle', { cx: '220', cy: '68', r: '38', fill: 'none', stroke: accent, 'stroke-width': '2', 'stroke-opacity': '0.75' }),
      svgEl('circle', { cx: '220', cy: '68', r: '22', fill: 'none', stroke: accent, 'stroke-width': '1.5', 'stroke-dasharray': '6 4' }),
      svgEl('circle', { cx: '220', cy: '68', r: '4', fill: accent }),
      svgEl('line', { x1: '164', y1: '68', x2: '276', y2: '68', stroke: accent, 'stroke-width': '1.6', 'stroke-opacity': '0.7' }),
      svgEl('line', { x1: '220', y1: '14', x2: '220', y2: '122', stroke: accent, 'stroke-width': '1.6', 'stroke-opacity': '0.7' }),
    );
  } else if (macroId === 'robos_dinero') {
    group.append(
      svgEl('circle', { cx: '224', cy: '68', r: '36', fill: 'none', stroke: accent, 'stroke-width': '3', 'stroke-opacity': '0.8' }),
      svgEl('circle', { cx: '224', cy: '68', r: '24', fill: 'none', stroke: accent, 'stroke-width': '1.5', 'stroke-dasharray': '4 6' }),
      svgEl('polygon', { points: '224,42 230,68 218,68', fill: accent, 'fill-opacity': '0.85' }),
      svgEl('rect', { x: '68', y: '72', width: '48', height: '14', rx: '3', fill: accent, 'fill-opacity': '0.26', stroke: accent, 'stroke-width': '1.4' }),
      svgEl('rect', { x: '80', y: '56', width: '48', height: '14', rx: '3', fill: accent, 'fill-opacity': '0.18', stroke: accent, 'stroke-width': '1.4' }),
    );
  } else if (macroId === 'secretos') {
    group.append(
      svgEl('circle', { cx: '222', cy: '68', r: '42', fill: 'none', stroke: accent, 'stroke-width': '1.5', 'stroke-opacity': '0.35' }),
      svgEl('circle', { cx: '222', cy: '68', r: '26', fill: 'none', stroke: accent, 'stroke-width': '1.8', 'stroke-opacity': '0.6' }),
      svgEl('polygon', {
        points: '222,26 258,92 186,92',
        fill: accent,
        'fill-opacity': '0.14',
        stroke: accent,
        'stroke-width': '2',
      }),
      svgEl('circle', { cx: '222', cy: '68', r: '6', fill: accent }),
    );
  } else if (macroId === 'mundo_estilo') {
    group.append(
      svgEl('circle', { cx: '226', cy: '66', r: '34', fill: accent, 'fill-opacity': '0.28' }),
      svgEl('path', {
        d: 'M140 112 Q158 68 182 44 M182 44 Q160 32 142 42 M182 44 Q198 26 218 38 M182 44 Q208 48 220 66',
        fill: 'none',
        stroke: accent,
        'stroke-width': '2.4',
        'stroke-linecap': 'round',
      }),
    );
  } else {
    group.append(
      svgEl('rect', { x: '176', y: '30', width: '76', height: '76', rx: '14', fill: 'none', stroke: accent, 'stroke-width': '2', 'stroke-opacity': '0.55', transform: 'rotate(15 214 68)' }),
      svgEl('circle', { cx: '214', cy: '68', r: '18', fill: accent, 'fill-opacity': '0.24', stroke: accent, 'stroke-width': '1.8' }),
    );
  }

  svg.append(group);
  return svg;
}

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
        // Exact #ID match always wins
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

export function updateSyncPill(store, refs) {
  if (!refs.syncPill || !refs.syncPillText) return;
  let state = 'local';
  let text = 'Demo local';

  if (store.mode === 'github') {
    if (store.syncState === 'saving') {
      state = 'saving';
      text = 'Guardando...';
    } else if (store.syncState === 'dirty') {
      state = 'dirty';
      text = 'Pendiente sync';
    } else if (store.syncState === 'error') {
      state = 'error';
      text = 'Error sync';
    } else {
      state = 'synced';
      text = 'Sincronizado';
    }
  }

  refs.syncPill.dataset.state = state;
  refs.syncPillText.textContent = text;
}

function rebuildSelectOptions(selectEl, values, defaultLabel) {
  const prevValue = selectEl.value || 'all';
  const frag = document.createDocumentFragment();
  const def = makeEl('option', { text: defaultLabel, attrs: { value: 'all' } });
  frag.append(def);

  for (const val of values) {
    frag.append(makeEl('option', { text: val, attrs: { value: val } }));
  }

  selectEl.replaceChildren(frag);
  selectEl.value = values.includes(prevValue) ? prevValue : 'all';
}

function renderStatusTabs(store, refs, handlers) {
  const baseEntries = computeFilteredItems(store, { ignoreStatusTab: true });
  const counts = Object.fromEntries(STATUS_TABS.map((t) => [t.id, 0]));

  for (const { item, state } of baseEntries) {
    counts.all += 1;
    if (!state.done && !state.skipped) counts.pending += 1;
    if (state.favorite && !state.skipped) counts.favorites += 1;
    if (item.needsReview && !state.done && !state.skipped) counts.review += 1;
    if (state.done) counts.done += 1;
    if (state.skipped) counts.skipped += 1;
  }

  const frag = document.createDocumentFragment();
  for (const tab of STATUS_TABS) {
    const isActive = store.filters.statusTab === tab.id;
    const btn = makeEl('button', {
      className: 'tab-btn',
      attrs: {
        type: 'button',
        role: 'tab',
        'aria-selected': String(isActive),
        'data-tab-id': tab.id,
        tabindex: isActive ? '0' : '-1',
      },
    });
    btn.append(document.createTextNode(tab.label));
    btn.append(makeEl('span', { className: 'tab-badge', text: String(counts[tab.id] || 0) }));
    btn.addEventListener('click', () => handlers.onSelectStatusTab(tab.id));
    frag.append(btn);
  }

  refs.statusTablist.replaceChildren(frag);
}

function renderMacroStrip(store, refs, handlers) {
  const entries = computeFilteredItems(store, { ignoreMacro: true });
  const counts = Object.fromEntries(MACRO_CATEGORIES.map((m) => [m.id, 0]));

  for (const { item } of entries) {
    counts.all += 1;
    for (const macroId of item.macros) {
      if (counts[macroId] !== undefined) counts[macroId] += 1;
    }
  }

  // Humor real count even when hidden by default so user can see/toggle
  if (store.filters.hideHumor && counts.humor === 0) {
    counts.humor = store.items.filter((i) => i.primaryMacro === 'humor').length;
  }

  const frag = document.createDocumentFragment();
  for (const macro of MACRO_CATEGORIES) {
    const isSelected = store.filters.macro === macro.id;
    const btn = makeEl('button', {
      className: 'macro-pill',
      attrs: {
        type: 'button',
        'aria-pressed': String(isSelected),
        'data-macro': macro.id,
      },
    });
    btn.append(makeEl('span', { text: macro.icon, attrs: { 'aria-hidden': 'true' } }));
    btn.append(document.createTextNode(macro.label));
    btn.append(makeEl('span', { className: 'macro-count', text: String(counts[macro.id] || 0) }));
    btn.addEventListener('click', () => handlers.onSelectMacro(macro.id));
    frag.append(btn);
  }

  refs.macroStrip.replaceChildren(frag);
}

function renderHeroStage(store, refs, visibleEntries, handlers) {
  if (!refs.heroStage) return;

  if (visibleEntries.length === 0) {
    refs.heroStage.hidden = true;
    refs.heroStage.replaceChildren();
    return;
  }

  const activeEntry =
    visibleEntries.find((entry) => entry.item.idKey === store.activeDetailId) || visibleEntries[0];

  if (store.activeDetailId !== activeEntry.item.idKey) {
    store.activeDetailId = activeEntry.item.idKey;
  }

  const { item, state } = activeEntry;
  const macroMeta = MACRO_BY_ID[item.primaryMacro] || MACRO_BY_ID.por_revisar;
  const platformMeta = getPlatformMeta(item);
  const thumbUrl = resolveItemThumbnail(item);
  const safeCodes = extractSafeCodes(item);
  const isMissable = hasMissableWarning(item);
  const parsedSteps = parseNumberedSteps(item.pasosDetallados);
  const interactiveStepsCount = parsedSteps.steps.filter((s) => s.num !== null).length;
  const checkedStepsCount = Object.values(state.steps || {}).filter(Boolean).length;

  refs.heroStage.hidden = false;
  refs.heroStage.dataset.macro = item.primaryMacro;

  const stage = makeEl('div', { className: 'ps5-hero-inner' });

  // Backdrop decorative SVG layer + real YouTube / custom thumbnail if available
  const artWrap = makeEl('div', { className: 'ps5-hero-backdrop', attrs: { 'aria-hidden': 'true' } });
  artWrap.append(createMacroArtSvg(item.primaryMacro, item.id, 'hero'));
  if (thumbUrl) {
    artWrap.append(createThumbImg(thumbUrl, 'ps5-hero-thumb', true));
  }
  stage.append(artWrap);

  const leftCol = makeEl('div', { className: 'ps5-hero-content' });

  // Eyebrow telemetry badges
  const eyebrow = makeEl('div', { className: 'ps5-hero-eyebrow' });
  eyebrow.append(makeEl('span', { className: 'badge badge-id', text: `#${item.id}` }));
  eyebrow.append(
    makeEl('span', {
      className: 'badge badge-macro',
      text: `${macroMeta.icon} ${macroMeta.label}`,
      attrs: { 'data-macro': item.primaryMacro },
    }),
  );
  eyebrow.append(
    makeEl('span', {
      className: 'ps5-hero-sector hide-sm',
      text: HERO_THEME_LABELS[item.primaryMacro] || item.categoria,
    }),
  );
  if (state.done) {
    eyebrow.append(makeEl('span', { className: 'badge badge-done', text: '✓ Hecha' }));
  }
  if (state.favorite) {
    eyebrow.append(makeEl('span', { className: 'badge badge-fav', text: '★ Favorita' }));
  }
  if (state.skipped) {
    eyebrow.append(makeEl('span', { className: 'badge badge-skip', text: 'Descartada' }));
  }
  if (isMissable) {
    eyebrow.append(makeEl('span', { className: 'badge badge-warn', text: '⚠ Perdible' }));
  }
  if (item.needsReview) {
    eyebrow.append(makeEl('span', { className: 'badge badge-warn', text: '🔍 Por revisar' }));
  }
  leftCol.append(eyebrow);

  // Title + summary
  leftCol.append(makeEl('h2', { className: 'ps5-hero-title', text: item.cleanTitle }));

  const summaryParts = [];
  if (item.actividadPorHacer) summaryParts.push(item.actividadPorHacer);
  else summaryParts.push('Abre el briefing completo para revisar pasos, pistas y notas personales.');

  leftCol.append(makeEl('p', { className: 'ps5-hero-summary', text: summaryParts.join(' ') }));

  // Key HUD Pills (location, reward, safe codes, steps progress, personal note flag)
  const hudPills = makeEl('div', { className: 'ps5-hero-hud-pills' });

  if (item.ubicacionJeanropke) {
    const locBtn = makeEl('button', {
      className: 'ps5-hud-chip',
      attrs: { type: 'button', title: 'Copiar ubicación para buscar en JeanRopke' },
    });
    locBtn.append(makeEl('span', { text: `📍 ${item.ubicacionJeanropke}` }));
    locBtn.addEventListener('click', () => copyToClipboard(item.ubicacionJeanropke, handlers.notify));
    hudPills.append(locBtn);

    const jeanBase = isSafeHttpUrl(store.progress.settings.jeanropkeUrl)
      ? store.progress.settings.jeanropkeUrl
      : 'https://jeanropke.github.io/GTAVIMap/';
    hudPills.append(
      makeEl('a', {
        className: 'ps5-hud-chip ps5-hud-link',
        text: '🗺️ JeanRopke ↗',
        attrs: { href: jeanBase, target: '_blank', rel: 'noopener noreferrer' },
      }),
    );
  }

  if (item.recompensaRequisito) {
    hudPills.append(
      makeEl('span', {
        className: 'ps5-hud-chip ps5-hud-reward',
        text: `🎁 ${item.recompensaRequisito}`,
      }),
    );
  }

  for (const code of safeCodes) {
    const codeBtn = makeEl('button', {
      className: 'ps5-hud-chip ps5-hud-code',
      text: `🔑 ${code} · Copiar`,
      attrs: { type: 'button', title: 'Copiar código al portapapeles' },
    });
    codeBtn.addEventListener('click', () => copyToClipboard(code, handlers.notify));
    hudPills.append(codeBtn);
  }

  if (interactiveStepsCount > 0) {
    hudPills.append(
      makeEl('span', {
        className: 'ps5-hud-chip',
        text: `☑ Pasos: ${checkedStepsCount}/${interactiveStepsCount}`,
      }),
    );
  }

  if (state.note && state.note.trim()) {
    hudPills.append(makeEl('span', { className: 'ps5-hud-chip ps5-hud-note', text: '📝 Con nota personal' }));
  }

  if (hudPills.childElementCount > 0) {
    leftCol.append(hudPills);
  }

  // Primary PS5 Action Row
  const actions = makeEl('div', { className: 'ps5-hero-actions' });

  const openBtn = makeEl('button', {
    className: 'ps5-play-cta',
    text: '▶ Abrir Briefing',
    attrs: { type: 'button' },
  });
  openBtn.addEventListener('click', () => handlers.onOpenDetail(item.idKey, { forceModal: true }));
  actions.append(openBtn);

  const doneBtn = makeEl('button', {
    className: 'ps5-glass-btn',
    text: state.done ? '✓ Completada' : '✓ Marcar hecha',
    attrs: { type: 'button', 'data-kind': 'done', 'aria-pressed': String(state.done) },
  });
  doneBtn.addEventListener('click', () => handlers.onToggleDone(item.idKey));
  actions.append(doneBtn);

  const favBtn = makeEl('button', {
    className: 'ps5-glass-btn',
    text: state.favorite ? '★ En favoritas' : '☆ Favorita',
    attrs: { type: 'button', 'data-kind': 'fav', 'aria-pressed': String(state.favorite) },
  });
  favBtn.addEventListener('click', () => handlers.onToggleFavorite(item.idKey));
  actions.append(favBtn);

  const skipBtn = makeEl('button', {
    className: 'ps5-glass-btn',
    text: state.skipped ? '↩ Restaurar' : 'Descartar',
    attrs: { type: 'button', 'aria-pressed': String(state.skipped) },
  });
  skipBtn.addEventListener('click', () => {
    store.mutateItem(item.idKey, { skipped: !state.skipped });
    handlers.onInspectorStateChanged();
  });
  actions.append(skipBtn);

  if (item.hasSafeUrl) {
    const extBtn = makeEl('a', {
      className: 'ps5-glass-btn ps5-hero-ext-link',
      attrs: {
        href: item.linkOriginal,
        target: '_blank',
        rel: 'noopener noreferrer',
        'data-platform': platformMeta.kind,
      },
    });
    extBtn.append(createPlatformIconSvg(platformMeta.kind, 'sm'));
    extBtn.append(document.createTextNode(`${platformMeta.label} ↗`));
    actions.append(extBtn);
  }

  leftCol.append(actions);
  stage.append(leftCol);

  refs.heroStage.replaceChildren(stage);
}

/**
 * Tile visual estilo carátula de consola PS5 (usado en modos Consola y Estantes).
 */
function buildConsoleTile(entry, store, handlers) {
  const { item, state } = entry;
  const macroMeta = MACRO_BY_ID[item.primaryMacro] || MACRO_BY_ID.por_revisar;
  const platformMeta = getPlatformMeta(item);
  const thumbUrl = resolveItemThumbnail(item);
  const isActive = store.activeDetailId === item.idKey;
  const isMissable = hasMissableWarning(item);
  const safeCodes = extractSafeCodes(item);

  const tile = makeEl('article', {
    className: 'ps5-tile',
    attrs: {
      'data-id': item.idKey,
      'data-macro': item.primaryMacro,
      'data-active': String(isActive),
      'data-done': String(state.done),
      'data-fav': String(state.favorite),
      'data-skipped': String(state.skipped),
      tabindex: '0',
    },
  });

  // Cover artwork header + real video thumbnail o link preview visual
  const cover = makeEl('div', {
    className: 'ps5-tile-cover',
    attrs: thumbUrl ? { 'data-has-thumb': 'true' } : {},
  });
  cover.append(createMacroArtSvg(item.primaryMacro, item.id, 'tile'));
  if (thumbUrl) {
    cover.append(createThumbImg(thumbUrl, 'ps5-tile-thumb', false));
  }

  const coverOverlayTop = makeEl('div', { className: 'ps5-tile-top' });
  if (store.filters.batchMode) {
    const chk = makeEl('input', {
      className: 'batch-checkbox',
      attrs: {
        type: 'checkbox',
        'aria-label': `Seleccionar actividad #${item.id}`,
      },
    });
    chk.checked = store.selectedIds.has(item.idKey);
    chk.addEventListener('click', (e) => e.stopPropagation());
    chk.addEventListener('change', () => handlers.onToggleBatchSelect(item.idKey, chk.checked));
    coverOverlayTop.append(chk);
  } else {
    coverOverlayTop.append(makeEl('span', { className: 'ps5-tile-id mono', text: `#${item.id}` }));
  }

  const coverBadges = makeEl('div', { className: 'ps5-tile-trophies' });
  if (state.favorite) coverBadges.append(makeEl('span', { className: 'tile-trophy is-fav', text: '★', attrs: { title: 'Favorita' } }));
  if (state.done) coverBadges.append(makeEl('span', { className: 'tile-trophy is-done', text: '✓', attrs: { title: 'Completada' } }));
  if (isMissable) coverBadges.append(makeEl('span', { className: 'tile-trophy is-warn', text: '⚠', attrs: { title: 'Perdible' } }));
  if (safeCodes.length > 0) coverBadges.append(makeEl('span', { className: 'tile-trophy is-code', text: '🔑', attrs: { title: `Código: ${safeCodes[0]}` } }));
  coverOverlayTop.append(coverBadges);
  cover.append(coverOverlayTop);

  // Cuando es un enlace sin miniatura directa (Threads, Instagram, YouTube Post, web), mostrar chip de dominio estilo link-card
  if (!thumbUrl && item.hasSafeUrl) {
    const previewPill = makeEl('div', {
      className: 'ps5-tile-link-preview',
      attrs: { 'data-platform': platformMeta.kind, 'aria-hidden': 'true' },
    });
    previewPill.append(createPlatformIconSvg(platformMeta.kind, 'lg'));
    previewPill.append(makeEl('span', { text: platformMeta.host || platformMeta.label }));
    cover.append(previewPill);
  }

  // Subtle corner macro label inside cover bottom
  const coverBottom = makeEl('div', { className: 'ps5-tile-cover-bottom' });
  coverBottom.append(
    makeEl('span', {
      className: 'ps5-tile-genre',
      text: `${macroMeta.icon} ${macroMeta.label}`,
    }),
  );
  if (item.ubicacionJeanropke) {
    coverBottom.append(makeEl('span', { className: 'ps5-tile-pin', text: '📍', attrs: { title: item.ubicacionJeanropke } }));
  }
  cover.append(coverBottom);
  tile.append(cover);

  // Cuerpo limpio con título, resumen breve y acceso directo al link desde afuera
  const body = makeEl('div', { className: 'ps5-tile-body' });
  const copyWrap = makeEl('div', { className: 'ps5-tile-copy' });
  copyWrap.append(makeEl('h3', { className: 'ps5-tile-title', text: item.cleanTitle }));
  if (item.actividadPorHacer) {
    copyWrap.append(makeEl('p', { className: 'ps5-tile-snippet hide-sm', text: item.actividadPorHacer }));
  }
  body.append(copyWrap);

  const footer = makeEl('div', { className: 'ps5-tile-footer' });
  if (item.hasSafeUrl) {
    footer.append(createDirectLinkBtn(item, platformMeta));
  } else {
    footer.append(
      makeEl('span', {
        className: 'ps5-tile-platform',
        text: item.plataforma || 'Solo nota',
      }),
    );
  }

  const quickBtns = makeEl('div', { className: 'ps5-tile-quick' });

  const favBtn = makeEl('button', {
    className: 'tile-micro-btn',
    text: state.favorite ? '★' : '☆',
    attrs: {
      type: 'button',
      'data-kind': 'fav',
      'aria-label': state.favorite ? 'Quitar de favoritas' : 'Marcar como favorita',
      'aria-pressed': String(state.favorite),
    },
  });
  favBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    handlers.onToggleFavorite(item.idKey);
  });

  const doneBtn = makeEl('button', {
    className: 'tile-micro-btn',
    text: '✓',
    attrs: {
      type: 'button',
      'data-kind': 'done',
      'aria-label': state.done ? 'Marcar como pendiente' : 'Marcar como hecha',
      'aria-pressed': String(state.done),
    },
  });
  doneBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    handlers.onToggleDone(item.idKey);
  });

  const briefingBtn = makeEl('button', {
    className: 'tile-briefing-btn',
    text: 'Briefing ▶',
    attrs: {
      type: 'button',
      'aria-label': `Abrir briefing completo de actividad #${item.id}`,
    },
  });
  briefingBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    handlers.onOpenDetail(item.idKey, { forceModal: true });
  });

  quickBtns.append(favBtn, doneBtn, briefingBtn);
  footer.append(quickBtns);
  body.append(footer);
  tile.append(body);

  tile.addEventListener('click', (e) => {
    if (store.filters.batchMode) {
      handlers.onToggleBatchSelect(item.idKey, !store.selectedIds.has(item.idKey));
      return;
    }
    if (e.target.closest('a, button, input')) return;
    handlers.onOpenDetail(item.idKey);
  });

  tile.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handlers.onOpenDetail(item.idKey, { forceModal: isActive });
    }
  });

  return tile;
}

/**
 * Fila compacta de consola (modo Lista / gestión rápida).
 */
function buildCompactRow(entry, store, handlers) {
  const { item, state } = entry;
  const macroMeta = MACRO_BY_ID[item.primaryMacro] || MACRO_BY_ID.por_revisar;
  const platformMeta = getPlatformMeta(item);
  const safeCodes = extractSafeCodes(item);

  const row = makeEl('article', {
    className: 'ps5-list-row',
    attrs: {
      'data-id': item.idKey,
      'data-macro': item.primaryMacro,
      'data-active': String(store.activeDetailId === item.idKey),
      'data-done': String(state.done),
      'data-fav': String(state.favorite),
      'data-skipped': String(state.skipped),
    },
  });

  if (store.filters.batchMode) {
    const chk = makeEl('input', {
      className: 'batch-checkbox',
      attrs: { type: 'checkbox', 'aria-label': `Seleccionar #${item.id}` },
    });
    chk.checked = store.selectedIds.has(item.idKey);
    chk.addEventListener('click', (e) => e.stopPropagation());
    chk.addEventListener('change', () => handlers.onToggleBatchSelect(item.idKey, chk.checked));
    row.append(chk);
  }

  row.append(makeEl('span', { className: 'badge badge-id', text: `#${item.id}` }));

  const textCol = makeEl('div', { className: 'ps5-list-main' });
  const titleLine = makeEl('div', { className: 'ps5-list-title', text: item.cleanTitle });
  const metaLine = makeEl('div', { className: 'ps5-list-meta' });
  metaLine.append(
    makeEl('span', { className: 'badge badge-macro', text: `${macroMeta.icon} ${macroMeta.label}`, attrs: { 'data-macro': item.primaryMacro } }),
  );
  if (item.ubicacionJeanropke) {
    metaLine.append(makeEl('span', { className: 'ps5-list-loc', text: `📍 ${item.ubicacionJeanropke}` }));
  }
  if (safeCodes.length > 0) {
    metaLine.append(makeEl('span', { className: 'badge badge-code', text: `🔑 ${safeCodes[0]}` }));
  }
  textCol.append(titleLine, metaLine);
  row.append(textCol);

  const actions = makeEl('div', { className: 'ps5-list-actions' });

  if (item.hasSafeUrl) {
    actions.append(createDirectLinkBtn(item, platformMeta));
  }

  const favBtn = makeEl('button', {
    className: 'tile-micro-btn',
    text: state.favorite ? '★' : '☆',
    attrs: { type: 'button', 'data-kind': 'fav', 'aria-pressed': String(state.favorite), 'aria-label': 'Favorita' },
  });
  favBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    handlers.onToggleFavorite(item.idKey);
  });

  const doneBtn = makeEl('button', {
    className: 'tile-micro-btn',
    text: '✓',
    attrs: { type: 'button', 'data-kind': 'done', 'aria-pressed': String(state.done), 'aria-label': 'Hecha' },
  });
  doneBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    handlers.onToggleDone(item.idKey);
  });

  const openBtn = makeEl('button', {
    className: 'btn btn-sm btn-ghost',
    text: 'Briefing ▶',
    attrs: { type: 'button' },
  });
  openBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    handlers.onOpenDetail(item.idKey, { forceModal: true });
  });

  actions.append(favBtn, doneBtn, openBtn);
  row.append(actions);

  row.addEventListener('click', () => {
    if (store.filters.batchMode) {
      handlers.onToggleBatchSelect(item.idKey, !store.selectedIds.has(item.idKey));
      return;
    }
    handlers.onOpenDetail(item.idKey, { forceModal: true });
  });

  return row;
}

function renderMissionsContainer(store, refs, visibleEntries, handlers) {
  if (visibleEntries.length === 0) {
    const empty = makeEl('div', { className: 'empty-state ps5-empty' });
    empty.append(makeEl('h3', { text: 'No hay misiones con estos filtros' }));
    empty.append(
      makeEl('p', {
        text: 'Prueba cambiar de pestaña de estado, activar Humor o limpiar la búsqueda actual.',
      }),
    );
    const resetBtn = makeEl('button', {
      className: 'btn btn-teal',
      text: 'Restablecer filtros',
      attrs: { type: 'button' },
    });
    resetBtn.addEventListener('click', handlers.onClearFilters);
    empty.append(resetBtn);
    refs.missionsContainer.replaceChildren(empty);
    return;
  }

  const mode = store.filters.viewMode || 'console';

  if (mode === 'grouped') {
    const groups = new Map();
    for (const macro of MACRO_CATEGORIES) {
      if (macro.id === 'all') continue;
      groups.set(macro.id, []);
    }

    for (const entry of visibleEntries) {
      const bucket = groups.get(entry.item.primaryMacro) || groups.get('por_revisar');
      if (bucket) bucket.push(entry);
    }

    const shelvesWrap = makeEl('div', { className: 'ps5-shelves-stack' });
    for (const [macroId, entries] of groups.entries()) {
      if (entries.length === 0) continue;
      const meta = MACRO_BY_ID[macroId] || MACRO_BY_ID.por_revisar;
      const shelf = makeEl('section', {
        className: 'ps5-shelf',
        attrs: { 'data-macro': macroId },
      });

      const header = makeEl('div', { className: 'ps5-shelf-header' });
      header.append(
        makeEl('h3', { className: 'ps5-shelf-title', text: `${meta.icon} ${meta.label}` }),
        makeEl('span', { className: 'ps5-shelf-count mono', text: `${entries.length}` }),
      );
      shelf.append(header);

      const row = makeEl('div', { className: 'ps5-shelf-row' });
      for (const entry of entries) {
        row.append(buildConsoleTile(entry, store, handlers));
      }
      shelf.append(row);
      shelvesWrap.append(shelf);
    }
    refs.missionsContainer.replaceChildren(shelvesWrap);
    return;
  }

  if (mode === 'list') {
    const listWrap = makeEl('div', { className: 'ps5-list' });
    for (const entry of visibleEntries) {
      listWrap.append(buildCompactRow(entry, store, handlers));
    }
    refs.missionsContainer.replaceChildren(listWrap);
    return;
  }

  // Default: 'console' (PS5 Visual Cover Tile Grid, también fallback compatible para legacy 'grid')
  const grid = makeEl('div', { className: 'ps5-tiles-grid' });
  for (const entry of visibleEntries) {
    grid.append(buildConsoleTile(entry, store, handlers));
  }
  refs.missionsContainer.replaceChildren(grid);
}

export function renderApp(store, refs, handlers) {
  if (store.mode === 'login') return;

  // Repo indicator
  if (store.mode === 'github') {
    refs.repoIndicator.textContent = `${store.config.owner}/${store.config.repo}`;
  } else {
    refs.repoIndicator.textContent = 'Modo Demo';
  }

  // Top PS5 OS Section Switcher
  const isTodoActive = store.activeSection === 'todo';
  if (refs.btnNavCatalog) {
    refs.btnNavCatalog.setAttribute('aria-pressed', String(!isTodoActive));
  }
  if (refs.btnToggleTodo) {
    refs.btnToggleTodo.setAttribute('aria-pressed', String(isTodoActive));
  }
  if (refs.todoNavBadge) {
    const pendingTodos = store.getActiveTodos().filter((t) => t.status !== 'done').length;
    refs.todoNavBadge.textContent = String(pendingTodos);
  }

  // Progress HUD
  const relevantItems = store.filters.hideHumor
    ? store.items.filter((i) => i.primaryMacro !== 'humor')
    : store.items;
  const doneCount = relevantItems.filter((i) => store.getItemState(i.idKey).done).length;
  const totalCount = relevantItems.length;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  refs.progressRing.style.setProperty('--pct', `${pct}%`);
  refs.progressRing.setAttribute('aria-valuenow', String(pct));
  refs.progressPercent.textContent = `${pct}%`;
  refs.progressSummary.textContent = `${doneCount} / ${totalCount}`;

  updateSyncPill(store, refs);

  // Dynamic selects
  const platforms = [...new Set(store.items.map((i) => i.plataforma).filter(Boolean))].sort();
  const categories = [...new Set(store.items.map((i) => i.categoria).filter(Boolean))].sort();
  rebuildSelectOptions(refs.filterPlatform, platforms, 'Plataforma: Todas');
  rebuildSelectOptions(refs.filterCategory, categories, 'Sub-categoría: Todas');

  // Sync filter control UI state
  refs.filterPlatform.value = store.filters.platform;
  refs.filterCategory.value = store.filters.category;
  refs.filterAccess.value = store.filters.access;
  refs.sortBy.value = store.filters.sortBy;
  refs.toggleHideHumor.checked = Boolean(store.filters.hideHumor);
  refs.toggleBatchMode.checked = Boolean(store.filters.batchMode);

  const normalizedViewMode =
    store.filters.viewMode === 'grid' ? 'console' : store.filters.viewMode || 'console';
  for (const btn of refs.viewModeButtons) {
    btn.setAttribute('aria-pressed', String(btn.dataset.viewMode === normalizedViewMode));
  }

  const hasExtraFilters =
    store.filters.macro !== 'all' ||
    Boolean(store.filters.search.trim()) ||
    store.filters.platform !== 'all' ||
    store.filters.category !== 'all' ||
    store.filters.access !== 'all';

  refs.filterDrawer.hidden = !store.filtersDrawerOpen;
  refs.btnToggleFilters.setAttribute('aria-expanded', String(store.filtersDrawerOpen));
  refs.btnToggleFilters.dataset.hasActive = String(
    store.filters.platform !== 'all' ||
      store.filters.category !== 'all' ||
      store.filters.access !== 'all' ||
      store.filters.batchMode,
  );
  refs.btnClearFilters.hidden = !hasExtraFilters;

  // JeanRopke top link
  const jeanUrl = isSafeHttpUrl(store.progress.settings.jeanropkeUrl)
    ? store.progress.settings.jeanropkeUrl
    : 'https://jeanropke.github.io/GTAVIMap/';
  refs.headerJeanropkeLink.href = jeanUrl;

  // Render Catalog Sub-Nav, Hero Stage & Tiles
  renderStatusTabs(store, refs, handlers);
  renderMacroStrip(store, refs, handlers);

  const visibleEntries = computeFilteredItems(store);
  refs.resultsCount.textContent = `${visibleEntries.length} ${
    visibleEntries.length === 1 ? 'actividad' : 'actividades'
  }`;

  renderHeroStage(store, refs, visibleEntries, handlers);
  renderMissionsContainer(store, refs, visibleEntries, handlers);

  // Batch floating bar
  const showBatch =
    (store.filters.batchMode || store.selectedIds.size > 0) && store.activeSection === 'catalog';
  refs.batchBar.hidden = !showBatch;
  refs.batchCount.textContent = `${store.selectedIds.size} seleccionadas`;
}
