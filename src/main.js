import { TrackerStore } from './state.js';
import { computeFilteredItems, renderApp, updateSyncPill } from './ui-render.js';
import { buildAiPromptPayload, renderTodoSection } from './todo-view.js';
import {
  copyToClipboard,
  createConfirmHelper,
  createCsvUploadController,
  createDetailController,
  enableDialogLightDismissFallback,
} from './ui-modals.js';

const store = new TrackerStore();

const refs = {
  loginView: document.getElementById('login-view'),
  loginForm: document.getElementById('login-form'),
  cfgOwner: document.getElementById('cfg-owner'),
  cfgRepo: document.getElementById('cfg-repo'),
  cfgBranch: document.getElementById('cfg-branch'),
  cfgCsvPath: document.getElementById('cfg-csv-path'),
  cfgToken: document.getElementById('cfg-token'),
  togglePatBtn: document.getElementById('toggle-pat-visibility'),
  loginError: document.getElementById('login-error'),
  loginSubmitBtn: document.getElementById('login-submit-btn'),
  demoModeBtn: document.getElementById('demo-mode-btn'),

  appShell: document.getElementById('app-shell'),
  repoIndicator: document.getElementById('repo-indicator'),
  hudClock: document.getElementById('hud-clock'),
  progressRing: document.getElementById('progress-ring'),
  progressSummary: document.getElementById('progress-summary-text'),
  progressPercent: document.getElementById('progress-percent-text'),
  syncPill: document.getElementById('sync-pill'),
  syncPillText: document.getElementById('sync-pill-text'),

  btnNavCatalog: document.getElementById('btn-nav-catalog'),
  btnRefresh: document.getElementById('btn-refresh'),
  btnRandom: document.getElementById('btn-random'),
  btnOpenCsv: document.getElementById('btn-open-csv'),
  btnOpenSettings: document.getElementById('btn-open-settings'),
  btnLogout: document.getElementById('btn-logout'),

  macroStrip: document.getElementById('macro-strip'),
  heroStage: document.getElementById('ps5-hero-stage'),
  statusTablist: document.getElementById('status-tablist'),
  btnToggleTodo: document.getElementById('btn-toggle-todo'),
  todoNavBadge: document.getElementById('todo-nav-badge'),
  catalogSection: document.getElementById('catalog-section'),
  todoSection: document.getElementById('todo-section'),
  todoAddForm: document.getElementById('todo-add-form'),
  todoInputTitle: document.getElementById('todo-input-title'),
  todoInputTag: document.getElementById('todo-input-tag'),
  todoInputLink: document.getElementById('todo-input-link'),
  todoInputNote: document.getElementById('todo-input-note'),
  todoSearchInput: document.getElementById('todo-search-input'),
  todoFilterButtons: [...document.querySelectorAll('[data-todo-filter]')],
  todoCountPending: document.getElementById('todo-count-pending'),
  todoCountDone: document.getElementById('todo-count-done'),
  todoCountAll: document.getElementById('todo-count-all'),
  todoListContainer: document.getElementById('todo-list-container'),
  btnCopyTodoAi: document.getElementById('btn-copy-todo-ai'),
  btnDownloadTodoJson: document.getElementById('btn-download-todo-json'),
  searchInput: document.getElementById('search-input'),
  viewModeButtons: [...document.querySelectorAll('[data-view-mode]')],
  btnToggleFilters: document.getElementById('btn-toggle-filters'),
  filterDrawer: document.getElementById('filter-drawer'),
  filterPlatform: document.getElementById('filter-platform'),
  filterCategory: document.getElementById('filter-category'),
  filterAccess: document.getElementById('filter-access'),
  sortBy: document.getElementById('sort-by'),
  toggleHideHumor: document.getElementById('toggle-hide-humor'),
  toggleBatchMode: document.getElementById('toggle-batch-mode'),
  btnClearFilters: document.getElementById('btn-clear-filters'),
  resultsCount: document.getElementById('results-count-text'),
  headerJeanropkeLink: document.getElementById('header-jeanropke-link'),
  missionsContainer: document.getElementById('missions-container'),

  batchBar: document.getElementById('batch-bar'),
  batchCount: document.getElementById('batch-count-text'),
  batchSelectVisible: document.getElementById('batch-select-visible'),
  batchMarkDone: document.getElementById('batch-mark-done'),
  batchMarkFav: document.getElementById('batch-mark-fav'),
  batchMarkSkip: document.getElementById('batch-mark-skip'),
  batchMarkPending: document.getElementById('batch-mark-pending'),
  batchClear: document.getElementById('batch-clear'),

  detail: {
    dialog: document.getElementById('detail-dialog'),
    badges: document.getElementById('detail-badges'),
    title: document.getElementById('detail-title'),
    body: document.getElementById('detail-body'),
    footer: document.getElementById('detail-footer'),
    wakeLockBtn: document.getElementById('detail-wakelock-btn'),
  },

  csv: {
    dialog: document.getElementById('csv-dialog'),
    downloadCurrentBtn: document.getElementById('csv-download-current'),
    dropzone: document.getElementById('csv-dropzone'),
    fileInput: document.getElementById('csv-file-input'),
    diffPreview: document.getElementById('csv-diff-preview'),
    diffAdded: document.getElementById('diff-added'),
    diffUpdated: document.getElementById('diff-updated'),
    diffRemoved: document.getElementById('diff-removed'),
    diffUnchanged: document.getElementById('diff-unchanged'),
    diffDetail: document.getElementById('csv-diff-detail'),
    removedBox: document.getElementById('csv-removed-warning'),
    removedList: document.getElementById('csv-removed-list'),
    confirmRemovedCheckbox: document.getElementById('csv-confirm-removed'),
    errorBox: document.getElementById('csv-upload-error'),
    confirmBtn: document.getElementById('csv-upload-confirm'),
  },

  settingsDialog: document.getElementById('settings-dialog'),
  settingsForm: document.getElementById('settings-form'),
  setJeanropkeUrl: document.getElementById('set-jeanropke-url'),
  setHideHumor: document.getElementById('set-hide-humor'),
  btnExportJson: document.getElementById('btn-export-json'),
  importJsonInput: document.getElementById('import-json-input'),
  btnClearSubsteps: document.getElementById('btn-clear-substeps'),
  btnCleanOrphans: document.getElementById('btn-clean-orphans'),
  btnForceSync: document.getElementById('btn-force-sync'),

  confirmDialog: document.getElementById('confirm-dialog'),
  confirmTitle: document.getElementById('confirm-title'),
  confirmMessage: document.getElementById('confirm-message'),
  confirmAcceptBtn: document.getElementById('confirm-accept-btn'),

  toastRegion: document.getElementById('toast-region'),
};

