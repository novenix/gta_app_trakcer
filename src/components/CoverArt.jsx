import React, { useEffect, useState } from 'react';
import {
  CarFront,
  Crosshair,
  Landmark,
  Radar,
  Palmtree,
  Laugh,
  ScanSearch,
  Sparkles,
} from 'lucide-react';
import { getPlatformMeta, resolveItemThumbnail } from '../config.js';
import { PlatformIcon } from './PlatformIcon.jsx';

const COVER_PALETTES = {
  vehiculos:
    'radial-gradient(circle at 82% 24%, rgba(0, 229, 255, 0.36), transparent 55%), radial-gradient(circle at 18% 92%, rgba(255, 46, 136, 0.32), transparent 60%), linear-gradient(145deg, #091324 0%, #0a1b30 50%, #140d24 100%)',
  armas_mejoras:
    'radial-gradient(circle at 80% 25%, rgba(255, 46, 136, 0.40), transparent 55%), radial-gradient(circle at 20% 85%, rgba(0, 229, 255, 0.24), transparent 60%), linear-gradient(145deg, #19091e 0%, #2b0d28 50%, #0c1222 100%)',
  robos_dinero:
    'radial-gradient(circle at 78% 24%, rgba(255, 183, 3, 0.38), transparent 55%), radial-gradient(circle at 18% 88%, rgba(255, 92, 51, 0.26), transparent 60%), linear-gradient(145deg, #1c1206 0%, #2f1e07 52%, #110d13 100%)',
  secretos:
    'radial-gradient(circle at 80% 22%, rgba(181, 101, 255, 0.42), transparent 56%), radial-gradient(circle at 20% 88%, rgba(0, 229, 255, 0.24), transparent 60%), linear-gradient(145deg, #110a26 0%, #201142 52%, #090f1d 100%)',
  mundo_estilo:
    'radial-gradient(circle at 78% 22%, rgba(255, 106, 173, 0.36), transparent 55%), radial-gradient(circle at 22% 85%, rgba(45, 212, 191, 0.32), transparent 60%), linear-gradient(145deg, #1d0d1c 0%, #0e2230 52%, #0a101b 100%)',
  humor:
    'radial-gradient(circle at 76% 24%, rgba(251, 146, 60, 0.38), transparent 55%), radial-gradient(circle at 20% 88%, rgba(255, 46, 136, 0.22), transparent 60%), linear-gradient(145deg, #1e1007 0%, #2e180b 55%, #110f18 100%)',
  por_revisar:
    'radial-gradient(circle at 78% 26%, rgba(148, 163, 184, 0.26), transparent 55%), radial-gradient(circle at 20% 86%, rgba(56, 189, 248, 0.18), transparent 60%), linear-gradient(145deg, #0d121d 0%, #171f31 55%, #080a10 100%)',
};

const MACRO_ICONS = {
  vehiculos: CarFront,
  armas_mejoras: Crosshair,
  robos_dinero: Landmark,
  secretos: Radar,
  mundo_estilo: Palmtree,
  humor: Laugh,
  por_revisar: ScanSearch,
};

/**
 * Portada atmosférica estilo PS5 / Leonida con ícono vectorial neón o miniatura real de YouTube.
 */
export function CoverArt({ item, eager = false, compact = false }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [item.idKey, item.linkOriginal]);

  const thumbUrl = imgFailed ? '' : resolveItemThumbnail(item);
  const platformMeta = getPlatformMeta(item);
  const bgStyle = COVER_PALETTES[item.primaryMacro] || COVER_PALETTES.mundo_estilo;
  const MacroVector = MACRO_ICONS[item.primaryMacro] || Sparkles;

  return (
    <div className="cover-art-layer" style={{ backgroundImage: bgStyle }}>
      <div className="cover-vice-sun" aria-hidden="true" />
      <div className="cover-scan-grid" aria-hidden="true" />

      {thumbUrl ? (
        <img
          src={thumbUrl}
          alt=""
          className="cover-real-thumb"
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
        />
      ) : (
        <div
          className={`cover-emblem-wrap ${compact ? 'is-compact' : ''}`}
          data-macro={item.primaryMacro}
          aria-hidden="true"
        >
          <MacroVector
            size={compact ? 30 : 38}
            strokeWidth={1.65}
            className="cover-vector-emblem"
          />
          {item.hasSafeUrl && (
            <div className="cover-source-glass hide-sm" data-platform={platformMeta.kind}>
              <PlatformIcon kind={platformMeta.kind} size={compact ? 12 : 14} />
              <span>{platformMeta.host || platformMeta.label}</span>
            </div>
          )}
        </div>
      )}

      <div className={`cover-scrim ${thumbUrl ? 'has-thumb' : ''}`} aria-hidden="true" />
    </div>
  );
}
