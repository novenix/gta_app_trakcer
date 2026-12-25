import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Bot, Download, Plus, Check, Circle, Copy, Pencil, Trash2, ExternalLink } from 'lucide-react';
import { isSafeHttpUrl } from '../config.js';
import { normalizeForSearch } from '../csv-parser.js';
import { buildAiPromptPayload, copyToClipboard, formatShortDate } from '../utils/catalog.js';

const TAG_OPTIONS = [
  'Por verificar',
  'Secreto',
  'Vehículo',
  'Arma',
  'Dinero / Glitch',
  'Misión / Lore',
];

/**
 * Buzón de ideas por investigar sincronizado en todo.json + generador de prompt CSV para IA.
 */
export function TodoView({ store, onConfirm, notify, onRefreshUi }) {
  const [title, setTitle] = useState('');
  const [tag, setTag] = useState('Por verificar');
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('pending'); // 'pending' | 'done' | 'all'
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({ title: '', tag: '', link: '', note: '' });

  const activeItems = store.getActiveTodos();
  const pendingItems = activeItems.filter((item) => item.status !== 'done');
  const doneItems = activeItems.filter((item) => item.status === 'done');

  const query = normalizeForSearch(search.trim());
  const filtered = activeItems.filter((item) => {
    if (filterMode === 'pending' && item.status === 'done') return false;
    if (filterMode === 'done' && item.status !== 'done') return false;
    if (!query) return true;
    const blob = normalizeForSearch(`${item.title} ${item.link} ${item.note} ${item.tag}`);
    return blob.includes(query);
  });

  const handleAdd = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    store.addTodoItem({ title: title.trim(), tag, link: link.trim(), note: note.trim() });
    setTitle('');
    setTag('Por verificar');
    setLink('');
    setNote('');
    setFilterMode('pending');
    onRefreshUi();
    notify('Idea guardada en todo.json.', 'success');
  };

  const handleCopyForAi = () => {
    if (pendingItems.length === 0) {
      notify('No hay ideas pendientes para copiar.', 'info');
      return;
    }
    copyToClipboard(buildAiPromptPayload(pendingItems, store.items), notify);
  };

  const handleDownloadJson = () => {
    const cleanPayload = {
      version: 1,
      updatedAt: store.todo.updatedAt || new Date().toISOString(),
      items: activeItems,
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
  };

  const startEdit = (item) => {
    setEditingId(item.id);
    setEditDraft({
      title: item.title || '',
      tag: item.tag || 'Por verificar',
      link: item.link || '',
      note: item.note || '',
    });
  };

  const saveEdit = (e, itemId) => {
    e.preventDefault();
    if (!editDraft.title.trim()) return;
    store.updateTodoItem(itemId, {
      title: editDraft.title.trim(),
      tag: editDraft.tag.trim() || 'Por verificar',
      link: editDraft.link.trim(),
      note: editDraft.note.trim(),
    });
    setEditingId(null);
    onRefreshUi();
    notify('Idea actualizada.', 'success');
  };

  return (
    <section className="todo-shell" aria-labelledby="todo-heading">
      <div className="todo-glass-header">
        <div>
          <h1 id="todo-heading" className="todo-heading">Buzón de ideas por investigar</h1>
          <p className="field-hint">
            Guarda rumores, tips o links sueltos en <code>todo.json</code>. Cópialos en 1 clic para investigarlos con una IA y pásalos luego a tu CSV.
          </p>
        </div>
        <div className="todo-header-actions">
          <button type="button" className="ps5-cta-primary btn-compact" onClick={handleCopyForAi}>
            <Bot size={15} aria-hidden="true" />
            Copiar pendientes para IA
          </button>
          <button type="button" className="ps5-cta-glass btn-compact" onClick={handleDownloadJson}>
            <Download size={14} aria-hidden="true" />
            Descargar todo.json
          </button>
        </div>
      </div>

      <form className="todo-glass-card" onSubmit={handleAdd}>
        <div className="todo-form-grid">
          <div className="field">
            <label htmlFor="todo-input-title" className="field-label">¿Qué viste o te contaron?</label>
            <input
              id="todo-input-title"
              className="input"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Búnker oculto bajo el faro sur que mencionó un amigo..."
            />
          </div>
          <div className="field">
            <label htmlFor="todo-input-tag" className="field-label">Tipo</label>
            <select
              id="todo-input-tag"
              className="select"
              value={tag}
              onChange={(e) => setTag(e.target.value)}
            >
              {TAG_OPTIONS.map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="todo-form-grid">
          <div className="field">
            <label htmlFor="todo-input-link" className="field-label">Link o fuente (opcional)</label>
            <input
              id="todo-input-link"
              className="input"
              type="text"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              placeholder="https://... o nombre de quién te lo dijo"
            />
          </div>
          <div className="field">
            <label htmlFor="todo-input-note" className="field-label">Pista o nota rápida (opcional)</label>
            <input
              id="todo-input-note"
              className="input"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej. Solo sale de noche después del Cap. 2"
            />
          </div>
        </div>

        <div className="todo-submit-row">
          <button type="submit" className="btn btn-primary btn-sm">
            <Plus size={15} aria-hidden="true" />
            Guardar en Buzón
          </button>
        </div>
      </form>

      <div className="library-command-bar">
        <div className="lib-search-box">
          <input
            type="search"
            className="lib-search-input"
            style={{ paddingInlineStart: '0.9rem' }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar en tus ideas guardadas..."
          />
        </div>
        <div className="lib-segmented" role="group" aria-label="Filtrar ideas">
          <button
            type="button"
            className={`lib-seg-btn ${filterMode === 'pending' ? 'is-active' : ''}`}
            onClick={() => setFilterMode('pending')}
          >
            Pendientes ({pendingItems.length})
          </button>
          <button
            type="button"
            className={`lib-seg-btn ${filterMode === 'done' ? 'is-active' : ''}`}
            onClick={() => setFilterMode('done')}
          >
            Investigadas ({doneItems.length})
          </button>
          <button
            type="button"
            className={`lib-seg-btn ${filterMode === 'all' ? 'is-active' : ''}`}
            onClick={() => setFilterMode('all')}
          >
            Todas ({activeItems.length})
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="console-empty-stage is-compact">
          <h2>{activeItems.length === 0 ? 'Tu buzón de ideas está vacío' : 'No hay ideas con este filtro'}</h2>
          <p>
            {activeItems.length === 0
              ? 'Cuando alguien te cuente un secreto o te pase un link, guárdalo arriba en segundos.'
              : 'Prueba cambiar el filtro o limpiar la búsqueda.'}
          </p>
        </div>
      ) : (
        <div className="todo-cards-list">
          <AnimatePresence mode="popLayout">
            {filtered.map((item) => {
              const isDone = item.status === 'done';
              const dateLabel = formatShortDate(item.createdAt);
              const isEditing = editingId === item.id;

              return (
                <motion.article
                  key={item.id}
                  layout="position"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  className="todo-item-card"
                  data-done={isDone}
                >
                  <div className="todo-item-top">
                    <div className="todo-item-meta">
                      <button
                        type="button"
                        className={`tile-micro-btn is-done ${isDone ? 'is-active' : ''}`}
                        aria-pressed={isDone}
                        aria-label={isDone ? 'Marcar pendiente' : 'Marcar investigado'}
                        onClick={() => {
                          store.updateTodoItem(item.id, { status: isDone ? 'pending' : 'done' });
                          onRefreshUi();
                        }}
                      >
                        {isDone ? <Check size={14} /> : <Circle size={13} />}
                      </button>
                      <span className="chip chip-violet">{item.tag || 'Por verificar'}</span>
                      <span className={`chip ${isDone ? 'chip-teal' : 'chip-amber'}`}>
                        {isDone ? 'Ya investigado' : 'Por investigar'}
                      </span>
                      {dateLabel && <span className="chip mono">{dateLabel}</span>}
                    </div>

                    <div className="todo-item-actions">
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => {
                          const snippet = [
                            `Idea: ${item.title}`,
                            item.tag ? `Etiqueta: ${item.tag}` : '',
                            item.link ? `Link/Fuente: ${item.link}` : '',
                            item.note ? `Nota: ${item.note}` : '',
                          ]
                            .filter(Boolean)
                            .join('\n');
                          copyToClipboard(snippet, notify);
                        }}
                      >
                        <Copy size={13} aria-hidden="true" />
                        Copiar
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={() => (isEditing ? setEditingId(null) : startEdit(item))}
                      >
                        <Pencil size={13} aria-hidden="true" />
                        Editar
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        onClick={async () => {
                          const ok = await onConfirm({
                            title: 'Eliminar idea del buzón',
                            message: `¿Seguro que quieres quitar "${item.title}" de todo.json?`,
                            confirmLabel: 'Eliminar',
                          });
                          if (!ok) return;
                          store.deleteTodoItem(item.id);
                          onRefreshUi();
                          notify('Idea eliminada.', 'info');
                        }}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <form className="todo-edit-form" onSubmit={(e) => saveEdit(e, item.id)}>
                      <input
                        className="input"
                        type="text"
                        required
                        value={editDraft.title}
                        onChange={(e) => setEditDraft((d) => ({ ...d, title: e.target.value }))}
                      />
                      <div className="todo-form-grid">
                        <input
                          className="input"
                          type="text"
                          value={editDraft.tag}
                          onChange={(e) => setEditDraft((d) => ({ ...d, tag: e.target.value }))}
                        />
                        <input
                          className="input"
                          type="text"
                          placeholder="Link o fuente..."
                          value={editDraft.link}
                          onChange={(e) => setEditDraft((d) => ({ ...d, link: e.target.value }))}
                        />
                      </div>
                      <input
                        className="input"
                        type="text"
                        placeholder="Nota rápida..."
                        value={editDraft.note}
                        onChange={(e) => setEditDraft((d) => ({ ...d, note: e.target.value }))}
                      />
                      <div className="todo-submit-row">
                        <button type="button" className="btn btn-sm btn-ghost" onClick={() => setEditingId(null)}>
                          Cancelar
                        </button>
                        <button type="submit" className="btn btn-sm btn-primary">
                          Guardar cambios
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <h2 className="todo-item-title">{item.title}</h2>
                      {item.note && <p className="todo-item-note">{item.note}</p>}
                      {item.link && (
                        isSafeHttpUrl(item.link) ? (
                          <a
                            href={item.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-sm btn-ghost todo-ext-link"
                          >
                            Abrir referencia <ExternalLink size={12} aria-hidden="true" />
                          </a>
                        ) : (
                          <span className="field-hint">Fuente: {item.link}</span>
                        )
                      )}
                    </>
                  )}
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </section>
  );
}