function notify(message, tone = 'info') {
  const toast = document.createElement('div');
  toast.className = 'toast-item';
  toast.setAttribute('data-tone', tone);
  toast.textContent = message;
  refs.toastRegion.replaceChildren(toast);
  setTimeout(() => {
    if (toast.isConnected) toast.remove();
  }, 3400);
}

const confirmAction = createConfirmHelper(
  refs.confirmDialog,
  refs.confirmTitle,
  refs.confirmMessage,
  refs.confirmAcceptBtn,
);

const detailController = createDetailController(store, refs.detail, {
  onStateChanged: ({ onlySyncPill = false } = {}) => {
    if (onlySyncPill) {
      updateSyncPill(store, refs);
      return;
    }
    paint();
  },
  notify,
});

const csvController = createCsvUploadController(store, refs.csv, {
  onCatalogUpdated: () => paint(),
  notify,
});

function showView(viewName) {
  const isLogin = viewName === 'login';
  refs.loginView.hidden = !isLogin;
  refs.appShell.hidden = isLogin;
  window.scrollTo(0, 0);
}

function paint() {
  if (store.mode === 'login') {
    showView('login');
    return;
  }
  showView('app');
  refs.catalogSection.hidden = store.activeSection !== 'catalog';
  refs.todoSection.hidden = store.activeSection !== 'todo';

  renderApp(store, refs, {
    onSelectMacro(macroId) {
      store.filters.macro = macroId;
      paint();
    },
    onSelectStatusTab(tabId) {
      store.activeSection = 'catalog';
      store.filters.statusTab = tabId;
      paint();
    },
    onToggleFavorite(idKey) {
      const curr = store.getItemState(idKey);
      store.mutateItem(idKey, { favorite: !curr.favorite });
      paint();
    },
    onToggleDone(idKey) {
      const curr = store.getItemState(idKey);
      store.mutateItem(idKey, { done: !curr.done });
      paint();
    },
    onToggleBatchSelect(idKey, checked) {
      if (checked) {
        store.selectedIds.add(idKey);
      } else {
        store.selectedIds.delete(idKey);
      }
      paint();
    },
    onOpenDetail(idKey, { forceInspector = false, forceModal = false } = {}) {
      const isHeroMode =
        (store.filters.viewMode === 'console' || store.filters.viewMode === 'grouped') &&
        window.matchMedia('(min-width: 900px)').matches;

      const isVisibleInCurrentList = computeFilteredItems(store).some(
        (entry) => entry.item.idKey === idKey,
      );

      if (!forceModal && isHeroMode && isVisibleInCurrentList) {
        if (store.activeDetailId === idKey && !forceInspector) {
          detailController.open(idKey);
          return;
        }
        store.activeDetailId = idKey;
        paint();
        if (forceInspector) {
          refs.heroStage?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
        return;
      }
      store.activeDetailId = idKey;
      detailController.open(idKey);
    },
    onInspectorStateChanged({ onlySyncPill = false } = {}) {
      if (onlySyncPill) {
        updateSyncPill(store, refs);
        return;
      }
      paint();
    },
    notify,
    onClearFilters() {
      store.filters.macro = 'all';
      store.filters.search = '';
      store.filters.platform = 'all';
      store.filters.category = 'all';
      store.filters.access = 'all';
      refs.searchInput.value = '';
      paint();
    },
  });

  renderTodoSection(store, refs, {
    onStateChanged: () => paint(),
    confirmAction,
    notify,
  });
}

store.subscribe((_s, reason) => {
  if (reason === 'sync-state' || reason === 'merged-remote') {
    paint();
    if (reason === 'merged-remote') {
      notify('Conflicto resuelto automáticamente combinando cambios remotos.', 'success');
    }
  } else if (reason === 'sync-error') {
    paint();
    notify(store.lastSyncError || 'Error al sincronizar con GitHub.', 'error');
  }
});

// --- Eventos de Login ---
refs.cfgOwner.value = store.config.owner;
refs.cfgRepo.value = store.config.repo;
refs.cfgBranch.value = store.config.branch;
refs.cfgCsvPath.value = store.config.csvPath;
refs.cfgToken.value = store.config.token;

refs.togglePatBtn.addEventListener('click', () => {
  const isHidden = refs.cfgToken.type === 'password';
  refs.cfgToken.type = isHidden ? 'text' : 'password';
  refs.togglePatBtn.setAttribute('aria-pressed', String(isHidden));
  refs.togglePatBtn.setAttribute('aria-label', isHidden ? 'Ocultar token' : 'Mostrar token');
  refs.togglePatBtn.textContent = isHidden ? 'Ocultar' : 'Ver';
});

refs.loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  refs.loginError.hidden = true;

  const owner = refs.cfgOwner.value.trim();
  const repo = refs.cfgRepo.value.trim();
  const branch = refs.cfgBranch.value.trim() || 'main';
  const csvPath = refs.cfgCsvPath.value.trim() || 'activities.csv';
  const token = refs.cfgToken.value.trim();

  if (!owner || !repo || !token) {
    refs.loginError.textContent = 'Completa usuario, repositorio y Fine-grained PAT.';
    refs.loginError.hidden = false;
    return;
  }

  refs.loginSubmitBtn.disabled = true;
  refs.loginSubmitBtn.textContent = 'Conectando con GitHub...';

  try {
    await store.connectGitHub({ owner, repo, branch, csvPath, token });
    paint();
    notify(`Conectado a ${owner}/${repo} (${store.items.length} actividades).`, 'success');
  } catch (err) {
    refs.loginError.textContent = err?.message || 'No se pudo conectar con GitHub.';
    refs.loginError.hidden = false;
  } finally {
    refs.loginSubmitBtn.disabled = false;
    refs.loginSubmitBtn.textContent = 'Conectar y cargar catálogo';
  }
});

