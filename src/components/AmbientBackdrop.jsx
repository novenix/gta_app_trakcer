import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { resolveItemThumbnail } from '../config.js';

const AMBIENT_COLORS = {
  all: { primary: 'rgba(0, 229, 255, 0.22)', secondary: 'rgba(255, 46, 136, 0.20)' },
  vehiculos: { primary: 'rgba(0, 229, 255, 0.28)', secondary: 'rgba(56, 189, 248, 0.20)' },
  armas_mejoras: { primary: 'rgba(255, 46, 136, 0.28)', secondary: 'rgba(181, 101, 255, 0.20)' },
  robos_dinero: { primary: 'rgba(255, 183, 3, 0.25)', secondary: 'rgba(255, 46, 136, 0.16)' },
  secretos: { primary: 'rgba(181, 101, 255, 0.30)', secondary: 'rgba(0, 229, 255, 0.18)' },
  mundo_estilo: { primary: 'rgba(255, 106, 173, 0.24)', secondary: 'rgba(45, 212, 191, 0.22)' },
  humor: { primary: 'rgba(251, 146, 60, 0.24)', secondary: 'rgba(255, 46, 136, 0.16)' },
  por_revisar: { primary: 'rgba(148, 163, 184, 0.18)', secondary: 'rgba(56, 189, 248, 0.14)' },
};

/**
 * Fondo cinematográfico vivo de pantalla completa (estilo PS5 Home + Vice City dusk).
 */
export function AmbientBackdrop({ activeItem, activeMacro, showHeroThumb = false }) {
  const paletteKey = activeItem?.primaryMacro || activeMacro || 'all';
  const colors = AMBIENT_COLORS[paletteKey] || AMBIENT_COLORS.all;
  const thumbUrl = showHeroThumb && activeItem ? resolveItemThumbnail(activeItem) : '';

  return (
    <div className="ambient-stage" aria-hidden="true">
      {/* Orbes Vice dinámicos con transición suave por estación/misión */}
      <motion.div
        className="ambient-aurora ambient-aurora-a"
        animate={{ backgroundColor: colors.primary }}
        transition={{ duration: 0.9, ease: 'easeOut' }}
      />
      <motion.div
        className="ambient-aurora ambient-aurora-b"
        animate={{ backgroundColor: colors.secondary }}
        transition={{ duration: 1.1, ease: 'easeOut' }}
      />

      {/* Full-bleed hero artwork estilo PS5 cuando el ítem enfocado tiene miniatura */}
      <AnimatePresence mode="wait">
        {thumbUrl && (
          <motion.div
            key={thumbUrl}
            className="ambient-hero-media"
            initial={{ opacity: 0, scale: 1.06 }}
            animate={{ opacity: 0.42, scale: 1.01 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          >
            <img src={thumbUrl} alt="" referrerPolicy="no-referrer" decoding="async" />
          </motion.div>
        )}
      </AnimatePresence>

      <div className="ambient-vignette" />
      <div className="ambient-noise" />
    </div>
  );
}
