import React from 'react';
import { createRoot } from 'react-dom/client';
import './styles/tokens.css';
import './styles/console.css';
import { App } from './App.jsx';

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {
    // Registro SW opcional fuera de HTTPS/localhost
  });
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
