import { buildMissionBriefing, copyToClipboard, makeEl } from './briefing-renderer.js';
import { diffCsvCatalogs, parseActivitiesCsv } from './csv-parser.js';

export { copyToClipboard };

/**
 * Fallback de light-dismiss para navegadores sin `dialog[closedby="any"]` (Safari).
 */
export function enableDialogLightDismissFallback() {
  if ('closedBy' in HTMLDialogElement.prototype) return;

  const isOutside = (event, dialog) => {
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };

  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e, dialog)) {
        dialog.close();
      }
      pressedOutside = false;
    });
  }
}

export function createConfirmHelper(confirmDialog, confirmTitleEl, confirmMessageEl, confirmAcceptBtn) {
  return ({ title = 'Confirmar acción', message, confirmLabel = 'Confirmar' }) => {
    const { promise, resolve } = Promise.withResolvers();
    confirmTitleEl.textContent = title;
    confirmMessageEl.textContent = message;
    confirmAcceptBtn.textContent = confirmLabel;

    const handleClose = () => {
      const value = confirmDialog.returnValue;
      confirmDialog.returnValue = '';
      confirmDialog.removeEventListener('close', handleClose);
      resolve(value === 'confirm');
    };

    confirmDialog.addEventListener('close', handleClose);
    confirmDialog.showModal();
    return promise;
  };
}

export function createDetailController(store, refs, { onStateChanged, notify }) {
  let wakeLockSentinel = null;

  async function releaseWakeLock() {
    if (!wakeLockSentinel) return;
    try {
      await wakeLockSentinel.release();
    } catch {
      // noop
    }
    wakeLockSentinel = null;
    refs.wakeLockBtn.setAttribute('aria-pressed', 'false');
    refs.wakeLockBtn.textContent = 'Mantener pantalla';
  }

  async function toggleWakeLock() {
    if (!('wakeLock' in navigator)) return;
    if (wakeLockSentinel) {
      await releaseWakeLock();
      return;
    }
    try {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
        refs.wakeLockBtn.setAttribute('aria-pressed', 'false');
        refs.wakeLockBtn.textContent = 'Mantener pantalla';
      });
      refs.wakeLockBtn.setAttribute('aria-pressed', 'true');
      refs.wakeLockBtn.textContent = 'Pantalla activa ✓';
      notify('Pantalla mantenida encendida para jugar.', 'success');
    } catch {
      notify('El navegador no permitió activar Wake Lock.', 'error');
    }
  }

  if ('wakeLock' in navigator) {
    refs.wakeLockBtn.hidden = false;
    refs.wakeLockBtn.addEventListener('click', toggleWakeLock);
  }

  refs.dialog.addEventListener('close', () => {
    releaseWakeLock();
  });

  function open(idKey) {
    const item = store.itemsById.get(idKey);
    if (!item) return;
    store.activeDetailId = idKey;

    const briefing = buildMissionBriefing(store, item, {
      onOpenItem: (targetId) => open(targetId),
      onStateChanged,
      notify,
      noteInputId: 'dialog-personal-note',
    });

    refs.badges.replaceChildren(...briefing.badges);
    refs.title.textContent = briefing.title;
    refs.body.replaceChildren(...briefing.blocks);

    const closeBtn = makeEl('button', {
      className: 'btn',
      text: 'Cerrar',
      attrs: { type: 'button' },
    });
    closeBtn.addEventListener('click', () => refs.dialog.close());
    refs.footer.replaceChildren(closeBtn);

    if (!refs.dialog.open) {
      refs.dialog.showModal();
    }
  }

  return { open };
}