refs.demoModeBtn.addEventListener('click', () => {
  store.startDemoMode();
  paint();
  notify('Modo Demo activado con datos ficticios de ejemplo.', 'info');
});

// --- Eventos de Header ---
refs.btnRefresh.addEventListener('click', async () => {
  refs.btnRefresh.disabled = true;
  refs.btnRefresh.textContent = 'Sincronizando...';
  try {
    await store.refreshFromGitHub();
    paint();
    notify('Catálogo y progreso actualizados.', 'success');
  } catch (err) {
    notify(err?.message || 'Error al refrescar desde GitHub.', 'error');
  } finally {
    refs.btnRefresh.disabled = false;
    refs.btnRefresh.textContent = 'Refrescar';
  }
});

refs.btnRandom.addEventListener('click', () => {
  const candidates = computeFilteredItems(store).filter(
    ({ state }) => !state.done && !state.skipped,
  );
  const pool =
    candidates.length > 0
      ? candidates
      : store.items
          .map((item) => ({ item, state: store.getItemState(item.idKey) }))
          .filter(
            ({ item, state }) =>
              !state.done &&
              !state.skipped &&
              !(store.filters.hideHumor && item.primaryMacro === 'humor'),
          );

  if (pool.length === 0) {
    notify('No quedan actividades pendientes para elegir al azar.', 'info');
    return;
  }
  const chosen = pool[Math.floor(Math.random() * pool.length)];
  const isHeroMode =
    store.activeSection === 'catalog' &&
    (store.filters.viewMode === 'console' || store.filters.viewMode === 'grouped') &&
    window.matchMedia('(min-width: 900px)').matches;

  if (isHeroMode) {
    store.activeDetailId = chosen.item.idKey;
    paint();
    refs.heroStage?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const cardEl = refs.missionsContainer.querySelector(`[data-id="${chosen.item.idKey}"]`);
    cardEl?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    notify(`Misión en foco: #${chosen.item.id}`, 'info');
    return;
  }
  store.activeDetailId = chosen.item.idKey;
  detailController.open(chosen.item.idKey);
});

