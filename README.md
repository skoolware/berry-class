# Berry Class

Extensión de Chrome que ayuda a los docentes a planificar clases y crear evaluaciones con Gemini a partir de videos y documentos. En el navegador aparece con el nombre **ConTICgo Planifico**.

## Qué permite hacer

- **Guardar recursos:** un botón flotante agrega a la sesión la página abierta.
- **Planificar con Gemini:** arma una instrucción con los recursos, el grado, el área y las competencias, y la escribe en la Gema elegida.
- **Publicar en Google Classroom:** envía los recursos como material o tarea, en borrador o publicados.
- **Crear evaluaciones:** genera preguntas con Gemini, permite editarlas y las publica en Classroom como formulario de Google.

Recursos compatibles: YouTube, Kolibri, PDF, Google Drive (PDF), Documentos, Presentaciones y Sites de Google.

## Estructura

| Carpeta | Contenido |
| --- | --- |
| `app-extension` | Código fuente de la extensión: Vue 3, Vuetify, Vite, CRXJS y Manifest V3 |
| `app-extension-api` | Fragmentos del backend (FastAPI y MongoDB). No está completo y no se puede ejecutar |

Dentro de `app-extension/src`:

| Carpeta | Contenido |
| --- | --- |
| `background` | Service worker: abre el panel lateral y avisa los cambios de pestaña |
| `content` | Botón flotante y escritura de la instrucción en Gemini |
| `sidepanel` | Panel lateral: recursos, evaluación y configuraciones |
| `components` | Gemas, API Key y creación de temas de Classroom |
| `services` | Llamadas al backend y perfil de Chrome |
| `css`, `plugins`, `utils` | Estilos, configuración de Vuetify y utilidades |

## Compilar

Necesitas Node.js 22.12 o posterior y la dirección de un backend compatible.

1. Entra a la carpeta e instala las dependencias:

   ```bash
   cd app-extension
   npm ci
   ```

2. Copia `.env.example` con el nombre `.env` y escribe la dirección del backend, sin barra al final:

   ```
   VITE_API_URL=http://localhost:8000
   ```

3. Compila:

   ```bash
   npm run build
   ```

El resultado queda en `app-extension/dist`. Para desarrollar con recarga automática, usa `npm run dev`.

## Instalar en Chrome

1. Abre `chrome://extensions` y activa el **Modo de desarrollador**.
2. Elige **Cargar descomprimida** y selecciona `app-extension/dist`.
3. Haz clic en el icono de la extensión para abrir el panel lateral.

Chrome debe tener una sesión iniciada con la cuenta de Google del docente.

## Primer uso

1. En **Configuraciones > Gemas**, registra al menos una Gema con su enlace, nivel y ciclo (primaria) o área (secundaria).
2. En **Configuraciones > API Key**, guarda una clave de Gemini. Se crea en [Google AI Studio](https://aistudio.google.com/apikey).
3. Abre un video o documento compatible y pulsa **Guardar para sesión**.
4. En el panel lateral, elige la Gema y usa la pestaña **Gemini**, **Classroom** o **Formulario**.

## Problemas frecuentes

| Mensaje o situación | Qué revisar |
| --- | --- |
| `Falta VITE_API_URL` al compilar | Que exista el archivo `.env` con la dirección del backend |
| "No se pudo obtener el perfil de Chrome" | Que haya una sesión de Google iniciada en Chrome |
| "No se pudieron cargar las Gemas" | Que el backend esté en línea y que `VITE_API_URL` sea correcta |
| No aparece el botón flotante | Que la página sea compatible. Si estaba abierta antes de instalar la extensión, recárgala |

## Credenciales

No subas al repositorio archivos `.env`, claves de API ni cuentas de servicio de Google. El `.gitignore` ya excluye `.env` y `service-accounts/`.

## Origen del código

El código de `app-extension` se reconstruyó a partir de la versión compilada 0.7 y del informe técnico del proyecto, por lo que no conserva el historial original.
