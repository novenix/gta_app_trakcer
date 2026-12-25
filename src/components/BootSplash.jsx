import React from 'react';
import { motion } from 'motion/react';

/**
 * Pantalla de arranque estilo PlayStation 5 hecha en CSS puro (cero imágenes externas).
 * Se muestra al restaurar sesión o conectar con GitHub ("CONECTANDO CON LEONIDA OS...").
 */
export function BootSplash({ label = 'CONECTANDO CON LEONIDA OS...' }) {
  return (
    <motion.div
      className="ps5-boot-splash"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      role="status"
      aria-live="polite"
    >
      <div className="ps5-boot-aura" aria-hidden="true" />

      {/* Monograma PS5 construido 100% en CSS */}
      <div className="ps5-css-logo" aria-hidden="true">
        <div className="ps-mark-p">
          <span className="ps-p-stem" />
          <span className="ps-p-loop" />
        </div>
        <div className="ps-mark-s">
          <span className="ps-s-top" />
          <span className="ps-s-bot" />
        </div>
        <div className="ps-mark-5">
          <span className="ps-5-top" />
          <span className="ps-5-mid" />
        </div>
      </div>

      {/* Símbolos DualSense animados en CSS */}
      <div className="ps5-symbols-row" aria-hidden="true">
        <span className="ps-sym ps-sym-tri" />
        <span className="ps-sym ps-sym-cir" />
        <span className="ps-sym ps-sym-crs" />
        <span className="ps-sym ps-sym-sqr" />
      </div>

      <p className="ps5-boot-label mono">{label}</p>
    </motion.div>
  );
}