refs.btnOpenCsv.addEventListener('click', () => csvController.open());

refs.btnOpenSettings.addEventListener('click', () => {
  refs.setJeanropkeUrl.value = store.progress.settings.jeanropkeUrl;
  refs.setHideHumor.checked = Boolean(store.progress.settings.hideHumorByDefault);
  refs.settingsDialog.showModal();
});

refs.btnLogout.addEventListener('click', async () => {
  const ok = await confirmAction({
    title: 'Cerrar sesión',
    message:
      store.mode === 'github'
        ? 'Se borrará tu token de GitHub de este navegador. Tus datos en GitHub permanecen intactos.'
        : 'Salir del Modo Demo y volver a la pantalla de acceso.',
    confirmLabel: 'Salir',
  });
  if (!ok) return;
  store.clearAuth();
  refs.cfgToken.value = '';
  paint();
});

// --- Eventos de Filtros y Navegación ---
refs.searchInput.addEventListener('input', () => {
  store.filters.search = refs.searchInput.value;
  paint();
});

for (const btn of refs.viewModeButtons) {
  btn.addEventListener('click', () => {
    store.filters.viewMode = btn.dataset.viewMode;
    paint();
  });
}

refs.btnToggleFilters.addEventListener('click', () => {
  store.filtersDrawerOpen = !store.filtersDrawerOpen;
  paint();
});

refs.filterPlatform.addEventListener('change', () => {
  store.filters.platform = refs.filterPlatform.value;
  paint();
});

refs.filterCategory.addEventListener('change', () => {
  store.filters.category = refs.filterCategory.value;
  paint();
});

refs.filterAccess.addEventListener('change', () => {
  store.filters.access = refs.filterAccess.value;
  paint();
});

refs.sortBy.addEventListener('change', () => {
  store.filters.sortBy = refs.sortBy.value;
  paint();
});

refs.toggleHideHumor.addEventListener('change', () => {
  store.filters.hideHumor = refs.toggleHideHumor.checked;
  paint();
});

refs.toggleBatchMode.addEventListener('change', () => {
  store.filters.batchMode = refs.toggleBatchMode.checked;
  if (!store.filters.batchMode) {
    store.selectedIds.clear();
  }
  paint();
});

