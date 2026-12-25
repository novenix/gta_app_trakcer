import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Play,
  Check,
  Star,
  SkipForward,
  RotateCcw,
  ExternalLink,
  MapPin,
  KeyRound,
  Gift,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Disc3,
  Copy,
} from 'lucide-react';
import { MACRO_BY_ID, getPlatformMeta, isSafeHttpUrl } from '../config.js';
import { extractSafeCodes, hasMissableWarning, parseNumberedSteps } from '../text-enhancers.js';
import { STATUS_TABS, copyToClipboard } from '../utils/catalog.js';
import { resolveItemMapPoint } from '../utils/geocoder.js';
import { CoverArt } from './CoverArt.jsx';
import { PlatformIcon } from './PlatformIcon.jsx';

/**
 * Vista principal estilo PS5 Home / GTA VI Launcher:
 * 1) Cinta superior de carátulas flotantes (navegable con clic o flechas ← →).
 * 2) Escenario abierto full-bleed con títulos display, botón ▶ Briefing, acceso directo al link y widgets HUD.
 */
export function ConsoleShowcase({
  store,
  entries,
  statusCounts,
  activeItemEntry,
  onSelectItem,
  onOpenBriefing,
  onOpenMap,
  onToggleDone,
  onToggleFavorite,
  onToggleSkip,
  onSelectStatusTab,
  onOpenWheel,
  onClearFilters,
  notify,
}) {
  const ribbonRef = useRef(null);

  // Centrar automáticamente el tile activo en el carrusel PS5
  useEffect(() => {
    if (!activeItemEntry || !ribbonRef.current) return;
    const tileEl = ribbonRef.current.querySelector(`[data-tile-id="${activeItemEntry.item.idKey}"]`);
    tileEl?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
  }, [activeItemEntry?.item?.idKey]);

  const stepActive = (delta) => {
    if (entries.length === 0) return;
    const idx = entries.findIndex((e) => e.item.idKey === activeItemEntry?.item?.idKey);
    const nextIdx = idx === -1 ? 0 : (idx + delta + entries.length) % entries.length;
    onSelectItem(entries[nextIdx].item.idKey);
  };

  if (entries.length === 0 || !activeItemEntry) {
    return (
      <section className="console-showcase">
        <StatusWhisperBar
          activeMacro={store.filters.macro}
          statusTab={store.filters.statusTab}
          statusCounts={statusCounts}
          onSelectStatusTab={onSelectStatusTab}
          onOpenWheel={onOpenWheel}
        />
        <div className="console-empty-stage">
          <h2>Sin misiones en esta frecuencia</h2>
          <p>Cambia de estación en la Rueda GTA o limpia los filtros activos.</p>
          <div className="empty-actions">
            <button type="button" className="ps5-cta-primary" onClick={onOpenWheel}>
              <Disc3 size={16} aria-hidden="true" />
              Abrir Rueda GTA
            </button>
            <button type="button" className="ps5-cta-glass" onClick={onClearFilters}>
              Mostrar todas
            </button>
          </div>
        </div>
      </section>
    );
  }

  const { item, state } = activeItemEntry;
  const macroMeta = MACRO_BY_ID[item.primaryMacro] || MACRO_BY_ID.por_revisar;
  const platformMeta = getPlatformMeta(item);
  const safeCodes = extractSafeCodes(item);
  const isMissable = hasMissableWarning(item);
  const parsedSteps = parseNumberedSteps(item.pasosDetallados);
  const totalSteps = parsedSteps.steps.filter((s) => s.num !== null).length;
  const checkedSteps = state.steps.length;
  const resolvedMapPoint = resolveItemMapPoint(item, state);
  const jeanBase = isSafeHttpUrl(store.progress.settings.jeanropkeUrl)
    ? store.progress.settings.jeanropkeUrl
    : 'https://jeanropke.github.io/GTAVIMap/';

  return (
    <section className="console-showcase" aria-label="Consola de misiones Leonida">
      {/* Sub-tabs minimalistas tipo PS5 Media/Games + acceso rápido a Rueda GTA */}
      <StatusWhisperBar
        activeMacro={store.filters.macro}
        statusTab={store.filters.statusTab}
        statusCounts={statusCounts}
        onSelectStatusTab={onSelectStatusTab}
        onOpenWheel={onOpenWheel}
      />

      {/* CINTA PS5 DE CARÁTULAS HORIZONTALES */}
      <div className="ps5-ribbon-shell">
        <button
          type="button"
          className="ribbon-arrow-btn ribbon-prev hide-sm"
          onClick={() => stepActive(-1)}
          aria-label="Misión anterior"
        >
          <ChevronLeft size={18} />
        </button>

        <div ref={ribbonRef} className="ps5-ribbon" role="listbox" aria-label="Carrusel de misiones">
          {entries.map((entry) => {
            const tileItem = entry.item;
            const tileState = entry.state;
            const tileActive = tileItem.idKey === item.idKey;
            const tilePlatform = getPlatformMeta(tileItem);
            const tileMissable = hasMissableWarning(tileItem);

            return (
              <motion.div
                key={tileItem.idKey}
                data-tile-id={tileItem.idKey}
                className={`ps5-ribbon-card ${tileActive ? 'is-active' : ''}`}
                data-done={tileState.done}
                data-skipped={tileState.skipped}
                animate={{
                  scale: tileActive ? 1.07 : 0.96,
                  opacity: tileActive ? 1 : 0.76,
                }}
                whileHover={{ opacity: 1, scale: tileActive ? 1.08 : 1.01 }}
                transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                role="option"
                aria-selected={tileActive}
                tabIndex={0}
                onClick={() => {
                  if (tileActive) {
                    onOpenBriefing(tileItem.idKey);
                  } else {
                    onSelectItem(tileItem.idKey);
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (tileActive) onOpenBriefing(tileItem.idKey);
                    else onSelectItem(tileItem.idKey);
                  }
                }}
              >
                <div className="ribbon-card-art">
                  <CoverArt item={tileItem} compact />

                  <div className="ribbon-card-overlay-top">
                    <span className="ribbon-id mono">#{tileItem.id}</span>
                    <div className="ribbon-flags">
                      {tileState.favorite && <span className="flag-dot is-fav" title="Favorita">★</span>}
                      {tileState.done && <span className="flag-dot is-done" title="Completada">✓</span>}
                      {tileMissable && <span className="flag-dot is-warn" title="Perdible">!</span>}
                      {tileItem.hasSafeUrl && (
                        <a
                          href={tileItem.linkOriginal}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ribbon-ext-chip"
                          data-platform={tilePlatform.kind}
                          title={`Abrir en ${tilePlatform.label}`}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <PlatformIcon kind={tilePlatform.kind} size={11} />
                          <span>↗</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                <div className="ribbon-card-caption">
                  <span className="ribbon-card-title">{tileItem.cleanTitle}</span>
                </div>
              </motion.div>
            );
          })}
        </div>

        <button
          type="button"
          className="ribbon-arrow-btn ribbon-next hide-sm"
          onClick={() => stepActive(1)}
          aria-label="Siguiente misión"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      {/* ESCENARIO ABIERTO FULL-BLEED ESTILO PS5 / GTA VI */}
      <AnimatePresence mode="wait">
        <motion.div
          key={item.idKey}
          className="ps5-open-stage"
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        >
          {/* Columna izquierda: Título monumental, descripción y acciones */}
          <div className="stage-hero-col">
            <div className="stage-eyebrow">
              <span className="stage-station-badge" data-macro={item.primaryMacro}>
                <span aria-hidden="true">{macroMeta.icon}</span>
                <span className="mono">{macroMeta.freq} FM</span>
                <span>{macroMeta.station}</span>
              </span>
              <span className="stage-id-pill mono">#{item.id}</span>
              {item.fechaNotaUsuario && (
                <span className="stage-date-pill mono">{item.fechaNotaUsuario}</span>
              )}
              {state.done && <span className="stage-status-chip is-done">✓ Completada</span>}
              {state.favorite && <span className="stage-status-chip is-fav">★ Favorita</span>}
              {isMissable && <span className="stage-status-chip is-warn">⚠ Perdible</span>}
              {item.needsReview && <span className="stage-status-chip is-warn">🔍 Por revisar</span>}
            </div>

            <h1 className="stage-display-title">{item.cleanTitle}</h1>

            <p className="stage-summary">
              {item.actividadPorHacer ||
                'Sin resumen registrado todavía. Abre el briefing completo para ver detalles y notas.'}
            </p>

            {/* Barra de acciones estilo PS5 Play + Link Directo */}
            <div className="stage-cta-row">
              <motion.button
                type="button"
                className="ps5-cta-primary"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => onOpenBriefing(item.idKey)}
              >
                <Play size={16} fill="currentColor" aria-hidden="true" />
                Abrir Briefing
              </motion.button>

              {item.hasSafeUrl && (
                <motion.a
                  href={item.linkOriginal}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ps5-cta-source"
                  data-platform={platformMeta.kind}
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.97 }}
                >
                  <PlatformIcon kind={platformMeta.kind} size={15} />
                  <span>{platformMeta.label}</span>
                  <ExternalLink size={13} aria-hidden="true" />
                </motion.a>
              )}

              <div className="stage-quick-circles">
                <motion.button
                  type="button"
                  className={`ps5-circle-btn is-done ${state.done ? 'is-active' : ''}`}
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.9 }}
                  aria-pressed={state.done}
                  title={state.done ? 'Marcar como pendiente' : 'Marcar como hecha'}
                  onClick={() => onToggleDone(item.idKey)}
                >
                  <Check size={17} strokeWidth={2.6} />
                </motion.button>

                <motion.button
                  type="button"
                  className={`ps5-circle-btn is-fav ${state.favorite ? 'is-active' : ''}`}
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.9 }}
                  aria-pressed={state.favorite}
                  title={state.favorite ? 'Quitar favorita' : 'Marcar favorita'}
                  onClick={() => onToggleFavorite(item.idKey)}
                >
                  <Star size={16} fill={state.favorite ? 'currentColor' : 'none'} />
                </motion.button>

                <motion.button
                  type="button"
                  className={`ps5-circle-btn ${state.skipped ? 'is-active' : ''}`}
                  whileHover={{ scale: 1.08 }}
                  whileTap={{ scale: 0.9 }}
                  aria-pressed={state.skipped}
                  title={state.skipped ? 'Restaurar actividad' : 'Descartar actividad'}
                  onClick={() => onToggleSkip(item.idKey)}
                >
                  {state.skipped ? <RotateCcw size={15} /> : <SkipForward size={15} />}
                </motion.button>
              </div>
            </div>
          </div>

          {/* Columna derecha: PS5 Activity Cards translúcidas */}
          <div className="stage-widgets-col">
            {(item.ubicacionJeanropke || resolvedMapPoint) && (
              <div className="ps5-glass-widget">
                <div className="widget-head">
                  <span className="widget-label mono">
                    <MapPin size={13} aria-hidden="true" /> UBICACIÓN & GPS
                  </span>
                  <div className="widget-head-links">
                    <button
                      type="button"
                      className="widget-link-mini widget-gps-btn"
                      onClick={() => onOpenMap?.(item.idKey, !resolvedMapPoint)}
                    >
                      {resolvedMapPoint ? 'Ver en GPS' : 'Fijar pin'}
                    </button>
                    <a
                      href={jeanBase}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="widget-link-mini"
                    >
                      JeanRopke ↗
                    </a>
                  </div>
                </div>
                {item.ubicacionJeanropke ? (
                  <button
                    type="button"
                    className="widget-copy-value"
                    onClick={() => copyToClipboard(item.ubicacionJeanropke, notify)}
                    title="Tocar para copiar ubicación"
                  >
                    <span>{item.ubicacionJeanropke}</span>
                    <Copy size={13} className="copy-hint-icon" aria-hidden="true" />
                  </button>
                ) : (
                  <span className="widget-muted-sub">
                    Pin manual fijado (GX {resolvedMapPoint.gx}, GY {resolvedMapPoint.gy})
                  </span>
                )}
              </div>
            )}

            {(safeCodes.length > 0 || item.recompensaRequisito) && (
              <div className="ps5-glass-widget">
                {safeCodes.length > 0 && (
                  <div className="widget-codes-row">
                    {safeCodes.map((code) => (
                      <button
                        key={code}
                        type="button"
                        className="widget-code-pill mono"
                        onClick={() => copyToClipboard(code, notify)}
                      >
                        <KeyRound size={13} aria-hidden="true" />
                        <span>{code}</span>
                        <span className="code-copy-tag">COPIAR</span>
                      </button>
                    ))}
                  </div>
                )}
                {item.recompensaRequisito && (
                  <div className="widget-reward-copy">
                    <Gift size={14} className="reward-icon" aria-hidden="true" />
                    <span>{item.recompensaRequisito}</span>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              className="ps5-glass-widget is-interactive"
              onClick={() => onOpenBriefing(item.idKey)}
            >
              <div className="widget-head">
                <span className="widget-label mono">
                  <CheckSquare size={13} aria-hidden="true" /> PASOS & NOTAS
                </span>
                <span className="mono widget-counter">
                  {totalSteps > 0 ? `${checkedSteps}/${totalSteps}` : 'Ver dossier →'}
                </span>
              </div>
              {totalSteps > 0 ? (
                <div className="widget-steps-bar">
                  <motion.div
                    className="widget-steps-fill"
                    initial={false}
                    animate={{ width: `${Math.round((checkedSteps / totalSteps) * 100)}%` }}
                    transition={{ type: 'spring', stiffness: 280, damping: 24 }}
                  />
                </div>
              ) : (
                <span className="widget-muted-sub">
                  {state.note ? '📝 Tienes nota personal guardada' : 'Abrir notas, links y relacionados'}
                </span>
              )}
            </button>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Leyenda sutil tipo DualSense en desktop */}
      <div className="dualsense-legend hide-sm mono" aria-hidden="true">
        <span><kbd>←</kbd><kbd>→</kbd> Cambiar misión</span>
        <span><kbd>Enter</kbd> Briefing</span>
        <span><kbd>R</kbd> Rueda GTA</span>
        <span><kbd>/</kbd> Buscar y filtros</span>
      </div>
    </section>
  );
}

function StatusWhisperBar({ activeMacro, statusTab, statusCounts, onSelectStatusTab, onOpenWheel }) {
  const macroMeta = MACRO_BY_ID[activeMacro] || MACRO_BY_ID.all;
  return (
    <div className="whisper-row">
      <div className="whisper-tabs" role="tablist" aria-label="Filtro de estado">
        {STATUS_TABS.map((tab) => {
          const active = statusTab === tab.id;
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
                  layoutId="console-tab-bar"
                  className="whisper-underline"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                />
              )}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        className="whisper-wheel-pill"
        data-macro={macroMeta.id}
        onClick={onOpenWheel}
      >
        <Disc3 size={14} className="station-disc-icon" aria-hidden="true" />
        <span>Rueda: {macroMeta.label}</span>
      </button>
    </div>
  );
}
