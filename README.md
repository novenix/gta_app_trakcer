# GTA VI Personal Checklist Tracker (PWA)

Aplicación web estática (PWA) con estética **Vice Tactical Dark** para gestionar actividades, secretos, vehículos, armas y notas de GTA VI de forma privada mediante la arquitectura **GitHub Pages vacío + Repositorio de datos privado**.

## Características principales

- **Privacidad real sin backend:** Este repositorio público solo contiene la interfaz (`HTML/CSS/JS`). Tus datos (`activities.csv`, `progress.json` y `todo.json`) viven en un repositorio privado separado (`gta-tracker-data`).
- **Sincronización directa con GitHub API v3:** Codificación UTF-8 segura en Base64, *Optimistic UI* con debounce (1.8 s) y resolución automática de conflictos `409/422` combinando por `updatedAt` por cada `id`.
- **Organización inteligente:** Agrupación automática de tus categorías en 7 Macro-Categorías, pestañas de estado (*Pendientes*, *Favoritas*, *Por revisar*, *Hechas*, *Descartadas*, *Todas*), vista *Grid / Lista / Agrupado* y toggle para ocultar *Humor*.
- **Briefing interactivo:** Sub-checklist de pasos numerados extraídos automáticamente, botones de copia rápida para códigos de cajas fuertes, enlace directo a **JeanRopke**, chips clicables hacia `ID X` relacionados, alertas `Perdible` / `No perder`, notas personales y *Screen Wake Lock* en móvil.
- **Full Collector:** Botón *Sorpréndeme* (misión aleatoria), selección en lote, actualización de `activities.csv` con vista previa de diff desde la app, exportación/importación JSON y **Modo Demo** local sin credenciales.

## Publicación en GitHub Pages

1. Sube este repositorio a GitHub (`main`).
2. En GitHub → **Settings → Pages → Build and deployment**, elige **Deploy from a branch** → rama `main`, carpeta `/ (root)`.
3. Abre la URL pública y conéctate usando tu usuario, `gta-tracker-data`, `activities.csv` y tu **Fine-grained PAT** (`Contents: Read and write` solo sobre `gta-tracker-data`).

## Roadmap y mejoras pendientes

- **Miniaturas estilo WhatsApp para enlaces no-YouTube y webs futuras:** Documentado en [docs/link-previews-roadmap.md](./docs/link-previews-roadmap.md) (Opción A con GitHub Actions + caché privado en `gta-tracker-data` y Opción B con API Open Graph externa).
