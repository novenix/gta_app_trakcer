import { MACRO_BY_ID } from './config.js';
import { diffCsvCatalogs, parseActivitiesCsv } from './csv-parser.js';
import {
  extractRelatedIds,
  extractSafeCodes,
  hasMissableWarning,
  parseNumberedSteps,
} from './text-enhancers.js';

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

export async function copyToClipboard(text, notify) {
  const clean = String(text || '').trim();
  if (!clean) return false;
  try {
    await navigator.clipboard.writeText(clean);
    notify?.(`Copiado: ${clean.slice(0, 48)}${clean.length > 48 ? '…' : ''}`, 'success');
    return true;
  } catch {
    notify?.('No se pudo copiar al portapapeles.', 'error');
    return false;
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
  let activeIdKey = null;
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
    activeIdKey = null;
    releaseWakeLock();
  });

  function open(idKey) {
    const item = store.itemsById.get(idKey);
    if (!item) return;
    activeIdKey = idKey;
    const state = store.getItemState(idKey);
    const macro = MACRO_BY_ID[item.primaryMacro] || MACRO_BY_ID.mundo_estilo;
    const codes = extractSafeCodes(item);
    const related = extractRelatedIds(item, store.itemsById);
    const missable = hasMissableWarning(item);
    const parsedSteps = parseNumberedSteps(item.pasosDetallados);
    const substepSet = store.getSubstepSet(idKey);

    // Header badges + title
    const badges = [
      makeEl('span', { className: 'id-tag', text: `#${item.id}` }),
      makeEl('span', {
        className: `chip chip-${macro.accent === 'neutral' ? 'sky' : macro.accent}`,
        text: `${macro.icon} ${macro.label}`,
      }),
      makeEl('span', { className: 'chip mono', text: item.categoria }),
      makeEl('span', { className: 'chip', text: item.plataforma }),
    ];
    if (item.fechaNotaUsuario) {
      badges.push(makeEl('span', { className: 'chip', text: `📅 ${item.fechaNotaUsuario}` }));
    }
    if (item.sourceAttribution) {
      badges.push(makeEl('span', { className: 'chip', text: item.sourceAttribution }));
    }
    if (missable) {
      badges.push(makeEl('span', { className: 'chip chip-amber', text: '⚠ Posible perdible' }));
    }
    refs.badges.replaceChildren(...badges);
    refs.title.textContent = item.cleanTitle || item.title;

    const blocks = [];

    // 1. Acciones rápidas de estado
    const actionStrip = makeEl('div', { className: 'detail-action-strip' });

    const doneBtn = makeEl('button', {
      className: `btn ${state.done ? 'btn-teal' : 'btn-primary'}`,
      text: state.done ? '✓ Completada (Marcar pendiente)' : '✓ Marcar como hecha',
      attrs: { type: 'button', 'aria-pressed': String(state.done) },
    });
    doneBtn.addEventListener('click', () => {
      store.mutateItem(idKey, { done: !store.getItemState(idKey).done });
      onStateChanged();
      open(idKey);
    });

    const favBtn = makeEl('button', {
      className: 'btn',
      text: state.favorite ? '★ En Favoritas' : '☆ Favorita',
      attrs: { type: 'button', 'aria-pressed': String(state.favorite) },
    });
    favBtn.addEventListener('click', () => {
      store.mutateItem(idKey, { favorite: !store.getItemState(idKey).favorite });
      onStateChanged();
      open(idKey);
    });

    const skipBtn = makeEl('button', {
      className: `btn ${state.skipped ? 'btn-danger' : 'btn-ghost'}`,
      text: state.skipped ? 'Restaurar de descartadas' : 'Descartar',
      attrs: { type: 'button', 'aria-pressed': String(state.skipped) },
    });
    skipBtn.addEventListener('click', () => {
      store.mutateItem(idKey, { skipped: !store.getItemState(idKey).skipped });
      onStateChanged();
      open(idKey);
    });

    actionStrip.append(doneBtn, favBtn, skipBtn);
    blocks.push(actionStrip);

    // 2. Resumen corto
    if (item.actividadPorHacer) {
      const box = makeEl('div', { className: 'dossier-block' });
      box.append(
        makeEl('span', { className: 'block-label', text: 'Objetivo / Qué hacer' }),
        makeEl('p', { text: item.actividadPorHacer }),
      );
      blocks.push(box);
    }

    // 3. Ubicación JeanRopke
    if (item.ubicacionJeanropke) {
      const locBox = makeEl('div', { className: 'dossier-block block-teal' });
      locBox.append(
        makeEl('span', { className: 'block-label', text: 'Ubicación para buscar en JeanRopke' }),
        makeEl('p', { text: item.ubicacionJeanropke }),
      );
      const locActions = makeEl('div', { className: 'detail-action-strip' });
      const copyLocBtn = makeEl('button', {
        className: 'btn btn-sm',
        text: 'Copiar pista',
        attrs: { type: 'button' },
      });
      copyLocBtn.addEventListener('click', () => copyToClipboard(item.ubicacionJeanropke, notify));

      const mapLink = makeEl('a', {
        className: 'btn btn-sm btn-teal',
        text: 'Abrir JeanRopke ↗',
        attrs: {
          href: store.progress.settings.jeanropkeUrl,
          target: '_blank',
          rel: 'noopener noreferrer',
        },
      });
      locActions.append(copyLocBtn, mapLink);
      locBox.append(locActions);
      blocks.push(locBox);
    }

    // 4. Recompensas y códigos copiables
    if (item.recompensaRequisito || codes.length > 0) {
      const rewBox = makeEl('div', { className: 'dossier-block' });
      rewBox.append(makeEl('span', { className: 'block-label', text: 'Recompensa, requisitos y códigos' }));
      if (item.recompensaRequisito) {
        rewBox.append(makeEl('p', { text: item.recompensaRequisito }));
      }
      if (codes.length > 0) {
        const pills = makeEl('div', { className: 'code-pills' });
        for (const code of codes) {
          const codeBtn = makeEl('button', {
            className: 'copy-code-btn',
            text: `🔑 Copiar código: ${code}`,
            attrs: { type: 'button' },
          });
          codeBtn.addEventListener('click', () => copyToClipboard(code, notify));
          pills.append(codeBtn);
        }
        rewBox.append(pills);
      }
      blocks.push(rewBox);
    }

    // 5. Notas no perder (alerta ámbar)
    if (item.notasNoPerder) {
      const warnBox = makeEl('div', { className: 'dossier-block block-amber' });
      warnBox.append(
        makeEl('span', { className: 'block-label', text: '¡Ojo! Notas para no perder / Verificación' }),
        makeEl('p', { text: item.notasNoPerder }),
      );
      blocks.push(warnBox);
    }

    // 6. Pasos detallados interactivos
    if (parsedSteps.steps.length > 0 || parsedSteps.preamble) {
      const stepsBox = makeEl('div', { className: 'dossier-block' });
      stepsBox.append(
        makeEl('span', {
          className: 'block-label',
          text: `Pasos detallados (${parsedSteps.steps.length}) · sincronizados`,
        }),
      );
      if (parsedSteps.preamble) {
        stepsBox.append(makeEl('p', { className: 'field-hint', text: parsedSteps.preamble }));
      }
      if (parsedSteps.steps.length > 0) {
        const ol = makeEl('ol', { className: 'steps-list' });
        parsedSteps.steps.forEach((step, idx) => {
          const li = makeEl('li', { className: 'step-item' });
          const cb = makeEl('input', {
            className: 'step-check',
            attrs: {
              type: 'checkbox',
              'aria-label': `Completar paso ${step.num ?? idx + 1}`,
            },
          });
          cb.checked = substepSet.has(idx);
          cb.addEventListener('change', () => {
            store.toggleSubstep(idKey, idx, cb.checked);
            onStateChanged();
          });
          li.append(cb);
          if (step.num !== null) {
            li.append(makeEl('span', { className: 'step-num', text: `${step.num}.` }));
          }
          li.append(makeEl('span', { className: 'step-text', text: step.text }));
          ol.append(li);
        });
        stepsBox.append(ol);
      }
      blocks.push(stepsBox);
    }

    // 7. Duplicados / IDs relacionados clicables
    if (item.infoRelacionados || related.length > 0) {
      const relBox = makeEl('div', { className: 'dossier-block' });
      relBox.append(makeEl('span', { className: 'block-label', text: 'Relacionados y posibles duplicados' }));
      if (item.infoRelacionados) {
        relBox.append(makeEl('p', { text: item.infoRelacionados }));
      }
      if (related.length > 0) {
        const chipWrap = makeEl('div', { className: 'related-chips' });
        for (const relItem of related) {
          const relState = store.getItemState(relItem.idKey);
          const chipBtn = makeEl('button', {
            className: 'related-chip-btn',
            text: `${relState.done ? '✓' : '○'} #${relItem.id} · ${(relItem.cleanTitle || relItem.title).slice(0, 44)}`,
            attrs: { type: 'button' },
          });
          chipBtn.addEventListener('click', () => open(relItem.idKey));
          chipWrap.append(chipBtn);
        }
        relBox.append(chipWrap);
      }
      blocks.push(relBox);
    }

    // 8. Nota personal sincronizada
    const noteBox = makeEl('div', { className: 'dossier-block block-vice' });
    const noteLabel = makeEl('label', {
      className: 'block-label',
      text: 'Mi nota personal (se guarda en progress.json)',
      attrs: { for: 'detail-personal-note' },
    });
    const noteTextarea = makeEl('textarea', {
      className: 'textarea',
      attrs: {
        id: 'detail-personal-note',
        placeholder: 'Ej. Ya guardé el coche en Port Gellhorn, falta volver de noche...',
      },
    });
    noteTextarea.value = state.note;
    noteTextarea.addEventListener('input', () => {
      if (activeIdKey !== idKey) return;
      store.mutateItem(idKey, { note: noteTextarea.value });
      onStateChanged({ onlySyncPill: true });
    });
    noteTextarea.addEventListener('change', () => {
      if (activeIdKey !== idKey) return;
      onStateChanged();
    });
    noteBox.append(noteLabel, noteTextarea);
    blocks.push(noteBox);

    // 9. Fuente original y metadata de acceso
    const sourceBox = makeEl('div', { className: 'dossier-block' });
    sourceBox.append(
      makeEl('span', {
        className: 'block-label',
        text: `Fuente (${item.plataforma}) · Estado: ${item.estadoAcceso || 'N/D'}`,
      }),
    );
    if (item.hasSafeUrl) {
      const linkRow = makeEl('div', { className: 'detail-action-strip' });
      const extLink = makeEl('a', {
        className: 'btn btn-sm',
        text: `Abrir publicación original (${item.plataforma}) ↗`,
        attrs: {
          href: item.linkOriginal,
          target: '_blank',
          rel: 'noopener noreferrer',
        },
      });
      const copyUrlBtn = makeEl('button', {
        className: 'btn btn-sm btn-ghost',
        text: 'Copiar enlace',
        attrs: { type: 'button' },
      });
      copyUrlBtn.addEventListener('click', () => copyToClipboard(item.linkOriginal, notify));
      linkRow.append(extLink, copyUrlBtn);
      sourceBox.append(linkRow);
    } else if (item.linkOriginal) {
      sourceBox.append(makeEl('p', { text: `Nota sin URL: ${item.linkOriginal}` }));
    }
    blocks.push(sourceBox);

    refs.body.replaceChildren(...blocks);

    // Footer close button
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
      refs.confirmBtn.disabled = false;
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
