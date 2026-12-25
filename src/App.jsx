import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { useTrackerStore } from './hooks/useTrackerStore.js';
import {
  computeFilteredItems,
  computeMacroCounts,
  computeStatusCounts,
} from './utils/catalog.js';
import { AmbientBackdrop } from './components/AmbientBackdrop.jsx';
import { TopConsoleBar } from './components/TopConsoleBar.jsx';
import { ConsoleShowcase } from './components/ConsoleShowcase.jsx';
import { LibraryView } from './components/LibraryView.jsx';
import { TodoView } from './components/TodoView.jsx';
import { GtaRadioWheel } from './components/GtaRadioWheel.jsx';
import { ControlCenterSheet } from './components/ControlCenterSheet.jsx';
import { BriefingModal } from './components/BriefingModal.jsx';
import { CsvModal } from './components/CsvModal.jsx';
import { SettingsModal } from './components/SettingsModal.jsx';
import { ConfirmModal } from './components/ConfirmModal.jsx';
import { LoginGate } from './components/LoginGate.jsx';
import { BootSplash } from './components/BootSplash.jsx';
import { MobileDock } from './components/MobileDock.jsx';
import { ToastRegion } from './components/ToastRegion.jsx';

const MapView = lazy(() => import('./components/MapView.jsx'));

