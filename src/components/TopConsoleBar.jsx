import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Disc3, Search, Shuffle, RefreshCw, FileSpreadsheet, Settings, LogOut } from 'lucide-react';
import { MACRO_BY_ID } from '../config.js';

const SYNC_COPY = {
  synced: 'Sincronizado',
  saving: 'Guardando...',
  dirty: 'Pendiente sync',
  error: 'Error sync',
  local: 'Demo local',
};

/**
 * Barra superior estilo PS5 System Bar con navegación fluida, dial GTA y reloj del sistema.
 */
export function TopConsoleBar({
  store,
  section,
  onSelectSection,
  onOpenWheel,
  onOpenSearch,
  onPickRandom,
  onRefresh,
  onOpenCsv,
  onOpenSettings,
  onLogout,
  pendingTodoCount,
}) {
  const [clock, setClock] = useState(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });
  const [diceSpin, setDiceSpin] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      const d = new Date();
      setClock(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  const relevantItems = store.filters.hideHumor
    ? store.items.filter((i) => i.primaryMacro !== 'humor')
    : store.items;
  const doneCount = relevantItems.filter((i) => store.getItemState(i.idKey).done).length;
  const totalCount = relevantItems.length;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const activeMacroMeta = MACRO_BY_ID[store.filters.macro] || MACRO_BY_ID.all;
  const syncStateKey = store.mode === 'github' ? store.syncState : 'local';

  const navItems = [
    { id: 'console', label: 'Consola' },
    { id: 'explore', label: 'Biblioteca' },
    { id: 'map', label: 'Mapa' },
    { id: 'todo', label: 'Por investigar', badge: pendingTodoCount },
  ];

  return (
    <header className="ps5-topbar">
      <div className="ps5-topbar-inner">
        {/* Marca + Cambiador principal PS5 con layoutId spring */}
        <div className="topbar-left">
          <div className="brand-lockup">
            <img src="./assets/icon.svg" alt="" className="brand-mark" width="28" height="28" />
            <div className="brand-text">
              <span className="brand-title">LEONIDA // VI</span>
              <span className="brand-repo">
                {store.mode === 'github' ? `${store.config.owner}/${store.config.repo}` : 'Modo Demo'}
              </span>
            </div>
          </div>

          <nav className="ps5-primary-nav" aria-label="Modos de consola">
            {navItems.map((tab) => {
              const active = section === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  className={`ps5-nav-item ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => onSelectSection(tab.id)}
                >
                  {active && (
                    <motion.span
                      layoutId="top-os-pill"
                      className="ps5-nav-indicator"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    />
                  )}
                  <span className="ps5-nav-label">{tab.label}</span>
                  {typeof tab.badge === 'number' && (
                    <span className="nav-badge mono">{tab.badge}</span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Controles rápidos HUD + Rueda GTA + Sistema */}
        <div className="topbar-right">
          {section !== 'todo' && (
            <>
              <motion.button
                type="button"
                className="hud-station-pill hide-sm"
                data-macro={activeMacroMeta.id}
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                onClick={onOpenWheel}
                title="Abrir Rueda de Estaciones GTA (atajo: R)"
              >
                <Disc3 size={15} className="station-disc-icon" aria-hidden="true" />
                <span className="mono station-freq">{activeMacroMeta.freq} FM</span>
                <span className="hide-lg">{activeMacroMeta.label}</span>
              </motion.button>

              <motion.button
                type="button"
                className="hud-icon-pill"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.95 }}
                onClick={onOpenSearch}
                title="Buscar y Filtros (atajo: / o Cmd+K)"
                aria-label="Buscar y abrir filtros"
              >
                <Search size={15} aria-hidden="true" />
                <span className="hide-lg">Buscar</span>
                <kbd className="hud-kbd hide-lg">/</kbd>
              </motion.button>

              <motion.button
                type="button"
                className="hud-icon-pill hud-accent-teal"
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.94 }}
                onClick={() => {
                  setDiceSpin((s) => s + 180);
                  onPickRandom();
                }}
                title="Elegir actividad aleatoria pendiente"
                aria-label="Misión aleatoria"
              >
                <motion.span
                  animate={{ rotate: diceSpin }}
                  transition={{ type: 'spring', stiffness: 260, damping: 18 }}
                  style={{ display: 'inline-flex' }}
                >
                  <Shuffle size={15} aria-hidden="true" />
                </motion.span>
                <span className="hide-md">Azar</span>
              </motion.button>
            </>
          )}

          <div className="hud-progress-pill" title={`Progreso: ${doneCount} de ${totalCount}`}>
            <div className="progress-ring" style={{ '--pct': `${pct}%` }}>
              <span className="progress-ring-val">{pct}%</span>
            </div>
            <span className="mono hide-sm hud-progress-count">
              {doneCount}/{totalCount}
            </span>
          </div>

          <div className="sync-pill" data-state={syncStateKey} role="status" aria-live="polite">
            <span className="sync-dot" aria-hidden="true" />
            <span className="hide-md">{SYNC_COPY[syncStateKey]}</span>
          </div>

          <div className="hud-sys-actions">
            <button
              type="button"
              className="sys-icon-btn"
              onClick={onRefresh}
              title="Refrescar desde GitHub"
              aria-label="Refrescar desde GitHub"
            >
              <RefreshCw size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="sys-icon-btn"
              onClick={onOpenCsv}
              title="Subir o respaldar CSV"
              aria-label="Subir o respaldar CSV"
            >
              <FileSpreadsheet size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="sys-icon-btn"
              onClick={onOpenSettings}
              title="Ajustes y respaldos"
              aria-label="Ajustes y respaldos"
            >
              <Settings size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="sys-icon-btn is-danger"
              onClick={onLogout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
            >
              <LogOut size={15} aria-hidden="true" />
            </button>
          </div>

          <time className="ps5-clock mono hide-sm" aria-label="Hora local">
            {clock}
          </time>
        </div>
      </div>
    </header>
  );
}
