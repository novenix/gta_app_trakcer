import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bot,
  Download,
  Plus,
  Check,
  Copy,
  Pencil,
  Trash2,
  ExternalLink,
  RotateCcw,
  FileText,
  CheckSquare,
  Square,
} from 'lucide-react';
import { isSafeHttpUrl } from '../config.js';
import { normalizeForSearch } from '../csv-parser.js';
import {
  buildAiPromptPayload,
  copyToClipboard,
  downloadTextFile,
  formatShortDate,
  formatShortDateTime,
} from '../utils/catalog.js';

const TAG_OPTIONS = [
  'Por verificar',
  'Secreto',
  'Vehículo',
  'Arma',
  'Dinero / Glitch',
  'Misión / Lore',
];

function normalizeTodoStatus(raw) {
  if (raw === 'done' || raw === 'exported') return raw;
  return 'pending';
}

/**
 * Buzón de ideas por investigar sincronizado en todo.json con selección múltiple,
 * pestaña de ideas Ya exportadas para Gemini/Meta y cierre hacia CSV.
 */
export function TodoView({ store, onConfirm, notify, onRefreshUi }) {
  const [title, setTitle] = useState('');
  const [tag, setTag] = useState('Por verificar');
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('pending'); // 'pending' | 'exported' | 'done' | 'all'
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({ title: '', tag: '', link: '', note: '' });

  const activeItems = store.getActiveTodos();
  const pendingItems = activeItems.filter((item) => normalizeTodoStatus(item.status) === 'pending');
  const exportedItems = activeItems.filter((item) => normalizeTodoStatus(item.status) === 'exported');
  const doneItems = activeItems.filter((item) => normalizeTodoStatus(item.status) === 'done');

  const query = normalizeForSearch(search.trim());
  const filtered = activeItems.filter((item) => {
    const st = normalizeTodoStatus(item.status);
    if (filterMode !== 'all' && st !== filterMode) return false;
    if (!query) return true;
    const blob = normalizeForSearch(`${item.title} ${item.link} ${item.note} ${item.tag}`);
    return blob.includes(query);
  });

  const visibleSelected = filtered.filter((item) => selectedIds.has(item.id));
  const allVisibleSelected = filtered.length > 0 && visibleSelected.length === filtered.length;

  const switchTab = (nextTab) => {
    setFilterMode(nextTab);
    setSelectedIds(new Set());
  };

  const toggleSelectOne = (todoId) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(todoId)) next.delete(todoId);
      else next.add(todoId);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((item) => item.id)));
    }
  };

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

  const getTargetBatch = () => (visibleSelected.length > 0 ? visibleSelected : filtered);

  const exportToAi = async (mode) => {
    const targets = getTargetBatch();
    if (targets.length === 0) {
      notify('No hay ideas para exportar en esta vista.', 'info');
      return;
    }

    const prompt = buildAiPromptPayload(targets, store.items);
    const batchId = `L-${new Date().toISOString().slice(5, 16).replace('T', ' ')}`;
    let ok = true;

    if (mode === 'txt') {
      const filename = `gta-ideas-para-ia-${new Date().toISOString().slice(0, 10)}.txt`;
      downloadTextFile(filename, prompt);
    } else {
      ok = await copyToClipboard(prompt, notify);
    }

    if (!ok) {
      return;
    }

    const idsToExport = targets.map((t) => t.id);
    store.updateTodoItems(idsToExport, (_item, now) => ({
      status: 'exported',
      exportedAt: now,
      exportBatchId: batchId,
    }));

    setSelectedIds(new Set());
    setFilterMode('exported');
    onRefreshUi();
    notify(
      mode === 'txt'
        ? `${targets.length} idea(s) descargadas y movidas a "Ya exportadas".`
        : `${targets.length} idea(s) copiadas para Gemini/Meta y movidas a "Ya exportadas".`,
      'success',
    );
  };

  const handleRecopyExported = async () => {
    const targets = getTargetBatch();
    if (targets.length === 0) return;
    const prompt = buildAiPromptPayload(targets, store.items);
    const ok = await copyToClipboard(prompt, notify);
    if (ok) {
      notify(`${targets.length} idea(s) listas otra vez en tu portapapeles.`, 'success');
    }
  };

  const handleMarkBatchDone = () => {
    const targets = getTargetBatch();
    if (targets.length === 0) return;
    store.updateTodoItems(
      targets.map((t) => t.id),
      { status: 'done' },
    );
    setSelectedIds(new Set());
    onRefreshUi();
    notify(`${targets.length} idea(s) marcadas como Ya en CSV ✓.`, 'success');
  };

  const handleReturnBatchPending = () => {
    const targets = getTargetBatch();
    if (targets.length === 0) return;
    store.updateTodoItems(
      targets.map((t) => t.id),
      { status: 'pending' },
    );
    setSelectedIds(new Set());
    onRefreshUi();
    notify(`${targets.length} idea(s) devueltas a "Por exportar".`, 'info');
  };

  const handleDownloadJson = () => {
    const cleanPayload = {
      version: 1,
      updatedAt: store.todo.updatedAt || new Date().toISOString(),
      items: activeItems,
    };
    downloadTextFile(
      `todo-${new Date().toISOString().slice(0, 10)}.json`,
      `${JSON.stringify(cleanPayload, null, 2)}\n`,
      'application/json',
    );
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

  const countTargets = visibleSelected.length > 0 ? visibleSelected.length : filtered.length;

  return (
    <section className="todo-shell" aria-labelledby="todo-heading">
      <div className="todo-glass-header">
        <div>
          <h1 id="todo-heading" className="todo-heading">Buzón de ideas por investigar</h1>
          <p className="field-hint">
            Anota ideas sueltas en <code>todo.json</code>, selecciona todas o las que quieras para pasarlas a Gemini/Meta y llévalas organizadas en <strong>Ya exportadas</strong> hasta sumarlas al CSV.
          </p>
        </div>
        <div className="todo-header-actions">
          <button type="button" className="ps5-cta-glass btn-compact" onClick={handleDownloadJson}>
            <Download size={14} aria-hidden="true" />
            Respaldar todo.json
          </button>
        </div>
      </div>

      {/* Formulario rápido para guardar nueva idea */}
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

      {/* Buscador y 4 pestañas de estado */}
      <div className="library-command-bar">
        <div className="lib-search-box">
          <input
            type="search"
            className="lib-search-input"
            style={{ paddingInlineStart: '0.9rem' }}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar en tus ideas..."
          />
        </div>
        <div className="lib-segmented todo-tabs-segmented" role="tablist" aria-label="Etapas del buzón">
          <button
            type="button"
            role="tab"
            aria-selected={filterMode === 'pending'}
            className={`lib-seg-btn ${filterMode === 'pending' ? 'is-active' : ''}`}
            onClick={() => switchTab('pending')}
          >
            Por exportar ({pendingItems.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterMode === 'exported'}
            className={`lib-seg-btn ${filterMode === 'exported' ? 'is-active' : ''}`}
            onClick={() => switchTab('exported')}
          >
            Ya exportadas ({exportedItems.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterMode === 'done'}
            className={`lib-seg-btn ${filterMode === 'done' ? 'is-active' : ''}`}
            onClick={() => switchTab('done')}
          >
            Ya en CSV ({doneItems.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filterMode === 'all'}
            className={`lib-seg-btn ${filterMode === 'all' ? 'is-active' : ''}`}
            onClick={() => switchTab('all')}
          >
            Todas ({activeItems.length})
          </button>
        </div>
      </div>

      {/* Barra de selección y exportación por lote (Por exportar / Ya exportadas) */}
      {filtered.length > 0 && (filterMode === 'pending' || filterMode === 'exported') && (
        <div className="todo-batch-toolbar">
          <div className="todo-batch-left">
            <button
              type="button"
              className="btn btn-sm"
              onClick={toggleSelectAllVisible}
            >
              {allVisibleSelected ? <CheckSquare size={14} /> : <Square size={14} />}
              <span>{allVisibleSelected ? 'Quitar selección' : `Seleccionar todas (${filtered.length})`}</span>
            </button>
            <span className="mono todo-batch-hint">
              {visibleSelected.length > 0
                ? `${visibleSelected.length} seleccionada(s)`
                : 'Sin selección · se usarán todas las visibles'}
            </span>
          </div>

          <div className="todo-batch-actions">
            {filterMode === 'pending' ? (
              <>
                <button
                  type="button"
                  className="ps5-cta-primary btn-compact"
                  onClick={() => exportToAi('copy')}
                >
                  <Bot size={15} aria-hidden="true" />
                  {visibleSelected.length > 0
                    ? `Copiar seleccionadas (${countTargets}) → Exportadas`
                    : `Copiar todas (${countTargets}) → Exportadas`}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => exportToAi('txt')}
                  title="Descargar archivo .txt listo para adjuntar a Gemini o Meta AI"
                >
                  <FileText size={14} aria-hidden="true" />
                  Descargar .txt ({countTargets})
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleRecopyExported}
                >
                  <Copy size={14} aria-hidden="true" />
                  Re-copiar ({countTargets})
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-teal"
                  onClick={handleMarkBatchDone}
                >
                  <Check size={14} aria-hidden="true" />
                  Marcar Ya en CSV ({countTargets})
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={handleReturnBatchPending}
                >
                  <RotateCcw size={14} aria-hidden="true" />
                  Devolver
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="console-empty-stage is-compact">
          <h2>
            {filterMode === 'exported'
              ? 'No hay ideas en Ya exportadas'
              : filterMode === 'done'
                ? 'Aún no hay ideas marcadas como Ya en CSV'
                : activeItems.length === 0
                  ? 'Tu buzón de ideas está vacío'
                  : 'No hay ideas pendientes con este filtro'}
          </h2>
          <p>
            {filterMode === 'exported'
              ? 'Cuando selecciones ideas en "Por exportar" y las copies o descargues para Gemini/Meta, aparecerán aquí.'
              : 'Cuando alguien te cuente un secreto o veas un clip, guárdalo arriba en segundos.'}
          </p>
        </div>
      ) : (
        <div className="todo-cards-list">
          <AnimatePresence mode="popLayout">
            {filtered.map((item) => {
              const st = normalizeTodoStatus(item.status);
              const isDone = st === 'done';
              const isExported = st === 'exported';
              const dateLabel = formatShortDate(item.createdAt);
              const exportedLabel = formatShortDateTime(item.exportedAt);
              const isEditing = editingId === item.id;
              const isSelected = selectedIds.has(item.id);
              const selectable = filterMode === 'pending' || filterMode === 'exported';

              return (
                <motion.article
                  key={item.id}
                  layout="position"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  className={`todo-item-card ${isSelected ? 'is-selected' : ''}`}
                  data-status={st}
                  data-done={isDone}
                >
                  <div className="todo-item-top">
                    <div className="todo-item-meta">
                      {selectable && (
                        <input
                          type="checkbox"
                          className="todo-select-checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectOne(item.id)}
                          aria-label={`Seleccionar idea "${item.title}"`}
                        />
                      )}

                      <span className="chip chip-violet">{item.tag || 'Por verificar'}</span>

                      {isDone ? (
                        <span className="chip chip-teal">Ya en CSV ✓</span>
                      ) : isExported ? (
                        <span className="chip chip-cyan">
                          Exportada{exportedLabel ? ` · ${exportedLabel}` : ''}
                        </span>
                      ) : (
                        <span className="chip chip-amber">Por exportar</span>
                      )}

                      {dateLabel && <span className="chip mono">{dateLabel}</span>}
                    </div>

                    <div className="todo-item-actions">
                      {!isDone && (
                        <button
                          type="button"
                          className="btn btn-sm btn-teal"
                          title="Marcar que ya la pasaste al CSV"
                          onClick={() => {
                            store.updateTodoItem(item.id, { status: 'done' });
                            onRefreshUi();
                            notify('Idea marcada como Ya en CSV ✓.', 'success');
                          }}
                        >
                          <Check size={13} aria-hidden="true" />
                          Ya en CSV
                        </button>
                      )}

                      {(isExported || isDone) && (
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          title="Devolver a Por exportar"
                          onClick={() => {
                            store.updateTodoItem(item.id, { status: 'pending' });
                            onRefreshUi();
                            notify('Devuelta a Por exportar.', 'info');
                          }}
                        >
                          <RotateCcw size={13} aria-hidden="true" />
                        </button>
                      )}

                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        title="Copiar solo esta idea"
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
                      </button>

                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        title="Editar idea"
                        onClick={() => (isEditing ? setEditingId(null) : startEdit(item))}
                      >
                        <Pencil size={13} aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        className="btn btn-sm btn-ghost"
                        title="Eliminar idea"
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
