import React from 'react';
import { Tv, LayoutGrid, Disc3, Map, Lightbulb } from 'lucide-react';

/**
 * Dock inferior estilo consola portátil para manejo cómodo con una sola mano en celular.
 */
export function MobileDock({
  section,
  todoCount,
  wheelOpen,
  onSelectSection,
  onOpenWheel,
}) {
  return (
    <nav className="mobile-console-dock" aria-label="Navegación táctil inferior">
      <button
        type="button"
        className={`dock-btn ${section === 'console' ? 'is-active' : ''}`}
        onClick={() => onSelectSection('console')}
      >
        <Tv size={18} aria-hidden="true" />
        <span>Consola</span>
      </button>

      <button
        type="button"
        className={`dock-btn ${section === 'explore' ? 'is-active' : ''}`}
        onClick={() => onSelectSection('explore')}
      >
        <LayoutGrid size={18} aria-hidden="true" />
        <span>Biblioteca</span>
      </button>

      <button
        type="button"
        className={`dock-btn dock-wheel-btn ${wheelOpen ? 'is-active' : ''}`}
        onClick={onOpenWheel}
        aria-label="Abrir Rueda de categorías GTA"
      >
        <span className="dock-wheel-orb" aria-hidden="true">
          <Disc3 size={18} />
        </span>
        <span>Rueda</span>
      </button>

      <button
        type="button"
        className={`dock-btn ${section === 'map' ? 'is-active' : ''}`}
        onClick={() => onSelectSection('map')}
      >
        <Map size={18} aria-hidden="true" />
        <span>Mapa</span>
      </button>

      <button
        type="button"
        className={`dock-btn ${section === 'todo' ? 'is-active' : ''}`}
        onClick={() => onSelectSection('todo')}
      >
        <span className="dock-icon-badge">
          <Lightbulb size={18} aria-hidden="true" />
          {todoCount > 0 && <em className="dock-badge-dot mono">{todoCount}</em>}
        </span>
        <span>Ideas</span>
      </button>
    </nav>
  );
}
