import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Search, X, Disc3 } from 'lucide-react';
import { MACRO_CATEGORIES } from '../config.js';
import { STATUS_TABS } from '../utils/catalog.js';

/**
 * Panel translúcido estilo PS5 Control Center para búsqueda rápida (⌘K / /)
 * y filtros avanzados sin ensuciar la pantalla principal de consola.
 */
export function ControlCenterSheet({
  open,
  store,
  resultCount,
  platforms,
  categories,
  onPatchFilter,
  onClearFilters,
  onOpenWheel,
  onClose,
}) {
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      const id = setTimeout(() => inputRef.current?.focus(), 60);
      return () => clearTimeout(id);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const { filters } = store;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="cc-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Centro de Control y Búsqueda"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            className="cc-panel"
            initial={{ y: -24, scale: 0.97, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={{ y: -18, scale: 0.97, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 380, damping: 30 }}
          >
            <div className="cc-header">
              <div className="cc-search-row">
                <Search size={17} className="cc-search-icon" aria-hidden="true" />
                <input
                  ref={inputRef}
                  type="search"
                  className="cc-search-input"
                  value={filters.search}
                  onChange={(e) => onPatchFilter({ search: e.target.value })}
                  placeholder="Buscar por título, #ID, código de caja fuerte o pista JeanRopke..."
                />
                <button
                  type="button"
                  className="sys-icon-btn"
                  onClick={onClose}
                  aria-label="Cerrar centro de control"
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            <div className="cc-body">
              <div className="cc-block">
                <span className="cc-label mono">ESTADO</span>
                <div className="cc-pills-wrap">
                  {STATUS_TABS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      className={`cc-pill ${filters.statusTab === t.id ? 'is-active' : ''}`}
                      onClick={() => onPatchFilter({ statusTab: t.id })}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="cc-block">
                <div className="cc-block-head">
                  <span className="cc-label mono">ESTACIÓN / CATEGORÍA</span>
                  <button
                    type="button"
                    className="cc-mini-action"
                    onClick={() => {
                      onClose();
                      onOpenWheel();
                    }}
                  >
                    <Disc3 size={13} aria-hidden="true" />
                    Abrir Rueda GTA
                  </button>
                </div>
                <div className="cc-pills-wrap">
                  {MACRO_CATEGORIES.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`cc-pill ${filters.macro === m.id ? 'is-active' : ''}`}
                      onClick={() => onPatchFilter({ macro: m.id })}
                    >
                      <span>{m.icon}</span>
                      <span>{m.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="cc-selects-grid">
                <label className="cc-select-field">
                  <span className="cc-label mono">PLATAFORMA</span>
                  <select
                    className="select"
                    value={filters.platform}
                    onChange={(e) => onPatchFilter({ platform: e.target.value })}
                  >
                    <option value="all">Todas</option>
                    {platforms.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </label>

                <label className="cc-select-field">
                  <span className="cc-label mono">SUB-CATEGORÍA EXACTA</span>
                  <select
                    className="select"
                    value={filters.category}
                    onChange={(e) => onPatchFilter({ category: e.target.value })}
                  >
                    <option value="all">Todas</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </label>

                <label className="cc-select-field">
                  <span className="cc-label mono">ACCESO</span>
                  <select
                    className="select"
                    value={filters.access}
                    onChange={(e) => onPatchFilter({ access: e.target.value })}
                  >
                    <option value="all">Todos</option>
                    <option value="complete">Solo completos</option>
                    <option value="partial">Parciales</option>
                    <option value="manual">Por revisar / No carga</option>
                  </select>
                </label>

                <label className="cc-select-field">
                  <span className="cc-label mono">ORDEN</span>
                  <select
                    className="select"
                    value={filters.sortBy}
                    onChange={(e) => onPatchFilter({ sortBy: e.target.value })}
                  >
                    <option value="id-asc">ID ascendente</option>
                    <option value="id-desc">ID descendente</option>
                    <option value="date-desc">Más recientes (DD/MM)</option>
                    <option value="fav-first">Favoritas primero</option>
                  </select>
                </label>
              </div>

              <div className="cc-toggles-row">
                <label className="switch-chip">
                  <input
                    type="checkbox"
                    checked={Boolean(filters.hideHumor)}
                    onChange={(e) => onPatchFilter({ hideHumor: e.target.checked })}
                  />
                  <span>Ocultar humor</span>
                </label>

                <label className="switch-chip">
                  <input
                    type="checkbox"
                    checked={Boolean(filters.batchMode)}
                    onChange={(e) => {
                      if (!e.target.checked) store.selectedIds.clear();
                      onPatchFilter({ batchMode: e.target.checked });
                    }}
                  />
                  <span>Selección en lote</span>
                </label>
              </div>
            </div>

            <div className="cc-footer">
              <button type="button" className="btn btn-ghost" onClick={onClearFilters}>
                Limpiar filtros
              </button>
              <button type="button" className="ps5-cta-primary" onClick={onClose}>
                Ver {resultCount} {resultCount === 1 ? 'misión' : 'misiones'}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
