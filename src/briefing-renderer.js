import { MACRO_BY_ID } from './config.js';
import {
  extractRelatedIds,
  extractSafeCodes,
  hasMissableWarning,
  parseNumberedSteps,
} from './text-enhancers.js';

export function makeEl(tag, { className, text, attrs } = {}) {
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

/**
 * Construye los badges de cabecera y todos los bloques interactivos de una misión
 * para reutilizarse tanto en el Inspector lateral de Consola como en el modal móvil.
 */
export function buildMissionBriefing(
  store,
  item,
  { onOpenItem, onStateChanged, notify, noteInputId = 'detail-personal-note' },
) {
  const idKey = item.idKey;
  const state = store.getItemState(idKey);
  const macro = MACRO_BY_ID[item.primaryMacro] || MACRO_BY_ID.mundo_estilo;
  const codes = extractSafeCodes(item);
  const related = extractRelatedIds(item, store.itemsById);
  const missable = hasMissableWarning(item);
  const parsedSteps = parseNumberedSteps(item.pasosDetallados);
  const substepSet = store.getSubstepSet(idKey);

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

  const blocks = [];

  // 1. Acciones rápidas de estado
  const actionStrip = makeEl('div', { className: 'detail-action-strip' });

  const doneBtn = makeEl('button', {
    className: `btn btn-sm ${state.done ? 'btn-teal' : 'btn-primary'}`,
    text: state.done ? '✓ Completada' : '✓ Marcar hecha',
    attrs: { type: 'button', 'aria-pressed': String(state.done) },
  });
  doneBtn.addEventListener('click', () => {
    store.mutateItem(idKey, { done: !store.getItemState(idKey).done });
    onStateChanged();
    onOpenItem(idKey);
  });

  const favBtn = makeEl('button', {
    className: 'btn btn-sm',
    text: state.favorite ? '★ Favorita' : '☆ Favorita',
    attrs: { type: 'button', 'aria-pressed': String(state.favorite) },
  });
  favBtn.addEventListener('click', () => {
    store.mutateItem(idKey, { favorite: !store.getItemState(idKey).favorite });
    onStateChanged();
    onOpenItem(idKey);
  });

  const skipBtn = makeEl('button', {
    className: `btn btn-sm ${state.skipped ? 'btn-danger' : 'btn-ghost'}`,
    text: state.skipped ? 'Restaurar' : 'Descartar',
    attrs: { type: 'button', 'aria-pressed': String(state.skipped) },
  });
  skipBtn.addEventListener('click', () => {
    store.mutateItem(idKey, { skipped: !store.getItemState(idKey).skipped });
    onStateChanged();
    onOpenItem(idKey);
  });

  actionStrip.append(doneBtn, favBtn, skipBtn);
  blocks.push(actionStrip);

  // 2. Objetivo
  if (item.actividadPorHacer) {
    const box = makeEl('div', { className: 'dossier-block' });
    box.append(
      makeEl('span', { className: 'block-label', text: 'Objetivo' }),
      makeEl('p', { text: item.actividadPorHacer }),
    );
    blocks.push(box);
  }

  // 3. Ubicación JeanRopke
  if (item.ubicacionJeanropke) {
    const locBox = makeEl('div', { className: 'dossier-block block-teal' });
    locBox.append(
      makeEl('span', { className: 'block-label', text: 'Ubicación JeanRopke' }),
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

  // 4. Recompensas y códigos
  if (item.recompensaRequisito || codes.length > 0) {
    const rewBox = makeEl('div', { className: 'dossier-block' });
    rewBox.append(makeEl('span', { className: 'block-label', text: 'Recompensa y requisitos' }));
    if (item.recompensaRequisito) {
      rewBox.append(makeEl('p', { text: item.recompensaRequisito }));
    }
    if (codes.length > 0) {
      const pills = makeEl('div', { className: 'code-pills' });
      for (const code of codes) {
        const codeBtn = makeEl('button', {
          className: 'copy-code-btn',
          text: `🔑 Copiar: ${code}`,
          attrs: { type: 'button' },
        });
        codeBtn.addEventListener('click', () => copyToClipboard(code, notify));
        pills.append(codeBtn);
      }
      rewBox.append(pills);
    }
    blocks.push(rewBox);
  }

  // 5. Notas no perder
  if (item.notasNoPerder) {
    const warnBox = makeEl('div', { className: 'dossier-block block-amber' });
    warnBox.append(
      makeEl('span', { className: 'block-label', text: '¡Ojo! No perder / Verificación' }),
      makeEl('p', { text: item.notasNoPerder }),
    );
    blocks.push(warnBox);
  }

  // 6. Pasos detallados sincronizados
  if (parsedSteps.steps.length > 0 || parsedSteps.preamble) {
    const stepsBox = makeEl('div', { className: 'dossier-block' });
    stepsBox.append(
      makeEl('span', {
        className: 'block-label',
        text: `Pasos (${parsedSteps.steps.length}) · sincronizados`,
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
          onStateChanged({ onlySyncPill: true });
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

  // 7. Relacionados / Duplicados
  if (item.infoRelacionados || related.length > 0) {
    const relBox = makeEl('div', { className: 'dossier-block' });
    relBox.append(makeEl('span', { className: 'block-label', text: 'Relacionados y duplicados' }));
    if (item.infoRelacionados) {
      relBox.append(makeEl('p', { text: item.infoRelacionados }));
    }
    if (related.length > 0) {
      const chipWrap = makeEl('div', { className: 'related-chips' });
      for (const relItem of related) {
        const relState = store.getItemState(relItem.idKey);
        const chipBtn = makeEl('button', {
          className: 'related-chip-btn',
          text: `${relState.done ? '✓' : '○'} #${relItem.id} · ${(relItem.cleanTitle || relItem.title).slice(0, 40)}`,
          attrs: { type: 'button' },
        });
        chipBtn.addEventListener('click', () => onOpenItem(relItem.idKey));
        chipWrap.append(chipBtn);
      }
      relBox.append(chipWrap);
    }
    blocks.push(relBox);
  }

  // 8. Nota personal
  const noteBox = makeEl('div', { className: 'dossier-block block-vice' });
  const noteLabel = makeEl('label', {
    className: 'block-label',
    text: 'Mi nota personal (progress.json)',
    attrs: { for: noteInputId },
  });
  const noteTextarea = makeEl('textarea', {
    className: 'textarea',
    attrs: {
      id: noteInputId,
      placeholder: 'Ej. Ya guardé el coche en Port Gellhorn, falta volver de noche...',
    },
  });
  noteTextarea.value = state.note;
  noteTextarea.addEventListener('input', () => {
    store.mutateItem(idKey, { note: noteTextarea.value });
    onStateChanged({ onlySyncPill: true });
  });
  noteTextarea.addEventListener('change', () => {
    onStateChanged();
  });
  noteBox.append(noteLabel, noteTextarea);
  blocks.push(noteBox);

  // 9. Fuente original
  const sourceBox = makeEl('div', { className: 'dossier-block' });
  sourceBox.append(
    makeEl('span', {
      className: 'block-label',
      text: `Fuente (${item.plataforma}) · ${item.estadoAcceso || 'N/D'}`,
    }),
  );
  if (item.hasSafeUrl) {
    const linkRow = makeEl('div', { className: 'detail-action-strip' });
    const extLink = makeEl('a', {
      className: 'btn btn-sm',
      text: `Abrir en ${item.plataforma} ↗`,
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

  return {
    title: item.cleanTitle || item.title,
    badges,
    blocks,
  };
}