export function createCsvUploadController(store, refs, { onCatalogUpdated, notify }) {
  let pendingRawText = '';
  let pendingItems = [];
  let currentRemovedCount = 0;

  function updateConfirmLabel() {
    refs.confirmBtn.textContent =
      store.mode === 'github' ? 'Subir a GitHub y aplicar' : 'Cargar CSV en Modo Demo';
  }

  function syncConfirmButtonState() {
    const hasFile = Boolean(pendingRawText && pendingItems.length > 0);
    const removalConfirmed = currentRemovedCount === 0 || refs.confirmRemovedCheckbox.checked;
    refs.confirmBtn.disabled = !(hasFile && removalConfirmed);
  }

  function resetPreview() {
    pendingRawText = '';
    pendingItems = [];
    currentRemovedCount = 0;
    refs.diffPreview.hidden = true;
    refs.removedBox.hidden = true;
    refs.removedList.replaceChildren();
    refs.confirmRemovedCheckbox.checked = false;
    refs.errorBox.hidden = true;
    refs.confirmBtn.disabled = true;
    refs.fileInput.value = '';
    refs.downloadCurrentBtn.disabled = !store.rawCsvText;
    updateConfirmLabel();
  }

  refs.downloadCurrentBtn.addEventListener('click', () => {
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
  });

  refs.confirmRemovedCheckbox.addEventListener('change', () => {
    syncConfirmButtonState();
  });

  async function processFile(file) {
    if (!file) return;
    refs.errorBox.hidden = true;
    try {
      const rawText = await file.text();
      const parsed = parseActivitiesCsv(rawText);
      const diff = diffCsvCatalogs(store.items, parsed);

      pendingRawText = rawText;
      pendingItems = parsed;
      currentRemovedCount = diff.removed;
      refs.diffAdded.textContent = `+${diff.added}`;
      refs.diffUpdated.textContent = String(diff.updated);
      refs.diffRemoved.textContent = diff.removed > 0 ? `-${diff.removed}` : '0';
      refs.diffRemoved.setAttribute('data-nonzero', String(diff.removed > 0));
      refs.diffUnchanged.textContent = String(diff.unchanged);
      refs.diffDetail.textContent =
        diff.removed > 0
          ? `Archivo "${file.name}" (${diff.totalNext} filas). Faltan ${diff.removed} IDs respecto al catálogo actual.`
          : `Archivo "${file.name}" listo (${diff.totalNext} filas). Todos los IDs previos y tu progress.json se mantienen intactos.`;

      if (diff.removed > 0) {
        const listItems = diff.removedItems.map((entry) =>
          makeEl('li', { text: `#${entry.id} · ${entry.title}` }),
        );
        refs.removedList.replaceChildren(...listItems);
        refs.confirmRemovedCheckbox.checked = false;
        refs.removedBox.hidden = false;
      } else {
        refs.removedList.replaceChildren();
        refs.confirmRemovedCheckbox.checked = false;
        refs.removedBox.hidden = true;
      }

      refs.diffPreview.hidden = false;
      syncConfirmButtonState();
    } catch (err) {
      pendingRawText = '';
      pendingItems = [];
      currentRemovedCount = 0;
      refs.diffPreview.hidden = true;
      refs.removedBox.hidden = true;
      refs.confirmBtn.disabled = true;
      refs.errorBox.textContent = err?.message || 'No se pudo leer o validar el CSV.';
      refs.errorBox.hidden = false;
    }
  }

  refs.fileInput.addEventListener('change', () => {
    processFile(refs.fileInput.files?.[0]);
  });

  refs.dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    refs.dropzone.classList.add('is-dragover');
  });
  refs.dropzone.addEventListener('dragleave', () => {
    refs.dropzone.classList.remove('is-dragover');
  });
  refs.dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    refs.dropzone.classList.remove('is-dragover');
    processFile(e.dataTransfer?.files?.[0]);
  });

  refs.confirmBtn.addEventListener('click', async () => {
    if (!pendingRawText || pendingItems.length === 0) return;
    refs.confirmBtn.disabled = true;
    refs.confirmBtn.textContent = 'Subiendo...';
    refs.errorBox.hidden = true;

    try {
      await store.uploadNewCsv(pendingRawText, pendingItems);
      refs.dialog.close();
      resetPreview();
      onCatalogUpdated();
      notify(
        store.mode === 'github'
          ? 'Catálogo CSV actualizado en tu repositorio privado.'
          : 'Catálogo CSV cargado en Modo Demo.',
        'success',
      );
    } catch (err) {
      refs.errorBox.textContent = err?.message || 'Error al subir el CSV a GitHub.';
      refs.errorBox.hidden = false;
      syncConfirmButtonState();
    } finally {
      updateConfirmLabel();
    }
  });

  return {
    open() {
      resetPreview();
      refs.dialog.showModal();
    },
  };
}
