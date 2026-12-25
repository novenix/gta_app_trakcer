import React, { useEffect, useRef } from 'react';

/**
 * Diálogo nativo de confirmación accesible sin usar window.confirm().
 */
export function ConfirmModal({ pendingConfirm, onResolve }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (pendingConfirm) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [pendingConfirm]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;
    const handleClose = () => {
      const accepted = dialog.returnValue === 'confirm';
      dialog.returnValue = '';
      onResolve(accepted);
    };
    dialog.addEventListener('close', handleClose);
    return () => dialog.removeEventListener('close', handleClose);
  }, [onResolve]);

  return (
    <dialog
      ref={dialogRef}
      className="tactical-dialog dialog-mini"
      closedby="any"
      aria-labelledby="confirm-title"
    >
      <div className="dialog-header">
        <h1 id="confirm-title" className="dialog-title">
          {pendingConfirm?.title || 'Confirmar acción'}
        </h1>
      </div>
      <div className="dialog-body">
        <p className="detail-paragraph">{pendingConfirm?.message || ''}</p>
      </div>
      <div className="dialog-footer">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => dialogRef.current?.close('cancel')}
        >
          Cancelar
        </button>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => dialogRef.current?.close('confirm')}
        >
          {pendingConfirm?.confirmLabel || 'Confirmar'}
        </button>
      </div>
    </dialog>
  );
}
