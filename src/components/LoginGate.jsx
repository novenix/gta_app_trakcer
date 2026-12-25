import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Eye, EyeOff, Gamepad2, Lock } from 'lucide-react';

/**
 * Pantalla de acceso privado con estética Leonida OS + Modo Demo instantáneo.
 */
export function LoginGate({ initialConfig, externalError, onConnectGitHub, onEnterDemo }) {
  const [owner, setOwner] = useState(initialConfig.owner || '');
  const [repo, setRepo] = useState(initialConfig.repo || 'gta-tracker-data');
  const [branch, setBranch] = useState(initialConfig.branch || 'main');
  const [csvPath, setCsvPath] = useState(initialConfig.csvPath || 'activities.csv');
  const [token, setToken] = useState(initialConfig.token || '');
  const [showToken, setShowToken] = useState(false);
  const [error, setError] = useState(externalError || '');
  const [submitting, setSubmitting] = useState(false);

  const displayError = error || externalError;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!owner.trim() || !repo.trim() || !token.trim()) {
      setError('Completa usuario de GitHub, repositorio de datos y Personal Access Token.');
      return;
    }
    setSubmitting(true);
    try {
      await onConnectGitHub({
        owner: owner.trim(),
        repo: repo.trim(),
        branch: branch.trim() || 'main',
        csvPath: csvPath.trim() || 'activities.csv',
        token: token.trim(),
      });
    } catch (err) {
      setError(err?.message || 'Error al conectar con GitHub.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="login-shell" aria-labelledby="login-heading">
      <motion.div
        className="login-card"
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      >
        <div>
          <div className="ps5-symbols-row is-mini" aria-hidden="true">
            <span className="ps-sym ps-sym-tri" />
            <span className="ps-sym ps-sym-cir" />
            <span className="ps-sym ps-sym-crs" />
            <span className="ps-sym ps-sym-sqr" />
          </div>
          <div className="brand-kicker">
            <span className="brand-dot" aria-hidden="true" />
            LEONIDA OS // PRIVATE SYNC
          </div>
          <h1 id="login-heading" className="login-title">GTA VI Dossier</h1>
          <p className="login-subtitle">
            Conecta tu repositorio privado de GitHub con un Fine-grained PAT para sincronizar misiones, pasos y buzón entre celular y PC.
          </p>
        </div>

        <form className="login-form" onSubmit={handleSubmit} noValidate>
          <div className="login-grid-2">
            <div className="field">
              <label htmlFor="cfg-owner" className="field-label">Usuario GitHub</label>
              <input
                id="cfg-owner"
                className="input"
                type="text"
                autoComplete="username"
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="cfg-repo" className="field-label">Repo privado de datos</label>
              <input
                id="cfg-repo"
                className="input"
                type="text"
                value={repo}
                onChange={(e) => setRepo(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="login-grid-2">
            <div className="field">
              <label htmlFor="cfg-branch" className="field-label">Rama</label>
              <input
                id="cfg-branch"
                className="input"
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="cfg-csv-path" className="field-label">Archivo CSV</label>
              <input
                id="cfg-csv-path"
                className="input"
                type="text"
                value={csvPath}
                onChange={(e) => setCsvPath(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="cfg-token" className="field-label">Fine-grained PAT (Contents: Read & Write)</label>
            <div className="input-with-action">
              <input
                id="cfg-token"
                className="input"
                type={showToken ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="github_pat_..."
                value={token}
                onChange={(e) => setToken(e.target.value)}
                required
              />
              <button
                type="button"
                className="btn btn-icon"
                onClick={() => setShowToken((s) => !s)}
                aria-label="Mostrar u ocultar token"
              >
                {showToken ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <p className="field-hint">
              Se guarda únicamente en localStorage de tu dispositivo.
            </p>
          </div>

          {displayError && (
            <div className="form-error" role="alert">
              {displayError}
            </div>
          )}

          <div className="login-actions">
            <button type="submit" className="ps5-cta-primary is-full" disabled={submitting}>
              <Lock size={15} aria-hidden="true" />
              {submitting ? 'Conectando...' : 'Conectar y cargar catálogo'}
            </button>
            <button
              id="demo-mode-btn"
              type="button"
              className="ps5-cta-glass is-full"
              onClick={onEnterDemo}
            >
              <Gamepad2 size={16} aria-hidden="true" />
              Probar en Modo Demo (sin token)
            </button>
          </div>
        </form>
      </motion.div>
    </section>
  );
}