export function App() {
  const [toasts, setToasts] = useState([]);
  const notify = useCallback((message, tone = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts([{ id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const {
    store,
    refreshUi,
    setFilter,
    clearFilters,
    setActiveDetail,
    toggleSelectedId,
    selectAllVisible,
    clearSelectedIds,
  } = useTrackerStore(notify);

  const [section, setSection] = useState('console'); // 'console' | 'explore' | 'map' | 'todo'
  const [mapFocusTarget, setMapFocusTarget] = useState(null);
  const [wheelOpen, setWheelOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [briefingId, setBriefingId] = useState(null);
  const [csvOpen, setCsvOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bootError, setBootError] = useState('');
  const [connecting, setConnecting] = useState(false);
  const [booting, setBooting] = useState(() =>
    Boolean(store.config.owner && store.config.repo && store.config.token),
  );

  // Confirm modal resolver promise
  const confirmResolverRef = useRef(null);
  const [pendingConfirm, setPendingConfirm] = useState(null);
  const confirmAction = useCallback((options) => {
    return new Promise((resolve) => {
      confirmResolverRef.current = resolve;
      setPendingConfirm(options);
    });
  }, []);
  const handleConfirmResolve = useCallback((accepted) => {
    confirmResolverRef.current?.(accepted);
    confirmResolverRef.current = null;
    setPendingConfirm(null);
  }, []);

  // Restauración automática de sesión GitHub al iniciar
  useEffect(() => {
    let active = true;
    if (!(store.config.owner && store.config.repo && store.config.token)) {
      setBooting(false);
      return undefined;
    }
    (async () => {
      try {
        await store.connectGitHub(store.config);
      } catch (err) {
        if (active) {
          setBootError(err?.message || 'No se pudo restaurar la sesión guardada.');
        }
      } finally {
        if (active) {
          setBooting(false);
          refreshUi();
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [store, refreshUi]);

  const filteredEntries = computeFilteredItems(store);
  const statusCounts = computeStatusCounts(store);
  const macroCounts = computeMacroCounts(store);
  const pendingTodoCount = store.getActiveTodos().filter((t) => t.status !== 'done').length;

  const platforms = useMemo(
    () => [...new Set(store.items.map((i) => i.plataforma).filter(Boolean))].sort(),
    [store.items],
  );
  const categories = useMemo(
    () => [...new Set(store.items.map((i) => i.categoria).filter(Boolean))].sort(),
    [store.items],
  );

  const activeItemEntry = useMemo(() => {
    if (filteredEntries.length === 0) return null;
    return (
      filteredEntries.find((e) => e.item.idKey === store.activeDetailId) || filteredEntries[0]
    );
  }, [filteredEntries, store.activeDetailId]);

  const briefingItem = briefingId ? store.itemsById.get(briefingId) || null : null;

  // Controles de consola con teclado (← → para carrusel, R para rueda GTA, / o Cmd+K para buscar)
  useEffect(() => {
    if (store.mode === 'login') return undefined;
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName;
      const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }

      if (inField || briefingId || csvOpen || settingsOpen || pendingConfirm) return;

      if (e.key === '/' && section !== 'todo') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key.toLowerCase() === 'r' && section !== 'todo') {
        e.preventDefault();
        setWheelOpen((prev) => !prev);
      } else if (section === 'console' && !wheelOpen && !searchOpen && filteredEntries.length > 0) {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          const idx = filteredEntries.findIndex((x) => x.item.idKey === activeItemEntry?.item?.idKey);
          const next = filteredEntries[(idx + 1 + filteredEntries.length) % filteredEntries.length];
          setActiveDetail(next.item.idKey);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          const idx = filteredEntries.findIndex((x) => x.item.idKey === activeItemEntry?.item?.idKey);
          const prev = filteredEntries[(idx - 1 + filteredEntries.length) % filteredEntries.length];
          setActiveDetail(prev.item.idKey);
        } else if (e.key === 'Enter' && document.activeElement === document.body && activeItemEntry) {
          e.preventDefault();
          setBriefingId(activeItemEntry.item.idKey);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    store.mode,
    section,
    wheelOpen,
    searchOpen,
    briefingId,
    csvOpen,
    settingsOpen,
    pendingConfirm,
    filteredEntries,
    activeItemEntry,
    setActiveDetail,
  ]);

  const handleToggleDone = useCallback(
    (idKey) => {
      const curr = store.getItemState(idKey);
      store.mutateItem(idKey, { done: !curr.done });
      refreshUi();
      if (!curr.done) notify('✓ Misión completada.', 'success');
    },
    [store, refreshUi, notify],
  );

  const handleToggleFavorite = useCallback(
    (idKey) => {
      const curr = store.getItemState(idKey);
      store.mutateItem(idKey, { favorite: !curr.favorite });
      refreshUi();
    },
    [store, refreshUi],
  );

  const handleToggleSkip = useCallback(
    (idKey) => {
      const curr = store.getItemState(idKey);
      store.mutateItem(idKey, { skipped: !curr.skipped });
      refreshUi();
    },
    [store, refreshUi],
  );

  const handleOpenOnMap = useCallback((idKey, pickMode = false) => {
    setBriefingId(null);
    setMapFocusTarget({ idKey, pickMode, nonce: Date.now() });
    setSection('map');
  }, []);

  const handlePickRandom = () => {
    const candidates = filteredEntries.filter(({ state }) => !state.done && !state.skipped);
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
    setActiveDetail(chosen.item.idKey);
    if (section === 'console') {
      notify(`Sintonizada al azar: #${chosen.item.id}`, 'info');
    } else {
      setBriefingId(chosen.item.idKey);
    }
  };

  const handleRefresh = async () => {
    try {
      await store.refreshFromGitHub();
      refreshUi();
      notify(
        store.mode === 'github' ? 'Catálogo refrescado desde GitHub.' : 'Modo Demo reiniciado.',
        'success',
      );
    } catch (err) {
      notify(err?.message || 'Error al refrescar.', 'error');
    }
  };

  const handleLogout = async () => {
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
    setSection('console');
    setBriefingId(null);
    refreshUi();
  };

  const handleBatchPatch = (patch, label) => {
    if (store.selectedIds.size === 0) return;
    const updates = [...store.selectedIds].map((idKey) => ({ idKey, patch }));
    store.mutateItems(updates);
    store.selectedIds.clear();
    refreshUi();
    notify(`${updates.length} actividades actualizadas (${label}).`, 'success');
  };

  if (store.mode === 'login') {
    return (
      <MotionConfig reducedMotion="user">
        <AmbientBackdrop activeItem={null} activeMacro="all" />
        <main id="main-content" className="console-shell-root">
          {booting || connecting ? (
            <div className="login-shell">
              <BootSplash />
            </div>
          ) : (
            <LoginGate
              initialConfig={store.config}
              externalError={bootError}
              onConnectGitHub={async (cfg) => {
                setBootError('');
                setConnecting(true);
                try {
                  await store.connectGitHub(cfg);
                  refreshUi();
                  notify(`Conectado a ${cfg.owner}/${cfg.repo}`, 'success');
                } finally {
                  setConnecting(false);
                }
              }}
              onEnterDemo={() => {
                store.startDemoMode();
                refreshUi();
                notify('Modo Demo activado con datos ficticios.', 'info');
              }}
            />
          )}
        </main>
        <footer className="console-footer">Hecha por Nicolas Torres</footer>
        <ToastRegion toasts={toasts} />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="console-app">
        <AmbientBackdrop
          activeItem={section === 'console' ? activeItemEntry?.item : null}
          activeMacro={store.filters.macro}
          showHeroThumb={section === 'console'}
        />

        <TopConsoleBar
          store={store}
          section={section}
          onSelectSection={setSection}
          onOpenWheel={() => setWheelOpen(true)}
          onOpenSearch={() => setSearchOpen(true)}
          onPickRandom={handlePickRandom}
          onRefresh={handleRefresh}
          onOpenCsv={() => setCsvOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onLogout={handleLogout}
          pendingTodoCount={pendingTodoCount}
        />

        <main id="main-content" className="console-main" tabIndex={-1}>
          {section === 'console' && (
            <ConsoleShowcase
              store={store}
              entries={filteredEntries}
              statusCounts={statusCounts}
              activeItemEntry={activeItemEntry}
              onSelectItem={setActiveDetail}
              onOpenBriefing={setBriefingId}
              onOpenMap={handleOpenOnMap}
              onToggleDone={handleToggleDone}
              onToggleFavorite={handleToggleFavorite}
              onToggleSkip={handleToggleSkip}
              onSelectStatusTab={(tabId) => setFilter({ statusTab: tabId })}
              onOpenWheel={() => setWheelOpen(true)}
              onClearFilters={() => {
                clearFilters();
                setFilter({ statusTab: 'all' });
              }}
              notify={notify}
            />
          )}

          {section === 'explore' && (
            <LibraryView
              store={store}
              entries={filteredEntries}
              statusCounts={statusCounts}
              macroCounts={macroCounts}
              onSelectStatusTab={(tabId) => setFilter({ statusTab: tabId })}
              onSelectMacro={(macroId) => setFilter({ macro: macroId })}
              onSetSearch={(search) => setFilter({ search })}
              onOpenFilters={() => setSearchOpen(true)}
              onOpenWheel={() => setWheelOpen(true)}
              onToggleBatchMode={() => {
                const next = !store.filters.batchMode;
                if (!next) store.selectedIds.clear();
                setFilter({ batchMode: next });
              }}
              onToggleBatchSelect={toggleSelectedId}
              onSelectVisibleBatch={selectAllVisible}
              onApplyBatchPatch={handleBatchPatch}
              onClearBatch={clearSelectedIds}
              onToggleDone={handleToggleDone}
              onToggleFavorite={handleToggleFavorite}
              onOpenBriefing={setBriefingId}
              onClearFilters={clearFilters}
            />
          )}

          {section === 'map' && (
            <Suspense
              fallback={
                <div className="gps-loading-shell">
                  <span className="mono">Cargando mapa táctico GPS Leonida...</span>
                </div>
              }
            >
              <MapView
                store={store}
                entries={filteredEntries}
                statusCounts={statusCounts}
                focusTarget={mapFocusTarget}
                onClearFocusTarget={() => setMapFocusTarget(null)}
                onSelectStatusTab={(tabId) => setFilter({ statusTab: tabId })}
                onOpenWheel={() => setWheelOpen(true)}
                onOpenBriefing={setBriefingId}
                onToggleDone={handleToggleDone}
                onToggleFavorite={handleToggleFavorite}
                onRefreshUi={refreshUi}
                notify={notify}
              />
            </Suspense>
          )}

          {section === 'todo' && (
            <TodoView
              store={store}
              onConfirm={confirmAction}
              notify={notify}
              onRefreshUi={refreshUi}
            />
          )}
        </main>

        <MobileDock
          section={section}
          todoCount={pendingTodoCount}
          wheelOpen={wheelOpen}
          onSelectSection={setSection}
          onOpenWheel={() => setWheelOpen(true)}
        />

        <GtaRadioWheel
          open={wheelOpen}
          activeMacro={store.filters.macro}
          macroCounts={macroCounts}
          onSelectMacro={(macroId) => {
            setFilter({ macro: macroId });
            if (section === 'todo') setSection('console');
          }}
          onClose={() => setWheelOpen(false)}
        />

        <ControlCenterSheet
          open={searchOpen}
          store={store}
          resultCount={filteredEntries.length}
          platforms={platforms}
          categories={categories}
          onPatchFilter={setFilter}
          onClearFilters={clearFilters}
          onOpenWheel={() => setWheelOpen(true)}
          onClose={() => setSearchOpen(false)}
        />

        <BriefingModal
          item={briefingItem}
          store={store}
          onClose={() => setBriefingId(null)}
          onOpenItem={(idKey) => setBriefingId(idKey)}
          onOpenMap={handleOpenOnMap}
          onToggleDone={handleToggleDone}
          onToggleFavorite={handleToggleFavorite}
          onToggleSkip={handleToggleSkip}
          onRefreshUi={refreshUi}
          notify={notify}
        />

        <CsvModal
          open={csvOpen}
          store={store}
          onClose={() => setCsvOpen(false)}
          onCatalogUpdated={refreshUi}
          notify={notify}
        />

        <SettingsModal
          open={settingsOpen}
          store={store}
          onClose={() => setSettingsOpen(false)}
          onConfirm={confirmAction}
          onRefreshUi={refreshUi}
          notify={notify}
        />

        <ConfirmModal pendingConfirm={pendingConfirm} onResolve={handleConfirmResolve} />
        <footer className="console-footer">Hecha por Nicolas Torres</footer>
        <ToastRegion toasts={toasts} />
      </div>
    </MotionConfig>
  );
}
