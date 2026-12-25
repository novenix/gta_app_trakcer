# Roadmap: Miniaturas y Previews Estilo WhatsApp para Enlaces

Este documento recoge las **dos opciones pendientes** para añadir miniaturas automáticas (estilo tarjeta de WhatsApp / Open Graph `og:image`) en enlaces externos que el navegador no puede resolver de forma nativa por sí solo (**Threads**, **Instagram**, **YouTube Community Posts** y **enlaces web futuros de otras plataformas**).

---

## Estado actual implementado

Actualmente la PWA (`gta_app_tracker`) ya cuenta con:

1. **Acceso directo en todas las tarjetas:** Todas las tarjetas de la vista **Consola**, **Estantes** y **Lista** muestran su botón clicable directo al enlace original (`YouTube ↗`, `Threads ↗`, `Instagram ↗`, o el dominio automático para links nuevos) sin tener que abrir el Hero ni el modal de detalle.
2. **Miniaturas nativas de YouTube (100 % cliente, sin servidor):** Para enlaces de video o Shorts (`/watch?v=...`, `/shorts/...`, `youtu.be/...`), [src/config.js](../src/config.js) resuelve automáticamente la miniatura pública (`https://i.ytimg.com/vi/<ID>/hqdefault.jpg`) con respaldo limpio al arte vectorial si falla la carga.
3. **Columna opcional en el CSV:** [src/csv-parser.js](../src/csv-parser.js) acepta las columnas opcionales `imagen_url`, `miniatura`, `thumbnail` u `og_image` sin romper compatibilidad con los CSV estándar de 14 columnas.
4. **Identificación visual de enlace:** En enlaces sin foto directa (como `Threads`, `Instagram`, `YouTube Post` o páginas web futuras), la carátula muestra el chip del dominio y el ícono de plataforma.

### ¿Por qué no salen solas las miniaturas de Threads, Instagram o cualquier web?

- **Restricción CORS del navegador:** Una aplicación estática en GitHub Pages no puede hacer `fetch()` directo al HTML de sitios externos como `threads.com` o `instagram.com` para leer `<meta property="og:image">`.
- **Bloqueos y expiración de Meta:** WhatsApp/Telegram descargan el enlace desde sus propios servidores (identificándose como crawlers tipo `facebookexternalhit/1.1`) y re-alojan la imagen en caché propia. En Instagram y Threads, además, las URLs directas de CDN (`scontent-*`) caducan en horas o días y muchas veces devuelven muro de login a peticiones automatizadas.

---

## Opción A (Recomendada): Caché privado con GitHub Actions en `gta-tracker-data`

Resolver y guardar las miniaturas automáticamente dentro de tu repositorio privado de datos (`gta-tracker-data`), manteniendo la arquitectura **100 % GitHub, gratis y sin servicios de terceros**.

### Arquitectura propuesta
1. Añadir un workflow en `gta-tracker-data/.github/workflows/fetch-previews.yml` que se ejecute al actualizar `activities.csv` (o de forma manual con `workflow_dispatch`).
2. Un script ligero (Node.js o Python) recorre `activities.csv`, omite las filas que ya tengan entrada en caché o que ya usen miniatura nativa de YouTube Video/Shorts, e intenta resolver `og:image`, `og:title` y `siteName`:
   - Usa headers estándar de crawler (`facebookexternalhit/1.1`) para webs compatibles, YouTube Community Posts y publicaciones accesibles.
   - Guarda las imágenes obtenidas comprimidas en `previews/<id>.webp` (o `.jpg`) dentro del repo privado y registra el índice en `previews.json` (mapeado por `id` y `urlHash` para evitar caducidad de URLs externas).
3. En `gta_app_tracker`:
   - Leer `previews.json` al conectar con GitHub (idealmente bajo un ajuste opcional tipo `"Cargar miniaturas privadas cacheadas"` para evitar errores `404` mientras el archivo no exista).
   - Cargar las imágenes de `previews/<archivo>` vía GitHub API autenticado (`Blob URL`) para que funcionen incluso cuando `gta-tracker-data` es privado.

### Ventajas y límites reales
- **Ventajas:** Sin backend externo, sin límites diarios de APIs de pago, privacidad total en tu repo privado y las imágenes guardadas no caducan. Funciona muy bien para **webs estándar futuras** (blogs, wikis, noticias, Reddit, YouTube Posts).
- **Limitación honesta:** Instagram y Threads bloquean con frecuencia IPs de centros de datos (incluyendo runners de GitHub Actions) devolviendo muro de login; en esos posts concretos el script no podrá extraer foto y la tarjeta conservará su portada estilizada con acceso directo al link.

---

## Opción B: Servicio externo de Open Graph / Proxy ligero + caché local

Consultar en tiempo real (o bajo demanda) un endpoint externo compatible con CORS que haga el scraping de `<meta property="og:image">` desde servidor.

### Arquitectura propuesta
1. Usar un servicio externo de link-previews con soporte CORS (ej. **Microlink API**, o un proxy serverless propio en **Cloudflare Workers** / **Vercel Edge** desplegado aparte).
2. Crear un módulo `src/previews.js` con:
   - Cola con límite de concurrencia para no saturar al abrir la app.
   - Caché persistente en `localStorage` (por URL) o exportación manual a `previews.json`.
   - Botón bajo demanda en Ajustes (ej. *"Buscar miniaturas en enlaces pendientes"*) en lugar de disparar decenas de peticiones automáticas al iniciar sesión.

### Ventajas y límites reales
- **Ventajas:** No requiere GitHub Actions en `gta-tracker-data`; funciona al instante para cualquier link web genérico añadido al CSV o al buzón `todo.json`.
- **Limitación honesta:** Rompe la regla de cero dependencias de terceros si usas una API pública; los planes gratuitos tienen cuotas estrictas (ej. ~50 consultas/día por IP en Microlink, insuficientes para catálogos grandes en una sola pasada) y Meta sigue bloqueando bastantes URLs de Instagram/Threads en planes gratuitos sin navegador/proxy residencial.

---

## Resumen comparativo para retomar después

| Criterio | Opción A (GitHub Action + `gta-tracker-data`) | Opción B (API Open Graph / Proxy externo) |
| :--- | :--- | :--- |
| **Dependencias externas** | Ninguna (todo queda en GitHub) | API de terceros o Worker propio |
| **Privacidad de tus links** | Máxima (todo corre en tu repo privado) | Envía las URLs al servicio externo |
| **Webs futuras (wikis, blogs, Reddit)** | Muy alta y estable (imagen cacheada) | Alta (sujeta a cuota de API) |
| **YouTube Posts (`youtube.com/post/...`)** | Alta (extrayendo `og:image`) | Alta |
| **Instagram / Threads** | Parcial (Meta bloquea IPs de datacenter con frecuencia) | Baja-Parcial en planes gratuitos |
| **Persistencia de imagen** | Permanente dentro de `previews/` | Si no se descarga, URLs de CDN pueden caducar |

---

## Próximos pasos sugeridos cuando se quiera implementar

1. Decidir si se implementa **Opción A** (recomendada) o **Opción B**.
2. Si se elige **Opción A**:
   - Crear `.github/workflows/fetch-previews.yml` y el script extractor en `gta-tracker-data`.
   - Añadir soporte opcional en `src/state.js` y `index.html` (`Ajustes`) para activar la lectura de `previews.json` en `gta_app_tracker` sin generar errores `404` por defecto.
3. Si además se quiere cobertura manual rápida para algún post bloqueado por Meta: usar la columna opcional `imagen_url` ya soportada en el CSV.