refs.btnClearFilters.addEventListener('click', () => {
  store.filters.macro = 'all';
  store.filters.search = '';
  store.filters.platform = 'all';
  store.filters.category = 'all';
  store.filters.access = 'all';
  refs.searchInput.value = '';
  paint();
});

// Navegación con flechas en el tablist accesible
refs.statusTablist.addEventListener('keydown', (e) => {
  const tabs = [...refs.statusTablist.querySelectorAll('[role="tab"]')];
  const idx = tabs.indexOf(document.activeElement);
  if (idx === -1) return;

  let nextIdx = -1;
  if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
  else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
  else if (e.key === 'Home') nextIdx = 0;
  else if (e.key === 'End') nextIdx = tabs.length - 1;

  if (nextIdx !== -1) {
    e.preventDefault();
    tabs[nextIdx].click();
    tabs[nextIdx].focus();
  }
});

// --- Eventos de Navegación PS5 OS (Misiones / Buzón de Ideas) ---
refs.btnNavCatalog?.addEventListener('click', () => {
  store.activeSection = 'catalog';
  paint();
});

refs.btnToggleTodo.addEventListener('click', () => {
  store.activeSection = store.activeSection === 'todo' ? 'catalog' : 'todo';
  paint();
});

refs.todoAddForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const title = refs.todoInputTitle.value.trim();
  if (!title) return;
  store.addTodoItem({
    title,
    tag: refs.todoInputTag.value,
    link: refs.todoInputLink.value.trim(),
    note: refs.todoInputNote.value.trim(),
  });
  refs.todoAddForm.reset();
  refs.todoInputTag.value = 'Por verificar';
  store.todoFilter = 'pending';
  paint();
  notify('Idea guardada en todo.json.', 'success');
});

refs.todoSearchInput.addEventListener('input', () => {
  store.todoSearch = refs.todoSearchInput.value;
  paint();
});

for (const btn of refs.todoFilterButtons) {
  btn.addEventListener('click', () => {
    store.todoFilter = btn.dataset.todoFilter;
    paint();
  });
}

refs.btnCopyTodoAi.addEventListener('click', () => {
  const pending = store.getActiveTodos().filter((item) => item.status !== 'done');
  if (pending.length === 0) {
    notify('No hay ideas pendientes para copiar.', 'info');
    return;
  }
  const prompt = buildAiPromptPayload(pending, store.items);
  copyToClipboard(prompt, notify);
});

refs.btnDownloadTodoJson.addEventListener('click', () => {
  const cleanPayload = {
    version: 1,
    updatedAt: store.todo.updatedAt || new Date().toISOString(),
    items: store.getActiveTodos(),
  };
  const blob = new Blob([`${JSON.stringify(cleanPayload, null, 2)}\n`], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `todo-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  notify('Archivo todo.json descargado.', 'success');
});

// --- Acciones en lote ---
refs.batchSelectVisible.addEventListener('click', () => {
  const visible = computeFilteredItems(store);
  for (const { item } of visible) {
    store.selectedIds.add(item.idKey);
  }
  paint();
});

function applyBatchPatch(patch, label) {
  if (store.selectedIds.size === 0) return;
  const updates = [...store.selectedIds].map((idKey) => ({ idKey, patch }));
  store.mutateItems(updates);
  store.selectedIds.clear();
  paint();
  notify(`${updates.length} actividades actualizadas (${label}).`, 'success');
}

refs.batchMarkDone.addEventListener('click', () => applyBatchPatch({ done: true }, 'hechas'));
refs.batchMarkFav.addEventListener('click', () => applyBatchPatch({ favorite: true }, 'favoritas'));
refs.batchMarkSkip.addEventListener('click', () => applyBatchPatch({ skipped: true }, 'descartadas'));
refs.batchMarkPending.addEventListener('click', () =>
  applyBatchPatch({ done: false, skipped: false }, 'pendientes'),
);
refs.batchClear.addEventListener('click', () => {
  store.selectedIds.clear();
  store.filters.batchMode = false;
  paint();
});

// --- Ajustes y Backup JSON ---
refs.settingsForm.addEventListener('submit', (e) => {
  e.preventDefault();
  store.updateSettings({
    jeanropkeUrl: refs.setJeanropkeUrl.value.trim(),
    hideHumorByDefault: refs.setHideHumor.checked,
  });
  refs.settingsDialog.close();
  paint();
  notify('Preferencias guardadas.', 'success');
});

refs.btnExportJson.addEventListener('click', () => {
  const blob = new Blob([`${JSON.stringify(store.progress, null, 2)}\n`], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `gta-tracker-progress-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
  notify('Backup JSON descargado.', 'success');
});

refs.importJsonInput.addEventListener('change', async () => {
  const file = refs.importJsonInput.files?.[0];
  refs.importJsonInput.value = '';
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const replaceAll = await confirmAction({
      title: 'Importar respaldo JSON',
      message:
        '¿Quieres reemplazar tu progreso actual o combinar (merge) con el más reciente? Pulsa Confirmar para combinar de forma segura.',
      confirmLabel: 'Combinar (Merge)',
    });
    if (!replaceAll) return;
    store.importProgressBackup(parsed, 'merge');
    paint();
    notify('Respaldo JSON importado y combinado.', 'success');
  } catch (err) {
    notify(err?.message || 'Archivo JSON inválido.', 'error');
  }
});

