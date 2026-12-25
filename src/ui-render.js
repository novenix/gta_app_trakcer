import {
  MACRO_BY_ID,
  MACRO_CATEGORIES,
  isAccessBrokenOrManual,
  isAccessIncomplete,
} from './config.js';
import { normalizeForSearch } from './csv-parser.js';
import { extractRelatedIds, extractSafeCodes, hasMissableWarning } from './text-enhancers.js';

const STATUS_TABS = Object.freeze([
  { id: 'pending', label: 'Pendientes' },
  { id: 'favorites', label: 'Favoritas' },
  { id: 'review', label: 'Por revisar' },
  { id: 'done', label: 'Hechas' },
  { id: 'skipped', label: 'Descartadas' },
  { id: 'all', label: 'Todas' },
]);

export function computeFilteredItems(store, { ignoreMacro = false, ignoreStatusTab = false } = {}) {
  const f = store.filters;
  const query = normalizeForSearch(f.search.trim());
  const allowHumorExplicitly =
    f.macro === 'humor' || f.category.toLowerCase() === 'humor';

  const result = [];

  for (const item of store.items) {
    const state = store.getItemState(item.idKey);

    if (f.hideHumor && !allowHumorExplicitly && item.primaryMacro === 'humor') {
      continue;
    }

    if (!ignoreStatusTab) {
      if (f.statusTab === 'pending' && (state.done || state.skipped)) continue;
      if (f.statusTab === 'favorites' && (!state.favorite || state.skipped)) continue;
      if (f.statusTab === 'review' && !item.needsReview) continue;
      if (f.statusTab === 'done' && !state.done) continue;
      if (f.statusTab === 'skipped' && !state.skipped) continue;
    }

    if (!ignoreMacro && f.macro !== 'all' && !item.macros.includes(f.macro)) {
      continue;
    }

    if (f.platform !== 'all' && item.plataforma !== f.platform) {
      continue;
    }

    if (f.category !== 'all' && item.categoria !== f.category) {
      continue;
    }

    if (f.access === 'complete' && isAccessIncomplete(item.estadoAcceso)) {
      continue;
    }
    if (f.access === 'partial' && !item.estadoAcceso.toLowerCase().startsWith('accedido_parcial')) {
      continue;
    }
    if (
      f.access === 'manual' &&
      !isAccessBrokenOrManual(item.estadoAcceso) &&
      item.rawTitle !== ''
    ) {
      continue;
    }

    if (query) {
      const noteNorm = normalizeForSearch(state.note);
      if (!item.searchBlob.includes(query) && !noteNorm.includes(query)) {
        continue;
      }
    }

    result.push({ item, state });
  }

  return result.toSorted((a, b) => {
    if (f.sortBy === 'id-desc') return b.item.id - a.item.id;
    if (f.sortBy === 'date-desc') {
      const diff = b.item.dateSortKey - a.item.dateSortKey;
      return diff !== 0 ? diff : b.item.id - a.item.id;
    }
    if (f.sortBy === 'fav-first') {
      if (a.state.favorite !== b.state.favorite) return a.state.favorite ? -1 : 1;
      return a.item.id - b.item.id;
    }
    return a.item.id - b.item.id;
  });
}

function makeEl(tag, { className, text, attrs } = {}) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) {
        el.setAttribute(k, String(v));
      }
    }
  }
  return el;
}

