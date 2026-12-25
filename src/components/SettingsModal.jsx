import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { buildCatalogCsvWithCoords } from '../utils/catalog.js';

/**
 * Modal de Ajustes, respaldo JSON, limpieza de huérfanos en progress.json y sync manual.
 */
export function SettingsModal({ open, store, onClose, onConfirm, onRefreshUi, notify }) {
  const dialogRef = useRef(null);
  const [jeanUrl, setJeanUrl] = useState(store.progress.settings.jeanropkeUrl || '');
  const [hideHumor, setHideHumor] = useState(Boolean(store.progress.settings.hideHumorByDefault));

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setJeanUrl(store.progress.settings.jeanropkeUrl || '');
      setHideHumor(Boolean(store.progress.settings.hideHumorByDefault));
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open, store]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    const handleClose = () => onClose();
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  const handleSaveSettings = (e) => {
    e.preventDefault();
    store.updateSettings({
      jeanropkeUrl: jeanUrl.trim(),
      hideHumorByDefault: hideHumor,
    });
    dialogRef.current?.close();
    onRefreshUi();
    notify('Preferencias guardadas.', 'success');
  };

  const handleExportJson = () => {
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
  };

  const handleExportCsvWithCoords = () => {
    const csvText = buildCatalogCsvWithCoords(store);
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `activities-coords-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('CSV exportado con coord_gx y coord_gy.', 'success');
  };

  const handleImportJson = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const ok = await onConfirm({
        title: 'Importar respaldo JSON',
        message:
          'Se combinará de forma segura (merge por fecha más reciente) con tu progreso actual. ¿Continuar?',
        confirmLabel: 'Combinar (Merge)',
      });
      if (!ok) return;
      store.importProgressBackup(parsed, 'merge');
      onRefreshUi();
      notify('Respaldo JSON importado y combinado.', 'success');
    } catch (err) {
      notify(err?.message || 'Archivo JSON inválido.', 'error');
    }
  };

  const handleClearSubsteps = async () => {
    const ok = await onConfirm({
      title: 'Reiniciar sub-checks de pasos',
      message: 'Se desmarcarán todos los pasos internos de todas las misiones y se sincronizará.',
      confirmLabel: 'Reiniciar pasos',
    });
    if (!ok) return;
    store.clearAllSubsteps();
    onRefreshUi();
    notify('Sub-checks de pasos reiniciados.', 'info');
  };

  const handleCleanOrphans = async () => {
    const orphans = store.getOrphanProgressIds();
    if (orphans.length === 0) {
      notify('No hay registros huérfanos en progress.json.', 'info');
      return;
    }
    const preview = orphans.slice(0, 15).map((id) => `#${id}`).join(', ');
    const suffix = orphans.length > 15 ? ` (+${orphans.length - 15} más)` : '';
    const ok = await onConfirm({
      title: 'Limpiar huérfanos de progress.json',
      message: `Se encontraron ${orphans.length} registro(s) cuyos IDs ya no están en el CSV actual (${preview}${suffix}). ¿Eliminarlos de progress.json? Tu CSV no se modifica.`,
      confirmLabel: 'Limpiar de progress.json',
    });
    if (!ok) return;
    store.cleanOrphanProgressIds();
    onRefreshUi();
    notify(`${orphans.length} registro(s) huérfanos eliminados.`, 'success');
  };

  const handleForceSync = async () => {
    if (store.mode !== 'github') {
      notify('Modo Demo activo: no hay repositorio remoto.', 'info');
      return;
    }
    await store.flushProgress();
    onRefreshUi();
  };

  return (
    <dialog
      ref={dialogRef}
      className="tactical-dialog dialog-compact"
      closedby="any"
      aria-labelledby="settings-title"
    >
      <div className="dialog-header">
        <div>
          <h1 id="settings-title" className="dialog-title">Ajustes y Respaldo</h1>
          <p className="field-hint">Configuración guardada en progress.json y herramientas de mantenimiento.</p>
        </div>
        <button
          type="button"
          className="sys-icon-btn"
          onClick={() => dialogRef.current?.close()}
          aria-label="Cerrar ajustes"
        >
          <X size={18} />
        </button>
      </div>

      <form className="dialog-body" onSubmit={handleSaveSettings}>
        <div className="field">
          <label htmlFor="set-jeanropke-url" className="field-label">URL base mapa JeanRopke</label>
          <input
            id="set-jeanropke-url"
            className="input"
            type="url"
            value={jeanUrl}
            onChange={(e) => setJeanUrl(e.target.value)}
            required
          />
        </div>

        <label className="switch-chip">
          <input
            type="checkbox"
            checked={hideHumor}
            onChange={(e) => setHideHumor(e.target.checked)}
          />
          <span>Ocultar categoría "Humor" por defecto</span>
        </label>

        <hr className="dialog-divider" />

        <div className="detail-section">
          <h2 className="detail-heading">Respaldo y mantenimiento</h2>
          <div className="settings-actions-grid">
            <button type="button" className="btn btn-sm" onClick={handleExportJson}>
              Exportar progress.json
            </button>
            <button type="button" className="btn btn-sm" onClick={handleExportCsvWithCoords}>
              Exportar CSV con coords
            </button>
            <label className="btn btn-sm file-trigger-label">
              Importar respaldo JSON
              <input type="file" accept=".json,application/json" hidden onChange={handleImportJson} />
            </label>
            <button type="button" className="btn btn-sm btn-teal" onClick={handleForceSync}>
              Forzar guardado ahora
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={handleClearSubsteps}>
              Reiniciar sub-checks
            </button>
            <button type="button" className="btn btn-sm btn-ghost" onClick={handleCleanOrphans}>
              Limpiar huérfanos de progress.json
            </button>
          </div>
          <p className="field-hint">
            Si quitaste misiones de un CSV y quieres borrar sus datos residuales de progress.json, usa Limpiar huérfanos (nunca modifica tu CSV).
          </p>
        </div>

        <div className="dialog-footer">
          <button type="button" className="btn btn-ghost" onClick={() => dialogRef.current?.close()}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary">
            Guardar preferencias
          </button>
        </div>
      </form>
    </dialog>
  );
}
