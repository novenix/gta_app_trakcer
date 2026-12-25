import { CSV_COLUMNS, isSafeHttpUrl } from './config.js';
import { normalizeForSearch } from './csv-parser.js';
import { copyToClipboard } from './ui-modals.js';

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

function formatShortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}`;
}

export function buildAiPromptPayload(pendingItems, catalogItems) {
  const maxId = catalogItems.reduce((acc, item) => Math.max(acc, item.id), 0);
  const nextId = maxId + 1;
  const cleanList = pendingItems.map((item) => ({
    todo_id: item.id,
    fecha: formatShortDate(item.createdAt),
    tema_o_idea: item.title,
    link_o_referencia: item.link || '',
    etiqueta: item.tag || '',
    nota_usuario: item.note || '',
  }));

  return [
    `Investiga estas ${cleanList.length} ideas/links pendientes de GTA VI y conviértelas al formato CSV exacto de nuestro catálogo (activities.csv).`,
    `El último ID existente en el catálogo es ${maxId}, así que empieza asignando id desde ${nextId} en adelante.`,
    '',
    'Columnas exactas requeridas (14 columnas, UTF-8 con comillas dobles cuando haya comas):',
    CSV_COLUMNS.join(','),
    '',
    'Reglas importantes:',
    '- fecha_nota_usuario: formato DD/MM (puedes incluir nota breve si aplica).',
    '- hecho_pendiente: siempre "pendiente".',
    '- pasos_detallados: en una sola línea numerada (1. ... 2. ...).',
    '- ubicacion_para_buscar_en_jeanropke: referencia clara de mapa si existe; no inventar coordenadas.',
    '- No inventar datos no verificables; si un link no carga, usa estado_acceso apropiado.',
    '',
    'Ítems pendientes desde todo.json:',
    JSON.stringify(cleanList, null, 2),
  ].join('\n');
}

export function renderTodoSection(store, refs, { onStateChanged, confirmAction, notify }) {
  const activeItems = store.getActiveTodos();
  const pendingCount = activeItems.filter((item) => item.status !== 'done').length;
  const doneCount = activeItems.filter((item) => item.status === 'done').length;

  refs.todoNavBadge.textContent = String(pendingCount);
  refs.btnToggleTodo.setAttribute('aria-pressed', String(store.activeSection === 'todo'));

  if (store.activeSection !== 'todo') {
    return;
  }

  for (const btn of refs.todoFilterButtons) {
    btn.setAttribute('aria-pressed', String(btn.dataset.todoFilter === store.todoFilter));
  }

  refs.todoCountPending.textContent = String(pendingCount);
  refs.todoCountDone.textContent = String(doneCount);
  refs.todoCountAll.textContent = String(activeItems.length);

  const query = normalizeForSearch(store.todoSearch.trim());
  const filtered = activeItems.filter((item) => {
    if (store.todoFilter === 'pending' && item.status === 'done') return false;
    if (store.todoFilter === 'done' && item.status !== 'done') return false;
    if (!query) return true;
    const blob = normalizeForSearch(`${item.title} ${item.link} ${item.note} ${item.tag}`);
    return blob.includes(query);
  });

  if (filtered.length === 0) {
    const empty = makeEl('div', { className: 'empty-state' });
    empty.append(
      makeEl('h2', {
        text: activeItems.length === 0
          ? 'Tu buzón de ideas está vacío'
          : 'No hay ideas con este filtro',
      }),
      makeEl('p', {
        className: 'login-subtitle',
        text: activeItems.length === 0
          ? 'Cuando alguien te cuente un secreto o te pase un link, guárdalo arriba en segundos para investigarlo luego.'
          : 'Prueba cambiar el filtro o limpiar la búsqueda.',
      }),
    );
    refs.todoListContainer.replaceChildren(empty);
    return;
  }

  const cards = filtered.map((item) => {
    const isDone = item.status === 'done';
    const card = makeEl('article', {
      className: 'mission-card todo-card',
      attrs: { 'data-done': String(isDone) },
    });

    const top = makeEl('div', { className: 'card-top' });
    const meta = makeEl('div', { className: 'card-top-meta' });

    const checkBtn = makeEl('button', {
      className: 'icon-toggle',
      text: isDone ? '✓' : '○',
      attrs: {
        type: 'button',
        'data-kind': 'done',
        'aria-pressed': String(isDone),
        'aria-label': isDone
          ? `Marcar como pendiente "${item.title}"`
          : `Marcar como investigado "${item.title}"`,
      },
    });
    checkBtn.addEventListener('click', () => {
      store.updateTodoItem(item.id, { status: isDone ? 'pending' : 'done' });
      onStateChanged();
    });

    meta.append(
      checkBtn,
      makeEl('span', { className: 'chip chip-violet', text: item.tag || 'Por verificar' }),
      makeEl('span', {
        className: `chip ${isDone ? 'chip-teal' : 'chip-amber'}`,
        text: isDone ? 'Ya investigado' : 'Por investigar',
      }),
    );

    const dateLabel = formatShortDate(item.createdAt);
    if (dateLabel) {
      meta.append(makeEl('span', { className: 'chip mono', text: dateLabel }));
    }

    const actions = makeEl('div', { className: 'card-actions' });

    const copyBtn = makeEl('button', {
      className: 'btn btn-sm btn-ghost',
      text: 'Copiar',
      attrs: { type: 'button', title: 'Copiar idea para IA' },
    });
    copyBtn.addEventListener('click', () => {
      const snippet = [
        `Idea: ${item.title}`,
        item.tag ? `Etiqueta: ${item.tag}` : '',
        item.link ? `Link/Fuente: ${item.link}` : '',
        item.note ? `Nota: ${item.note}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      copyToClipboard(snippet, notify);
    });

    const editBtn = makeEl('button', {
      className: 'btn btn-sm btn-ghost',
      text: 'Editar',
      attrs: { type: 'button' },
    });

    const delBtn = makeEl('button', {
      className: 'btn btn-sm btn-ghost',
      text: 'Eliminar',
      attrs: { type: 'button' },
    });
    delBtn.addEventListener('click', async () => {
      const ok = await confirmAction({
        title: 'Eliminar idea del buzón',
        message: `¿Seguro que quieres eliminar "${item.title}" de todo.json?`,
        confirmLabel: 'Eliminar',
      });
      if (!ok) return;
      store.deleteTodoItem(item.id);
      onStateChanged();
      notify('Idea eliminada de todo.json.', 'info');
    });

    actions.append(copyBtn, editBtn, delBtn);
    top.append(meta, actions);
    card.append(top);

    const titleEl = makeEl('h3', {
      className: 'todo-item-title',
      text: item.title,
    });
    card.append(titleEl);

    if (item.note) {
      card.append(makeEl('p', { className: 'todo-item-note', text: item.note }));
    }

    if (item.link) {
      const linkRow = makeEl('div', { className: 'card-footer' });
      if (isSafeHttpUrl(item.link)) {
        const a = makeEl('a', {
          className: 'btn btn-sm',
          text: 'Abrir referencia ↗',
          attrs: {
            href: item.link,
            target: '_blank',
            rel: 'noopener noreferrer',
          },
        });
        linkRow.append(a);
      } else {
        linkRow.append(makeEl('span', { className: 'field-hint', text: `Ref: ${item.link}` }));
      }
      card.append(linkRow);
    }

    // Editor inline desplegable al pulsar Editar
    const editForm = makeEl('form', { className: 'todo-edit-form', attrs: { hidden: '' } });
    const titleInput = makeEl('input', {
      className: 'input',
      attrs: { type: 'text', required: '', 'aria-label': 'Editar título de la idea' },
    });
    titleInput.value = item.title;

    const linkInput = makeEl('input', {
      className: 'input',
      attrs: { type: 'text', placeholder: 'Link o referencia (opcional)', 'aria-label': 'Editar link' },
    });
    linkInput.value = item.link || '';

    const noteInput = makeEl('input', {
      className: 'input',
      attrs: { type: 'text', placeholder: 'Nota o pista (opcional)', 'aria-label': 'Editar nota' },
    });
    noteInput.value = item.note || '';

    const editFooter = makeEl('div', { className: 'detail-action-strip' });
    const saveEditBtn = makeEl('button', {
      className: 'btn btn-sm btn-primary',
      text: 'Guardar cambios',
      attrs: { type: 'submit' },
    });
    const cancelEditBtn = makeEl('button', {
      className: 'btn btn-sm btn-ghost',
      text: 'Cancelar',
      attrs: { type: 'button' },
    });
    cancelEditBtn.addEventListener('click', () => {
      editForm.hidden = true;
    });

    editFooter.append(saveEditBtn, cancelEditBtn);
    editForm.append(titleInput, linkInput, noteInput, editFooter);
    editForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const nextTitle = titleInput.value.trim();
      if (!nextTitle) return;
      store.updateTodoItem(item.id, {
        title: nextTitle,
        link: linkInput.value.trim(),
        note: noteInput.value.trim(),
      });
      editForm.hidden = true;
      onStateChanged();
      notify('Idea actualizada.', 'success');
    });

    editBtn.addEventListener('click', () => {
      editForm.hidden = !editForm.hidden;
      if (!editForm.hidden) titleInput.focus();
    });

    card.append(editForm);
    return card;
  });

  refs.todoListContainer.replaceChildren(...cards);
}
