import { useCallback, useEffect, useState } from 'react';
import { TrackerStore } from '../state.js';

export const trackerStore = new TrackerStore();

/**
 * Conecta componentes React de forma reactiva al TrackerStore singleton,
 * conservando sincronización en segundo plano y flush al salir.
 */
export function useTrackerStore(onToast) {
  const [, setVersion] = useState(0);
  const triggerRender = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    const unsub = trackerStore.subscribe((_s, reason) => {
      triggerRender();
      if (reason === 'merged-remote') {
        onToast?.('Conflicto resuelto combinando cambios remotos.', 'success');
      } else if (reason === 'sync-error') {
        onToast?.(trackerStore.lastSyncError || 'Error al sincronizar con GitHub.', 'error');
      }
    });

    const onVisibility = () => {
      if (document.visibilityState === 'hidden' && trackerStore.syncState === 'dirty') {
        trackerStore.flushProgress();
      }
    };
    const onUnload = () => {
      if (trackerStore.syncState === 'dirty') {
        trackerStore.flushProgress();
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', onUnload);

    return () => {
      unsub();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [triggerRender, onToast]);

  const setFilter = useCallback(
    (patch) => {
      Object.assign(trackerStore.filters, patch);
      triggerRender();
    },
    [triggerRender],
  );

  const clearFilters = useCallback(() => {
    trackerStore.filters.macro = 'all';
    trackerStore.filters.search = '';
    trackerStore.filters.platform = 'all';
    trackerStore.filters.category = 'all';
    trackerStore.filters.access = 'all';
    triggerRender();
  }, [triggerRender]);

  const setActiveDetail = useCallback(
    (idKey) => {
      trackerStore.activeDetailId = idKey;
      triggerRender();
    },
    [triggerRender],
  );

  const toggleSelectedId = useCallback(
    (idKey) => {
      if (trackerStore.selectedIds.has(idKey)) {
        trackerStore.selectedIds.delete(idKey);
      } else {
        trackerStore.selectedIds.add(idKey);
      }
      triggerRender();
    },
    [triggerRender],
  );

  const selectAllVisible = useCallback(
    (entries) => {
      for (const { item } of entries) {
        trackerStore.selectedIds.add(item.idKey);
      }
      triggerRender();
    },
    [triggerRender],
  );

  const clearSelectedIds = useCallback(() => {
    trackerStore.selectedIds.clear();
    trackerStore.filters.batchMode = false;
    triggerRender();
  }, [triggerRender]);

  return {
    store: trackerStore,
    refreshUi: triggerRender,
    setFilter,
    clearFilters,
    setActiveDetail,
    toggleSelectedId,
    selectAllVisible,
    clearSelectedIds,
  };
}
