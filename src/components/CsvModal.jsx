import React, { useEffect, useRef, useState } from 'react';
import { Download, Upload, X } from 'lucide-react';
import { diffCsvCatalogs, parseActivitiesCsv } from '../csv-parser.js';

/**
 * Modal de respaldo y actualización de activities.csv con cálculo de diff
 * y bloqueo de seguridad si el nuevo CSV elimina IDs previos.
 */
export function CsvModal({ open, store, onClose, onCatalogUpdated, notify }) {
  const dialogRef = useRef(null);
  const fileInputRef = useRef(null);

  const [dragOver, setDragOver] = useState(false);
  const [pendingRaw, setPendingRaw] = useState('');
  const [pendingItems, setPendingItems] = useState([]);
  const [diff, setDiff] = useState(null);
  const [fileName, setFileName] = useState('');
  const [confirmRemoved, setConfirmRemoved] = useState(false);
  const [markExportedDone, setMarkExportedDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [uploading, setUploading] = useState(false);

  const exportedTodos = store.getActiveTodos().filter((t) => t.status === 'exported');

  const resetState = () => {
    setDragOver(false);
    setPendingRaw('');
    setPendingItems([]);
    setDiff(null);
    setFileName('');
    setConfirmRemoved(false);
    setMarkExportedDone(false);
    setErrorMsg('');
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      resetState();
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    const handleClose = () => onClose();
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onClose]);

  const handleDownloadCurrent = () => {
    if (!store.rawCsvText) {
      notify('No hay ningún CSV cargado todavía para respaldar.', 'info');
      return;
    }
    const blob = new Blob([store.rawCsvText], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `activities-backup-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Copia de seguridad del CSV actual descargada.', 'success');
  };

  const processFile = async (file) => {
    if (!file) return;
    setErrorMsg('');
    try {
      const rawText = await file.text();
      const parsed = parseActivitiesCsv(rawText);
      const nextDiff = diffCsvCatalogs(store.items, parsed);
      setPendingRaw(rawText);
      setPendingItems(parsed);
      setDiff(nextDiff);
      setFileName(file.name);
      setConfirmRemoved(false);
    } catch (err) {
      setPendingRaw('');
      setPendingItems([]);
      setDiff(null);
      setConfirmRemoved(false);
      setErrorMsg(err?.message || 'No se pudo leer o validar el CSV.');
    }
  };

  const handleConfirmUpload = async () => {
    if (!pendingRaw || pendingItems.length === 0) return;
    setUploading(true);
    setErrorMsg('');
    try {
      await store.uploadNewCsv(pendingRaw, pendingItems);
      if (markExportedDone && exportedTodos.length > 0) {
        store.updateTodoItems(
          exportedTodos.map((t) => t.id),
          { status: 'done' },
        );
      }
      dialogRef.current?.close();
      onCatalogUpdated();
      notify(
        store.mode === 'github'
          ? 'Catálogo CSV actualizado en tu repositorio privado.'
          : 'Catálogo CSV cargado en Modo Demo.',
        'success',
      );
    } catch (err) {
      setErrorMsg(err?.message || 'Error al subir el CSV a GitHub.');
    } finally {
      setUploading(false);
    }
  };

  const canConfirm =
    Boolean(pendingRaw && pendingItems.length > 0) &&
    (!diff || diff.removed === 0 || confirmRemoved) &&
    !uploading;

  return (
    <dialog
      ref={dialogRef}
      className="tactical-dialog dialog-compact"
      closedby="any"
      aria-labelledby="csv-dialog-title"
    >
      <div className="dialog-header">
        <div>
          <h1 id="csv-dialog-title" className="dialog-title">Actualizar catálogo CSV</h1>
          <p className="field-hint">
            Tus checks, favoritas y notas personales en <code>progress.json</code> se conservan intactos por cada <code>id</code>.
          </p>
        </div>
        <button
          type="button"
          className="sys-icon-btn"
          onClick={() => dialogRef.current?.close()}
          aria-label="Cerrar diálogo CSV"
        >
          <X size={18} />
        </button>
      </div>

      <div className="dialog-body">
        <div className="backup-callout">
          <div>
            <strong>Paso 1 recomendado: respalda tu CSV actual</strong>
            <p className="field-hint">
              Descarga una copia antes de sobrescribirlo por si necesitas revertir cambios.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-teal"
            disabled={!store.rawCsvText}
            onClick={handleDownloadCurrent}
          >
            <Download size={14} aria-hidden="true" />
            Descargar CSV actual
          </button>
        </div>

        <label
          className={`dropzone ${dragOver ? 'is-dragover' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            processFile(e.dataTransfer?.files?.[0]);
          }}
        >
          <Upload size={20} aria-hidden="true" />
          <span>Arrastra aquí tu archivo <code>activities.csv</code> o haz clic para seleccionarlo</span>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            hidden
            onChange={(e) => processFile(e.target.files?.[0])}
          />
        </label>

        {diff && (
          <div className="diff-card">
            <div className="diff-grid">
              <div className="diff-stat">
                <span className="diff-stat-label">Nuevas</span>
                <span className="diff-stat-val" data-tone="added">+{diff.added}</span>
              </div>
              <div className="diff-stat">
                <span className="diff-stat-label">Editadas</span>
                <span className="diff-stat-val">{diff.updated}</span>
              </div>
              <div className="diff-stat">
                <span className="diff-stat-label">Quitadas</span>
                <span className="diff-stat-val" data-nonzero={String(diff.removed > 0)}>
                  {diff.removed > 0 ? `-${diff.removed}` : '0'}
                </span>
              </div>
              <div className="diff-stat">
                <span className="diff-stat-label">Sin cambios</span>
                <span className="diff-stat-val">{diff.unchanged}</span>
              </div>
            </div>

            <p className="field-hint">
              {diff.removed > 0
                ? `Archivo "${fileName}" (${diff.totalNext} filas). Faltan ${diff.removed} IDs respecto al catálogo actual.`
                : `Archivo "${fileName}" listo (${diff.totalNext} filas). Todos los IDs previos permanecen intactos.`}
            </p>

            {diff.removed > 0 && (
              <div className="removed-warning">
                <strong>Atención: este CSV quita {diff.removed} actividad(es) que existen hoy:</strong>
                <ul className="removed-id-list">
                  {diff.removedItems.map((entry) => (
                    <li key={entry.id}>#{entry.id} · {entry.title}</li>
                  ))}
                </ul>
                <label className="switch-chip">
                  <input
                    type="checkbox"
                    checked={confirmRemoved}
                    onChange={(e) => setConfirmRemoved(e.target.checked)}
                  />
                  <span>Confirmo que quiero aplicar el CSV aunque falten esos IDs</span>
                </label>
              </div>
            )}

            {exportedTodos.length > 0 && (
              <label className="switch-chip">
                <input
                  type="checkbox"
                  checked={markExportedDone}
                  onChange={(e) => setMarkExportedDone(e.target.checked)}
                />
                <span>
                  Marcar las {exportedTodos.length} idea(s) de "Ya exportadas" como Ya en CSV
                </span>
              </label>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="form-error" role="alert">
            {errorMsg}
          </div>
        )}
      </div>

      <div className="dialog-footer">
        <button type="button" className="btn btn-ghost" onClick={() => dialogRef.current?.close()}>
          Cancelar
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!canConfirm}
          onClick={handleConfirmUpload}
        >
          {uploading
            ? 'Subiendo...'
            : store.mode === 'github'
              ? 'Subir a GitHub y aplicar'
              : 'Cargar CSV en Modo Demo'}
        </button>
      </div>
    </dialog>
  );
}
