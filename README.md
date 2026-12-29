# Berry Class (extractos)

Extensión de Chrome (Vue 3 + Vite + CRXJS, Manifest V3) y backend (FastAPI + MongoDB) para planificar clases y generar evaluaciones con Gemini.

> **Código incompleto: no compila ni se ejecuta.** Contiene solo los extractos publicados en el "Informe Técnico de Desarrollo de Software — Berry Class" (Skoolware). El código completo está en el repositorio privado `app-conticgo-class`.

## Contenido

| Archivo | Líneas del original | Qué falta |
| --- | --- | --- |
| `app-extension/src/content/views/App.vue` | 370 | Desde el final de `isKolibriUrl()`: resto del script, plantilla y estilos. En `isYoutubeUrl()` el original tiene al menos una condición más, cortada en la captura |
| `app-extension/src/content/main.js` | 83 | Final de `watchTabMessages()`, montaje de la app y arranque |
| `app-extension/src/content/gemini.js` | 77 | Lectura del prompt pendiente y arranque |
| `app-extension-api/services/curriculum_service.py` | 53 | Final de `serialize_item()` |
| `app-extension-api/controllers/forms_controller.py` | 82 | Imports de FastAPI, final de `store_quiz()` y `forms_http_exception()` |

Los comentarios `...` marcan los cortes que hizo el informe.

## Archivos que no están en el informe

- Extensión: `manifest.config.js`, `package.json`, `vite.config.js`, `src/config.js`, `src/content/events.js` y las carpetas `background`, `components`, `css`, `plugins`, `popup`, `services`, `sidepanel`.
- Backend: los demás controladores y servicios, `schemas`, `db`, `dependencies` y la configuración de Docker.