refs.btnClearSubsteps.addEventListener('click', async () => {
  const ok = await confirmAction({
    title: 'Reiniciar sub-checks de pasos',
    message: 'Se desmarcarán todos los pasos internos de todas las misiones y se sincronizará con tu progreso.',
    confirmLabel: 'Reiniciar pasos',
  });
  if (!ok) return;
  store.clearAllSubsteps();
  paint();
  notify('Sub-checks de pasos reiniciados.', 'info');
});

refs.btnCleanOrphans.addEventListener('click', async () => {
  const orphans = store.getOrphanProgressIds();
  if (orphans.length === 0) {
    notify('No hay registros huérfanos en progress.json.', 'info');
    return;
  }
  const preview = orphans.slice(0, 15).map((id) => `#${id}`).join(', ');
  const suffix = orphans.length > 15 ? ` (+${orphans.length - 15} más)` : '';
  const ok = await confirmAction({
    title: 'Limpiar huérfanos de progress.json',
    message: `Se encontraron ${orphans.length} registro(s) en progress.json cuyos IDs ya no están en el CSV actual (${preview}${suffix}). ¿Quieres eliminarlos de progress.json? Tu CSV no se modifica.`,
    confirmLabel: 'Limpiar de progress.json',
  });
  if (!ok) return;
  store.cleanOrphanProgressIds();
  paint();
  notify(`${orphans.length} registro(s) huérfanos eliminados de progress.json.`, 'success');
});

refs.btnForceSync.addEventListener('click', async () => {
  if (store.mode !== 'github') {
    notify('Modo Demo activo: no hay repositorio remoto.', 'info');
    return;
  }
  await store.flushProgress();
  paint();
});

// --- Flush automático al ocultar pestaña o salir ---
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && store.syncState === 'dirty') {
    store.flushProgress();
  }
});

window.addEventListener('beforeunload', () => {
  if (store.syncState === 'dirty') {
    store.flushProgress();
  }
});

// --- Reloj PS5 Leonida OS ---
function updateHudClock() {
  if (!refs.hudClock) return;
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  refs.hudClock.textContent = `${hh}:${mm}`;
  refs.hudClock.setAttribute('datetime', now.toISOString());
}
updateHudClock();
setInterval(updateHudClock, 15000);

// --- Bootstrap ---
enableDialogLightDismissFallback();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // Registro SW opcional en contextos no HTTPS/localhost
  });
}

(async function bootstrap() {
  if (store.config.owner && store.config.repo && store.config.token) {
    try {
      refs.loginSubmitBtn.disabled = true;
      refs.loginSubmitBtn.textContent = 'Restaurando sesión...';
      await store.connectGitHub(store.config);
      paint();
      return;
    } catch (err) {
      refs.loginError.textContent = err?.message || 'No se pudo restaurar la sesión guardada.';
      refs.loginError.hidden = false;
    } finally {
      refs.loginSubmitBtn.disabled = false;
      refs.loginSubmitBtn.textContent = 'Conectar y cargar catálogo';
    }
  }
  paint();
})();
