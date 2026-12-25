import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Star,
  SkipForward,
  RotateCcw,
  ExternalLink,
  Copy,
  Crosshair,
  MapPin,
  KeyRound,
  Smartphone,
  X,
  AlertTriangle,
} from 'lucide-react';
import { MACRO_BY_ID, getPlatformMeta, isSafeHttpUrl } from '../config.js';
import {
  extractRelatedIds,
  extractSafeCodes,
  hasMissableWarning,
  parseNumberedSteps,
} from '../text-enhancers.js';
import { copyToClipboard } from '../utils/catalog.js';
import { resolveItemMapPoint } from '../utils/geocoder.js';
import { buildOpenGta6MapUrl } from '../utils/map-coords.js';
import { CoverArt } from './CoverArt.jsx';
import { PlatformIcon } from './PlatformIcon.jsx';

/**
 * Modal nativo <dialog> estilo Game Briefing con checklist de pasos sincronizado,
 * códigos copiables, enlaces relacionados, notas personales y Screen Wake Lock.
 */
export function BriefingModal({
  item,
  store,
  onClose,
  onOpenItem,
  onOpenMap,
  onToggleDone,
  onToggleFavorite,
  onToggleSkip,
  onRefreshUi,
  notify,
}) {
  const dialogRef = useRef(null);
  const noteTimerRef = useRef(null);
  const wakeLockRef = useRef(null);

  const [wakeActive, setWakeActive] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const supportsWakeLock = typeof navigator !== 'undefined' && 'wakeLock' in navigator;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (item) {
      setNoteDraft(store.getItemState(item.idKey).note || '');
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [item, store]);

  const releaseWakeLock = async () => {
    if (!wakeLockRef.current) return;
    try {
      await wakeLockRef.current.release();
    } catch {
      // noop
    }
    wakeLockRef.current = null;
    setWakeActive(false);
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    let pressedOutside = false;
    const isOutside = (e) => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    const onPointerDown = (e) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };
    const onCloseEvent = () => {
      releaseWakeLock();
      onClose();
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    dialog.addEventListener('close', onCloseEvent);

    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
      dialog.removeEventListener('close', onCloseEvent);
      clearTimeout(noteTimerRef.current);
      releaseWakeLock();
    };
  }, [onClose]);

  const toggleWakeLock = async () => {
    if (!supportsWakeLock) return;
    if (wakeLockRef.current) {
      await releaseWakeLock();
      return;
    }
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      sentinel.addEventListener('release', () => {
        wakeLockRef.current = null;
        setWakeActive(false);
      });
      wakeLockRef.current = sentinel;
      setWakeActive(true);
      notify('Pantalla mantenida encendida para jugar.', 'success');
    } catch {
      notify('El navegador no permitió activar Wake Lock.', 'error');
    }
  };

  if (!item) {
    return <dialog ref={dialogRef} className="tactical-dialog" closedby="any" />;
  }

  const state = store.getItemState(item.idKey);
  const macroMeta = MACRO_BY_ID[item.primaryMacro] || MACRO_BY_ID.por_revisar;
  const platformMeta = getPlatformMeta(item);
  const safeCodes = extractSafeCodes(item);
  const relatedItems = extractRelatedIds(item, store.itemsById);
  const isMissable = hasMissableWarning(item);
  const { preamble, steps } = parseNumberedSteps(item.pasosDetallados);
  const substepSet = store.getSubstepSet(item.idKey);
  const resolvedMapPoint = resolveItemMapPoint(item, state);
  const mapStyle = store.progress?.settings?.mapStyle === 'day' ? 'day' : 'night';
  const jeanBase = isSafeHttpUrl(store.progress.settings.jeanropkeUrl)
    ? store.progress.settings.jeanropkeUrl
    : 'https://jeanropke.github.io/GTAVIMap/';

  const commitNote = (text) => {
    clearTimeout(noteTimerRef.current);
    const currentSaved = store.getItemState(item.idKey).note || '';
    if (text !== currentSaved) {
      store.mutateItem(item.idKey, { note: text });
      onRefreshUi();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      id="detail-dialog"
      className="tactical-dialog briefing-dialog"
      closedby="any"
      aria-labelledby="detail-title"
    >
      {/* Banner visual superior del dossier */}
      <div className="briefing-hero-banner">
        <CoverArt item={item} eager />
        <div className="briefing-banner-top">
          <div className="briefing-badges-row">
            <span className="ribbon-id mono">#{item.id}</span>
            <span className="stage-station-badge" data-macro={item.primaryMacro}>
              <span>{macroMeta.icon}</span>
              <span className="mono">{macroMeta.freq} FM</span>
              <span>{macroMeta.label}</span>
            </span>
            {item.fechaNotaUsuario && (
              <span className="stage-date-pill mono">{item.fechaNotaUsuario}</span>
            )}
          </div>

          <div className="briefing-top-controls">
            {supportsWakeLock && (
              <button
                type="button"
                className={`btn btn-sm ${wakeActive ? 'btn-teal' : ''}`}
                aria-pressed={wakeActive}
                onClick={toggleWakeLock}
              >
                <Smartphone size={14} aria-hidden="true" />
                <span className="hide-sm">{wakeActive ? 'Pantalla activa' : 'Mantener pantalla'}</span>
              </button>
            )}
            <button
              type="button"
              className="sys-icon-btn"
              onClick={() => dialogRef.current?.close()}
              aria-label="Cerrar briefing"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="briefing-banner-title-wrap">
          <h1 id="detail-title" className="briefing-dialog-title">{item.cleanTitle}</h1>
          {item.sourceAttribution && (
            <span className="briefing-attribution mono">{item.sourceAttribution}</span>
          )}
        </div>
      </div>

      {/* Barra de acciones rápidas dentro del briefing */}
      <div className="briefing-action-strip">
        <button
          type="button"
          className={`btn btn-sm ${state.done ? 'btn-teal' : ''}`}
          aria-pressed={state.done}
          onClick={() => onToggleDone(item.idKey)}
        >
          <Check size={15} />
          {state.done ? 'Completada' : 'Marcar hecha'}
        </button>

        <button
          type="button"
          className={`btn btn-sm ${state.favorite ? 'btn-amber-active' : ''}`}
          aria-pressed={state.favorite}
          onClick={() => onToggleFavorite(item.idKey)}
        >
          <Star size={14} fill={state.favorite ? 'currentColor' : 'none'} />
          {state.favorite ? 'Favorita' : 'Favorita'}
        </button>

        <button
          type="button"
          className="btn btn-sm"
          aria-pressed={state.skipped}
          onClick={() => onToggleSkip(item.idKey)}
        >
          {state.skipped ? <RotateCcw size={14} /> : <SkipForward size={14} />}
          {state.skipped ? 'Restaurar' : 'Descartar'}
        </button>

        {item.hasSafeUrl && (
          <a
            href={item.linkOriginal}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-sm btn-primary"
          >
            <PlatformIcon kind={platformMeta.kind} size={14} />
            Abrir {platformMeta.label}
            <ExternalLink size={13} aria-hidden="true" />
          </a>
        )}
      </div>

      <div className="dialog-body briefing-body">
        {isMissable && (
          <div className="briefing-warning-box" role="note">
            <AlertTriangle size={16} aria-hidden="true" />
            <span>
              <strong>Atención — Posible actividad perdible:</strong> revisa el momento de la historia o requisitos antes de avanzar.
            </span>
          </div>
        )}

        {item.actividadPorHacer && (
          <section className="detail-section">
            <h2 className="detail-heading">Objetivo</h2>
            <p className="detail-paragraph">{item.actividadPorHacer}</p>
          </section>
        )}

        <section className="detail-section">
          <h2 className="detail-heading">
            <MapPin size={13} aria-hidden="true" /> Ubicación & GPS Leonida
          </h2>
          <div className="briefing-location-box">
            {item.ubicacionJeanropke && (
              <p className="detail-paragraph">{item.ubicacionJeanropke}</p>
            )}
            <p className="briefing-gps-status mono">
              {resolvedMapPoint
                ? resolvedMapPoint.source === 'manual'
                  ? `● Pin manual exacto: GX ${resolvedMapPoint.gx}, GY ${resolvedMapPoint.gy}`
                  : resolvedMapPoint.precision === 'spot'
                    ? `● Lugar detectado: ${resolvedMapPoint.label} (GX ${resolvedMapPoint.gx}, GY ${resolvedMapPoint.gy})`
                    : `◌ Zona aproximada: ${resolvedMapPoint.label}`
                : '○ Sin pin en mapa todavía'}
            </p>
            <div className="briefing-loc-actions">
              {resolvedMapPoint && (
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => onOpenMap?.(item.idKey, false)}
                >
                  <MapPin size={13} aria-hidden="true" /> Ver en GPS
                </button>
              )}
              <button
                type="button"
                className="btn btn-sm btn-teal"
                onClick={() => onOpenMap?.(item.idKey, true)}
              >
                <Crosshair size={13} aria-hidden="true" />{' '}
                {resolvedMapPoint ? 'Mover pin' : 'Fijar pin en GPS'}
              </button>
              {item.ubicacionJeanropke && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => copyToClipboard(item.ubicacionJeanropke, notify)}
                >
                  <Copy size={13} /> Copiar pista
                </button>
              )}
              {resolvedMapPoint && (
                <a
                  href={buildOpenGta6MapUrl(resolvedMapPoint.x, resolvedMapPoint.y, 4, mapStyle)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-sm"
                >
                  OpenMap ↗
                </a>
              )}
              <a
                href={jeanBase}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-sm"
              >
                Mapa JeanRopke ↗
              </a>
            </div>
          </div>
        </section>

        {(safeCodes.length > 0 || item.recompensaRequisito) && (
          <section className="detail-section">
            <h2 className="detail-heading">Recompensa / Requisitos / Códigos</h2>
            {safeCodes.length > 0 && (
              <div className="widget-codes-row">
                {safeCodes.map((code) => (
                  <button
                    key={code}
                    type="button"
                    className="widget-code-pill mono"
                    onClick={() => copyToClipboard(code, notify)}
                  >
                    <KeyRound size={13} />
                    <span>{code}</span>
                    <span className="code-copy-tag">COPIAR</span>
                  </button>
                ))}
              </div>
            )}
            {item.recompensaRequisito && (
              <p className="detail-paragraph">{item.recompensaRequisito}</p>
            )}
          </section>
        )}

        {steps.length > 0 && (
          <section className="detail-section">
            <h2 className="detail-heading">Pasos detallados (sub-checklist sincronizado)</h2>
            {preamble && <p className="briefing-preamble">{preamble}</p>}
            <ol className="briefing-steps-list">
              {steps.map((step, idx) => {
                if (step.num === null) {
                  return (
                    <li key={idx} className="briefing-step-plain">
                      {step.text}
                    </li>
                  );
                }
                const checked = substepSet.has(idx);
                return (
                  <li key={idx} className={`briefing-step-item ${checked ? 'is-checked' : ''}`}>
                    <label className="briefing-step-label">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          store.toggleSubstep(item.idKey, idx, e.target.checked);
                          onRefreshUi();
                        }}
                      />
                      <span className="step-num mono">{step.num}.</span>
                      <span className="step-text">{step.text}</span>
                    </label>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        {item.notasNoPerder && (
          <section className="detail-section">
            <h2 className="detail-heading">Notas importantes</h2>
            <p className="detail-paragraph">{item.notasNoPerder}</p>
          </section>
        )}

        {(item.infoRelacionados || relatedItems.length > 0) && (
          <section className="detail-section">
            <h2 className="detail-heading">Relacionados y duplicados</h2>
            {item.infoRelacionados && (
              <p className="detail-paragraph">{item.infoRelacionados}</p>
            )}
            {relatedItems.length > 0 && (
              <div className="related-chips-row">
                {relatedItems.map((rel) => (
                  <button
                    key={rel.idKey}
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onOpenItem(rel.idKey)}
                  >
                    #{rel.id} · {rel.cleanTitle}
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        <section className="detail-section">
          <label htmlFor="briefing-personal-note" className="detail-heading">
            Tu nota personal (sincronizada en progress.json)
          </label>
          <textarea
            id="briefing-personal-note"
            className="textarea"
            value={noteDraft}
            placeholder="Apunta coordenadas propias, si ya lo guardaste en el garaje, capítulo en el que vas..."
            onChange={(e) => {
              const val = e.target.value;
              setNoteDraft(val);
              clearTimeout(noteTimerRef.current);
              noteTimerRef.current = setTimeout(() => {
                store.mutateItem(item.idKey, { note: val });
                onRefreshUi();
              }, 700);
            }}
            onBlur={() => commitNote(noteDraft)}
          />
        </section>

        <div className="briefing-tech-meta mono">
          <span>Plataforma: {item.plataforma}</span>
          <span>Categoría CSV: {item.categoria}</span>
          <span>Acceso: {item.estadoAcceso || 'sin especificar'}</span>
          {!item.hasSafeUrl && item.linkOriginal && <span>Ref: {item.linkOriginal}</span>}
        </div>
      </div>

      <div className="dialog-footer">
        <button type="button" className="btn" onClick={() => dialogRef.current?.close()}>
          Cerrar
        </button>
      </div>
    </dialog>
  );
}
