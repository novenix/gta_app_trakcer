import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { MACRO_CATEGORIES } from '../config.js';

const WHEEL_ACCENTS = {
  all: '#00e5ff',
  vehiculos: '#38bdf8',
  armas_mejoras: '#ff2e88',
  robos_dinero: '#ffb703',
  secretos: '#b565ff',
  mundo_estilo: '#2dd4bf',
  humor: '#fb923c',
  por_revisar: '#94a3b8',
};

/**
 * Selector radial interactivo inspirado en la Rueda de Radio / Armas de GTA VI.
 * Sigue la posición del puntero con arco giratorio spring y permite elegir estación por clic o teclado (1-8).
 */
export function GtaRadioWheel({ open, activeMacro, macroCounts, onSelectMacro, onClose }) {
  const wheelRef = useRef(null);
  const initialIdx = Math.max(
    0,
    MACRO_CATEGORIES.findIndex((m) => m.id === activeMacro),
  );
  const [hoveredIdx, setHoveredIdx] = useState(initialIdx);

  useEffect(() => {
    if (!open) return;
    const idx = Math.max(
      0,
      MACRO_CATEGORIES.findIndex((m) => m.id === activeMacro),
    );
    setHoveredIdx(idx);
  }, [open, activeMacro]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      const num = Number.parseInt(e.key, 10);
      if (num >= 1 && num <= MACRO_CATEGORIES.length) {
        onSelectMacro(MACRO_CATEGORIES[num - 1].id);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onSelectMacro, onClose]);

  const handlePointerMove = (e) => {
    if (!wheelRef.current) return;
    const rect = wheelRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist < 42) return;

    // 0 deg = top (-90 deg in atan2)
    let angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (angle < 0) angle += 360;
    const step = 360 / MACRO_CATEGORIES.length;
    const idx = Math.round(angle / step) % MACRO_CATEGORIES.length;
    setHoveredIdx(idx);
  };

  const focusedMacro = MACRO_CATEGORIES[hoveredIdx] || MACRO_CATEGORIES[0];
  const stepAngle = 360 / MACRO_CATEGORIES.length;
  const targetRotation = hoveredIdx * stepAngle;
  const activeColor = WHEEL_ACCENTS[focusedMacro.id] || '#00e5ff';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="gta-wheel-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Rueda de estaciones y categorías GTA"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <div className="gta-wheel-topbar">
            <span className="mono gta-wheel-kicker">LEONIDA RADIO DIAL // FILTRO DE CATEGORÍA</span>
            <button type="button" className="sys-icon-btn" onClick={onClose} aria-label="Cerrar rueda">
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <motion.div
            ref={wheelRef}
            className="gta-wheel-arena"
            onPointerMove={handlePointerMove}
            initial={{ scale: 0.84, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.88, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
          >
            {/* Anillo exterior e indicador giratorio neón */}
            <div className="gta-wheel-ring" style={{ '--wheel-color': activeColor }} />
            <motion.div
              className="gta-wheel-needle"
              animate={{ rotate: targetRotation }}
              transition={{ type: 'spring', stiffness: 340, damping: 26 }}
              style={{ '--wheel-color': activeColor }}
              aria-hidden="true"
            >
              <span className="gta-wheel-needle-arc" />
            </motion.div>

            {/* Centro del dial */}
            <button
              type="button"
              className="gta-wheel-center"
              style={{ '--wheel-color': activeColor }}
              onClick={() => {
                onSelectMacro(focusedMacro.id);
                onClose();
              }}
            >
              <span className="wheel-center-freq mono">{focusedMacro.freq} FM</span>
              <span className="wheel-center-icon" aria-hidden="true">{focusedMacro.icon}</span>
              <strong className="wheel-center-name">{focusedMacro.label}</strong>
              <span className="wheel-center-station mono">{focusedMacro.station}</span>
              <span className="wheel-center-count mono">
                {macroCounts[focusedMacro.id] || 0} misiones
              </span>
            </button>

            {/* 8 Estaciones radiales */}
            {MACRO_CATEGORIES.map((macro, idx) => {
              const angleRad = ((idx * stepAngle - 90) * Math.PI) / 180;
              const radiusPct = 36.5;
              const xPos = 50 + radiusPct * Math.cos(angleRad);
              const yPos = 50 + radiusPct * Math.sin(angleRad);
              const isFocused = idx === hoveredIdx;
              const isCurrent = macro.id === activeMacro;
              const color = WHEEL_ACCENTS[macro.id] || '#00e5ff';

              return (
                <motion.button
                  key={macro.id}
                  type="button"
                  className={`gta-wheel-slice ${isFocused ? 'is-focused' : ''} ${isCurrent ? 'is-current' : ''}`}
                  style={{
                    left: `${xPos}%`,
                    top: `${yPos}%`,
                    '--slice-color': color,
                  }}
                  initial={{ x: '-50%', y: '-50%', scale: 0.94 }}
                  animate={{
                    x: '-50%',
                    y: '-50%',
                    scale: isFocused ? 1.1 : 0.96,
                  }}
                  transition={{ type: 'spring', stiffness: 400, damping: 26 }}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onFocus={() => setHoveredIdx(idx)}
                  onClick={() => {
                    onSelectMacro(macro.id);
                    onClose();
                  }}
                >
                  <span className="slice-freq mono">{macro.freq}</span>
                  <span className="slice-icon" aria-hidden="true">{macro.icon}</span>
                  <span className="slice-label">{macro.label}</span>
                  <span className="slice-count mono">{macroCounts[macro.id] || 0}</span>
                </motion.button>
              );
            })}
          </motion.div>

          <p className="gta-wheel-hint mono">
            Mueve el puntero o toca una estación · Teclas 1–8 · Esc para cerrar
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