function renderCard({ item, state }, store, handlers) {
  const macro = MACRO_BY_ID[item.primaryMacro] || MACRO_BY_ID.mundo_estilo;
  const codes = extractSafeCodes(item);
  const related = extractRelatedIds(item, store.itemsById);
  const missable = hasMissableWarning(item);

  const card = makeEl('article', {
    className: 'mission-card',
    attrs: {
      'data-id': item.idKey,
      'data-done': String(state.done),
      'data-skipped': String(state.skipped),
    },
  });

  // Top row: meta badges + action buttons
  const topRow = makeEl('div', { className: 'card-top' });
  const topMeta = makeEl('div', { className: 'card-top-meta' });

  if (store.filters.batchMode) {
    const cb = makeEl('input', {
      className: 'batch-checkbox',
      attrs: {
        type: 'checkbox',
        'aria-label': `Seleccionar actividad #${item.id}`,
      },
    });
    cb.checked = store.selectedIds.has(item.idKey);
    cb.addEventListener('change', () => handlers.onToggleBatchSelect(item.idKey, cb.checked));
    topMeta.append(cb);
  }

  topMeta.append(makeEl('span', { className: 'id-tag', text: `#${item.id}` }));
  topMeta.append(
    makeEl('span', {
      className: `chip chip-${macro.accent === 'neutral' ? 'sky' : macro.accent}`,
      text: `${macro.icon} ${macro.label}`,
    }),
  );

  if (item.plataforma) {
    topMeta.append(makeEl('span', { className: 'chip', text: item.plataforma }));
  }

  if (missable) {
    topMeta.append(makeEl('span', { className: 'chip chip-amber', text: 'Perdible' }));
  } else if (item.needsReview) {
    topMeta.append(makeEl('span', { className: 'chip chip-amber', text: 'Revisar' }));
  }

  const actions = makeEl('div', { className: 'card-actions' });

  const favBtn = makeEl('button', {
    className: 'icon-toggle',
    text: state.favorite ? '★' : '☆',
    attrs: {
      type: 'button',
      'data-kind': 'fav',
      'aria-pressed': String(state.favorite),
      'aria-label': state.favorite
        ? `Quitar de favoritas actividad #${item.id}`
        : `Marcar como favorita actividad #${item.id}`,
    },
  });
  favBtn.addEventListener('click', () => handlers.onToggleFavorite(item.idKey));

  const doneBtn = makeEl('button', {
    className: 'icon-toggle',
    text: state.done ? '✓' : '○',
    attrs: {
      type: 'button',
      'data-kind': 'done',
      'aria-pressed': String(state.done),
      'aria-label': state.done
        ? `Marcar como pendiente actividad #${item.id}`
        : `Marcar como hecha actividad #${item.id}`,
    },
  });
  doneBtn.addEventListener('click', () => handlers.onToggleDone(item.idKey));

  actions.append(favBtn, doneBtn);
  topRow.append(topMeta, actions);
  card.append(topRow);

  // Title button opens detail modal
  const heading = makeEl('h3', { className: 'card-heading' });
  const titleBtn = makeEl('button', {
    className: 'card-title-btn',
    text: item.cleanTitle || item.title,
    attrs: { type: 'button' },
  });
  titleBtn.addEventListener('click', () => handlers.onOpenDetail(item.idKey));
  heading.append(titleBtn);
  card.append(heading);

  if (item.actividadPorHacer) {
    card.append(makeEl('p', { className: 'card-summary', text: item.actividadPorHacer }));
  }

  // Footer chips: ubicación, códigos, nota personal, categoría exacta
  const footer = makeEl('div', { className: 'card-footer' });
  const hints = makeEl('div', { className: 'card-hints' });

  if (item.ubicacionJeanropke && !/^sin ubicaci[oó]n/i.test(item.ubicacionJeanropke)) {
    const locShort = item.ubicacionJeanropke.split(/[.;(]/)[0].slice(0, 38);
    hints.append(makeEl('span', { className: 'chip', text: `📍 ${locShort}` }));
  }

  if (codes.length > 0) {
    hints.append(makeEl('span', { className: 'chip chip-amber mono', text: `🔑 ${codes[0]}` }));
  }

  if (related.length > 0) {
    hints.append(
      makeEl('span', {
        className: 'chip',
        text: `🔗 ${related.length} rel.`,
      }),
    );
  }

  if (state.steps?.length > 0 && !state.done) {
    hints.append(
      makeEl('span', {
        className: 'chip chip-teal',
        text: `☑ ${state.steps.length} ${state.steps.length === 1 ? 'paso' : 'pasos'}`,
      }),
    );
  }

  if (state.note) {
    hints.append(makeEl('span', { className: 'chip chip-teal', text: '📝 Nota' }));
  }

  const rightHint = makeEl('span', {
    className: 'field-hint mono',
    text: item.categoria,
  });

  footer.append(hints, rightHint);
  card.append(footer);

  return card;
}

export function updateSyncPill(store, refs) {
  const syncLabels = {
    synced: 'Sincronizado',
    dirty: 'Cambios pendientes',
    saving: 'Guardando...',
    error: 'Error de sync',
  };
  refs.syncPill.setAttribute('data-state', store.syncState);
  refs.syncPillText.textContent =
    store.mode === 'demo' ? 'Demo local' : syncLabels[store.syncState] || 'Sincronizado';
  if (store.lastSyncError) {
    refs.syncPill.setAttribute('title', store.lastSyncError);
  } else {
    refs.syncPill.removeAttribute('title');
  }
}

export function renderApp(store, refs, handlers) {
  // 1. Header repo & sync indicator
  refs.repoIndicator.textContent =
    store.mode === 'github'
      ? `${store.config.owner}/${store.config.repo} · ${store.config.csvPath}`
      : 'Modo Demo local (datos de ejemplo)';

  updateSyncPill(store, refs);

  // 2. Progreso global (excluye humor oculto y descartadas)
  let countable = 0;
  let completed = 0;
  for (const item of store.items) {
    const st = store.getItemState(item.idKey);
    if (store.filters.hideHumor && item.primaryMacro === 'humor') continue;
    if (st.skipped) continue;
    countable += 1;
    if (st.done) completed += 1;
  }
  const pct = countable > 0 ? Math.round((completed / countable) * 100) : 0;
  refs.progressSummary.textContent = `${completed} / ${countable} completadas`;
  refs.progressPercent.textContent = `${pct}%`;
  refs.globalProgress.value = pct;

  // JeanRopke URL
  refs.headerJeanropkeLink.href = store.progress.settings.jeanropkeUrl;

  // 3. Tira de Macro-Categorías
  const macroBaseItems = computeFilteredItems(store, { ignoreMacro: true });
  const macroButtons = MACRO_CATEGORIES.map((macro) => {
    const count =
      macro.id === 'all'
        ? macroBaseItems.length
        : macroBaseItems.filter(({ item }) => item.macros.includes(macro.id)).length;

    const btn = makeEl('button', {
      className: 'macro-pill',
      attrs: {
        type: 'button',
        'aria-pressed': String(store.filters.macro === macro.id),
      },
    });
    btn.append(
      makeEl('span', { text: `${macro.icon} ${macro.label}` }),
      makeEl('span', { className: 'macro-count', text: String(count) }),
    );
    btn.addEventListener('click', () => handlers.onSelectMacro(macro.id));
    return btn;
  });
  refs.macroStrip.replaceChildren(...macroButtons);

  // 4. Pestañas de estado (mantener tablist en una sola fila scrollable)
  const tabBaseItems = computeFilteredItems(store, { ignoreStatusTab: true });
  const tabCounts = {
    pending: 0,
    favorites: 0,
    review: 0,
    done: 0,
    skipped: 0,
    all: tabBaseItems.length,
  };
  for (const { item, state } of tabBaseItems) {
    if (!state.done && !state.skipped) tabCounts.pending += 1;
    if (state.favorite && !state.skipped) tabCounts.favorites += 1;
    if (item.needsReview) tabCounts.review += 1;
    if (state.done) tabCounts.done += 1;
    if (state.skipped) tabCounts.skipped += 1;
  }

  const tabNodes = STATUS_TABS.map((tab) => {
    const isSelected = store.activeSection === 'catalog' && store.filters.statusTab === tab.id;
    const isFocusable = store.filters.statusTab === tab.id;
    const btn = makeEl('button', {
      className: 'tab-btn',
      attrs: {
        type: 'button',
        role: 'tab',
        id: `tab-${tab.id}`,
        'aria-selected': String(isSelected),
        tabindex: isFocusable ? '0' : '-1',
      },
    });
    btn.append(
      makeEl('span', { text: tab.label }),
      makeEl('span', { className: 'tab-badge', text: String(tabCounts[tab.id]) }),
    );
    btn.addEventListener('click', () => handlers.onSelectStatusTab(tab.id));
    return btn;
  });
  refs.statusTablist.replaceChildren(...tabNodes);

  // 5. Selectores de plataforma y sub-categoría dinámicos
  const platforms = [...new Set(store.items.map((i) => i.plataforma).filter(Boolean))].toSorted();
  const categories = [...new Set(store.items.map((i) => i.categoria).filter(Boolean))].toSorted();

  const platOptions = [
    makeEl('option', { text: 'Plataforma: Todas', attrs: { value: 'all' } }),
    ...platforms.map((p) => makeEl('option', { text: p, attrs: { value: p } })),
  ];
  refs.filterPlatform.replaceChildren(...platOptions);
  refs.filterPlatform.value = platforms.includes(store.filters.platform) ? store.filters.platform : 'all';

  const catOptions = [
    makeEl('option', { text: 'Sub-categoría: Todas', attrs: { value: 'all' } }),
    ...categories.map((c) => makeEl('option', { text: c, attrs: { value: c } })),
  ];
  refs.filterCategory.replaceChildren(...catOptions);
  refs.filterCategory.value = categories.includes(store.filters.category) ? store.filters.category : 'all';

  refs.filterAccess.value = store.filters.access;
  refs.sortBy.value = store.filters.sortBy;
  refs.toggleHideHumor.checked = store.filters.hideHumor;
  refs.toggleBatchMode.checked = store.filters.batchMode;

  for (const btn of refs.viewModeButtons) {
    btn.setAttribute('aria-pressed', String(btn.dataset.viewMode === store.filters.viewMode));
  }

  const hasActiveFilter =
    store.filters.macro !== 'all' ||
    store.filters.search.trim() !== '' ||
    store.filters.platform !== 'all' ||
    store.filters.category !== 'all' ||
    store.filters.access !== 'all';
  refs.btnClearFilters.hidden = !hasActiveFilter;

  // 6. Listado principal
  const visibleEntries = computeFilteredItems(store);
  refs.resultsCount.textContent = `${visibleEntries.length} ${
    visibleEntries.length === 1 ? 'actividad visible' : 'actividades visibles'
  }`;

  if (visibleEntries.length === 0) {
    const empty = makeEl('div', { className: 'empty-state' });
    empty.append(
      makeEl('h2', { text: 'No hay actividades con estos filtros' }),
      makeEl('p', {
        className: 'login-subtitle',
        text: 'Prueba cambiar de pestaña, limpiar la búsqueda o mostrar la categoría Humor.',
      }),
    );
    const resetBtn = makeEl('button', {
      className: 'btn btn-primary btn-sm',
      text: 'Restablecer filtros',
      attrs: { type: 'button' },
    });
    resetBtn.addEventListener('click', handlers.onClearFilters);
    empty.append(resetBtn);
    refs.missionsContainer.replaceChildren(empty);
  } else if (store.filters.viewMode === 'grouped') {
    const stack = makeEl('div', { className: 'group-stack' });
    const grouped = Map.groupBy(visibleEntries, ({ item }) => item.primaryMacro);

    for (const macro of MACRO_CATEGORIES) {
      if (macro.id === 'all') continue;
      const entries = grouped.get(macro.id);
      if (!entries || entries.length === 0) continue;

      const doneInGroup = entries.filter((e) => e.state.done).length;
      const details = makeEl('details', { className: 'group-details', attrs: { open: '' } });
      const summary = makeEl('summary', { className: 'group-summary' });

      const left = makeEl('div', { className: 'group-summary-left' });
      left.append(
        makeEl('span', { className: 'group-chevron', text: '▸', attrs: { 'aria-hidden': 'true' } }),
        makeEl('span', { text: `${macro.icon} ${macro.label}` }),
        makeEl('span', { className: 'macro-count', text: `${doneInGroup}/${entries.length}` }),
      );

      const right = makeEl('div', { className: 'group-summary-right' });
      const prog = makeEl('progress', {
        className: 'dossier-progress',
        attrs: {
          value: entries.length > 0 ? Math.round((doneInGroup / entries.length) * 100) : 0,
          max: 100,
          'aria-label': `Progreso en ${macro.label}`,
        },
      });
      right.append(prog);
      summary.append(left, right);

      const body = makeEl('div', { className: 'group-body' });
      const grid = makeEl('div', { className: 'missions-grid' });
      grid.replaceChildren(...entries.map((entry) => renderCard(entry, store, handlers)));
      body.append(grid);
      details.append(summary, body);
      stack.append(details);
    }

    refs.missionsContainer.replaceChildren(stack);
  } else {
    const wrapper = makeEl('div', {
      className: store.filters.viewMode === 'list' ? 'missions-list' : 'missions-grid',
    });
    wrapper.replaceChildren(...visibleEntries.map((entry) => renderCard(entry, store, handlers)));
    refs.missionsContainer.replaceChildren(wrapper);
  }

  // 7. Barra de lote
  const selectedCount = store.selectedIds.size;
  refs.batchBar.hidden =
    store.activeSection !== 'catalog' || !store.filters.batchMode || selectedCount === 0;
  refs.batchCount.textContent = `${selectedCount} ${
    selectedCount === 1 ? 'seleccionada' : 'seleccionadas'
  }`;
}
