import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  LayoutGrid,
  List,
  SlidersHorizontal,
  Search,
  ExternalLink,
  Star,
  Check,
  CheckSquare,
  Disc3,
  X,
} from 'lucide-react';
import { MACRO_BY_ID, MACRO_CATEGORIES, getPlatformMeta, isSafeHttpUrl } from '../config.js';
import { extractSafeCodes, hasMissableWarning } from '../text-enhancers.js';
import { STATUS_TABS } from '../utils/catalog.js';
import { CoverArt } from './CoverArt.jsx';
import { PlatformIcon } from './PlatformIcon.jsx';

/**
 * Vista completa de Biblioteca (Grid cinemático y Lista rápida) con animaciones de layout,
 * acceso directo al link en cada tarjeta y barra de acciones en lote.
 */
export function LibraryView({
  store,
  entries,
  statusCounts,
  macroCounts,
  onSelectStatusTab,
  onSelectMacro,
  onSetSearch,
  onOpenFilters,
  onOpenWheel,
  onToggleBatchMode,
  onToggleBatchSelect,
  onSelectVisibleBatch,
  onApplyBatchPatch,
  onClearBatch,
  onToggleDone,
  onToggleFavorite,
  onOpenBriefing,
  onClearFilters,
}) {
  const [viewKind, setViewKind] = useState('grid'); // 'grid' | 'list'
  const batchActive = store.filters.batchMode || store.selectedIds.size > 0;
  const jeanUrl = isSafeHttpUrl(store.progress.settings.jeanropkeUrl)
    ? store.progress.settings.jeanropkeUrl
    : 'https://jeanropke.github.io/GTAVIMap/';

  const hasExtraFilters =
    store.filters.macro !== 'all' ||
    Boolean(store.filters.search.trim()) ||
    store.filters.platform !== 'all' ||
    store.filters.category !== 'all' ||
    store.filters.access !== 'all';

  return (
    <section className="library-view" aria-label="Biblioteca de actividades">
      {/* Sub-tabs de estado + Link JeanRopke */}
      <div className="library-top-row">
        <div className="whisper-tabs" role="tablist" aria-label="Estado de actividades">
          {STATUS_TABS.map((tab) => {
            const active = store.filters.statusTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`whisper-tab ${active ? 'is-active' : ''}`}
                onClick={() => onSelectStatusTab(tab.id)}
              >
                <span>{tab.label}</span>
                <span className="whisper-count mono">{statusCounts[tab.id] || 0}</span>
                {active && (
                  <motion.span
                    layoutId="library-tab-bar"
                    className="whisper-underline"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
              </button>
            );
          })}
        </div>

        <a
          href={jeanUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="ps5-cta-glass btn-compact hide-sm"
        >
          🗺️ Mapa JeanRopke ↗
        </a>
      </div>

      {/* Sintonizador de estaciones FM (Macro-categorías) */}
      <div className="station-tuner-strip" role="group" aria-label="Estaciones por categoría">
        {MACRO_CATEGORIES.map((macro) => {
          const active = store.filters.macro === macro.id;
          return (
            <button
              key={macro.id}
              type="button"
              className={`station-chip ${active ? 'is-active' : ''}`}
              data-macro={macro.id}
              aria-pressed={active}
              onClick={() => onSelectMacro(macro.id)}
            >
              <span aria-hidden="true">{macro.icon}</span>
              <span className="mono station-chip-freq hide-sm">{macro.freq}</span>
              <span>{macro.label}</span>
              <span className="station-chip-count mono">{macroCounts[macro.id] || 0}</span>
            </button>
          );
        })}
      </div>

      {/* Barra de búsqueda + Modos Grid/Lista + Filtros + Lote */}
      <div className="library-command-bar">
        <div className="lib-search-box">
          <Search size={15} className="lib-search-icon" aria-hidden="true" />
          <input
            type="search"
            className="lib-search-input"
            value={store.filters.search}
            onChange={(e) => onSetSearch(e.target.value)}
            placeholder="Buscar misión, #ID, código, zona JeanRopke..."
            aria-label="Buscar en catálogo"
          />
          {store.filters.search && (
            <button
              type="button"
              className="lib-search-clear"
              onClick={() => onSetSearch('')}
              aria-label="Limpiar búsqueda"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="lib-controls-group">
          <div className="lib-segmented" role="group" aria-label="Formato de biblioteca">
            <button
              type="button"
              className={`lib-seg-btn ${viewKind === 'grid' ? 'is-active' : ''}`}
              onClick={() => setViewKind('grid')}
              aria-pressed={viewKind === 'grid'}
            >
              <LayoutGrid size={14} aria-hidden="true" />
              <span>Grid</span>
            </button>
            <button
              type="button"
              className={`lib-seg-btn ${viewKind === 'list' ? 'is-active' : ''}`}
              onClick={() => setViewKind('list')}
              aria-pressed={viewKind === 'list'}
            >
              <List size={14} aria-hidden="true" />
              <span>Lista</span>
            </button>
          </div>

          <button
            type="button"
            className={`ps5-cta-glass btn-compact ${store.filters.batchMode ? 'is-highlight' : ''}`}
            onClick={onToggleBatchMode}
            aria-pressed={store.filters.batchMode}
            title="Activar selección múltiple en lote"
          >
            <CheckSquare size={14} aria-hidden="true" />
            <span className="hide-sm">Lote</span>
          </button>

          <button type="button" className="ps5-cta-glass btn-compact" onClick={onOpenWheel}>
            <Disc3 size={14} className="station-disc-icon" aria-hidden="true" />
            <span>Rueda</span>
          </button>

          <button type="button" className="ps5-cta-glass btn-compact" onClick={onOpenFilters}>
            <SlidersHorizontal size={14} aria-hidden="true" />
            <span>Filtros</span>
          </button>

          {hasExtraFilters && (
            <button type="button" className="ps5-cta-glass btn-compact" onClick={onClearFilters}>
              Limpiar
            </button>
          )}
        </div>
      </div>

      <div className="lib-meta-line mono">
        <span>{entries.length} {entries.length === 1 ? 'actividad' : 'actividades'}</span>
        {store.filters.batchMode && <span className="meta-batch-tip">Modo selección en lote activo</span>}
      </div>

      {/* Resultados vacíos o Grid/Lista con motion layout */}
      {entries.length === 0 ? (
        <div className="console-empty-stage is-compact">
          <h2>No hay actividades con estos filtros</h2>
          <p>Ajusta tu búsqueda, estado o categoría.</p>
          <button type="button" className="ps5-cta-primary" onClick={onClearFilters}>
            Restablecer filtros
          </button>
        </div>
      ) : viewKind === 'list' ? (
        <div className="lib-list-stack">
          <AnimatePresence mode="popLayout">
            {entries.map(({ item, state }) => {
              const macroMeta = MACRO_BY_ID[item.primaryMacro] || MACRO_BY_ID.por_revisar;
              const platformMeta = getPlatformMeta(item);
              const codes = extractSafeCodes(item);
              const selected = store.selectedIds.has(item.idKey);

              return (
                <motion.article
                  key={item.idKey}
                  layout="position"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.97 }}
                  transition={{ duration: 0.18 }}
                  className={`lib-list-row ${selected ? 'is-selected' : ''}`}
                  data-done={state.done}
                  data-skipped={state.skipped}
                  onClick={() => {
                    if (store.filters.batchMode) onToggleBatchSelect(item.idKey);
                    else onOpenBriefing(item.idKey);
                  }}
                >
                  {store.filters.batchMode && (
                    <input
                      type="checkbox"
                      className="batch-checkbox"
                      checked={selected}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => onToggleBatchSelect(item.idKey)}
                      aria-label={`Seleccionar actividad #${item.id}`}
                    />
                  )}
                  <span className="lib-row-id mono">#{item.id}</span>
                  <div className="lib-row-main">
                    <div className="lib-row-title">{item.cleanTitle}</div>
                    <div className="lib-row-sub">
                      <span className="lib-macro-dot" data-macro={item.primaryMacro}>
                        {macroMeta.icon} {macroMeta.label}
                      </span>
                      {item.ubicacionJeanropke && (
                        <span className="lib-row-loc">📍 {item.ubicacionJeanropke}</span>
                      )}
                      {codes[0] && <span className="lib-code-tag mono">🔑 {codes[0]}</span>}
                    </div>
                  </div>
                  <div className="lib-row-actions">
                    {item.hasSafeUrl && (
                      <a
                        href={item.linkOriginal}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="tile-link-btn"
                        data-platform={platformMeta.kind}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <PlatformIcon kind={platformMeta.kind} size={12} />
                        <span className="tile-link-label">{platformMeta.label}</span>
                        <ExternalLink size={11} aria-hidden="true" />
                      </a>
                    )}
                    <button
                      type="button"
                      className={`tile-micro-btn is-fav ${state.favorite ? 'is-active' : ''}`}
                      aria-pressed={state.favorite}
                      aria-label="Favorita"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleFavorite(item.idKey);
                      }}
                    >
                      <Star size={13} fill={state.favorite ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      className={`tile-micro-btn is-done ${state.done ? 'is-active' : ''}`}
                      aria-pressed={state.done}
                      aria-label="Hecha"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleDone(item.idKey);
                      }}
                    >
                      <Check size={14} strokeWidth={2.5} />
                    </button>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      ) : (
        <div className="lib-cards-grid">
          <AnimatePresence mode="popLayout">
            {entries.map(({ item, state }) => {
              const macroMeta = MACRO_BY_ID[item.primaryMacro] || MACRO_BY_ID.por_revisar;
              const platformMeta = getPlatformMeta(item);
              const codes = extractSafeCodes(item);
              const missable = hasMissableWarning(item);
              const selected = store.selectedIds.has(item.idKey);

              return (
                <motion.article
                  key={item.idKey}
                  layout="position"
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                  className={`game-tile-card ${selected ? 'is-selected' : ''}`}
                  data-macro={item.primaryMacro}
                  data-done={state.done}
                  data-skipped={state.skipped}
                  onPointerMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
                    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
                  }}
                  onClick={() => {
                    if (store.filters.batchMode) onToggleBatchSelect(item.idKey);
                    else onOpenBriefing(item.idKey);
                  }}
                >
                  <div className="game-tile-cover">
                    <CoverArt item={item} />

                    <div className="game-tile-overlay-top">
                      {store.filters.batchMode ? (
                        <input
                          type="checkbox"
                          className="batch-checkbox"
                          checked={selected}
                          onClick={(e) => e.stopPropagation()}
                          onChange={() => onToggleBatchSelect(item.idKey)}
                          aria-label={`Seleccionar actividad #${item.id}`}
                        />
                      ) : (
                        <span className="ribbon-id mono">#{item.id}</span>
                      )}

                      <div className="ribbon-flags">
                        {state.favorite && <span className="flag-dot is-fav" title="Favorita">★</span>}
                        {state.done && <span className="flag-dot is-done" title="Completada">✓</span>}
                        {missable && <span className="flag-dot is-warn" title="Perdible">⚠</span>}
                        {codes.length > 0 && (
                          <span className="flag-dot is-code" title={`Código ${codes[0]}`}>🔑</span>
                        )}
                      </div>
                    </div>

                    <div className="game-tile-overlay-bottom">
                      <span className="cover-genre-tag">
                        {macroMeta.icon} {macroMeta.label}
                      </span>
                      {item.ubicacionJeanropke && (
                        <span title={item.ubicacionJeanropke} aria-label="Tiene ubicación en mapa">
                          📍
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="game-tile-body">
                    <div className="game-tile-copy">
                      <h3 className="game-tile-title">{item.cleanTitle}</h3>
                      {item.actividadPorHacer && (
                        <p className="game-tile-snippet hide-sm">{item.actividadPorHacer}</p>
                      )}
                    </div>

                    <div className="game-tile-footer">
                      {item.hasSafeUrl ? (
                        <a
                          href={item.linkOriginal}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="tile-link-btn"
                          data-platform={platformMeta.kind}
                          title={`Abrir enlace original (${platformMeta.host || platformMeta.label})`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <PlatformIcon kind={platformMeta.kind} size={11} />
                          <span className="tile-link-label">{platformMeta.label} ↗</span>
                        </a>
                      ) : (
                        <span className="tile-note-muted mono">Solo nota</span>
                      )}

                      <div className="tile-quick-actions">
                        <button
                          type="button"
                          className={`tile-micro-btn is-fav ${state.favorite ? 'is-active' : ''}`}
                          aria-pressed={state.favorite}
                          aria-label={state.favorite ? 'Quitar favorita' : 'Marcar favorita'}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavorite(item.idKey);
                          }}
                        >
                          <Star size={13} fill={state.favorite ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          className={`tile-micro-btn is-done ${state.done ? 'is-active' : ''}`}
                          aria-pressed={state.done}
                          aria-label={state.done ? 'Marcar pendiente' : 'Marcar hecha'}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleDone(item.idKey);
                          }}
                        >
                          <Check size={14} strokeWidth={2.5} />
                        </button>
                      </div>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Barra flotante de acciones en lote */}
      <AnimatePresence>
        {batchActive && (
          <motion.div
            className="batch-bar"
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          >
            <span className="mono batch-counter">{store.selectedIds.size} seleccionadas</span>
            <div className="batch-actions">
              <button type="button" className="btn btn-sm" onClick={() => onSelectVisibleBatch(entries)}>
                Sel. visibles
              </button>
              <button
                type="button"
                className="btn btn-sm btn-teal"
                onClick={() => onApplyBatchPatch({ done: true }, 'hechas')}
              >
                Hechas
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onApplyBatchPatch({ favorite: true }, 'favoritas')}
              >
                Favoritas
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onApplyBatchPatch({ skipped: true }, 'descartadas')}
              >
                Descartar
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onApplyBatchPatch({ done: false, skipped: false }, 'pendientes')}
              >
                Pendientes
              </button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={onClearBatch}>
                Cancelar
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
