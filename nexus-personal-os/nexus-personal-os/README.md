# Nexus Personal OS

Sistema operativo personal local, ligero y offline-first (HTML5 + CSS3 + JavaScript Vanilla) con 3 módulos integrados y soporte PWA para Android y Escritorio.

## Despliegue rápido en GitHub Pages (gratis, con HTTPS para Android)

1. Crea un repositorio nuevo en GitHub (por ejemplo `nexus-personal-os`).
2. Sube **todos los archivos y carpetas** de este directorio (`index.html`, `styles.css`, `app.js`, `manifest.webmanifest`, `sw.js`, `.nojekyll`, `js/`, `icons/`).
   - *Tip:* En GitHub puedes usar **Add file → Upload files** y arrastrar todo el contenido de la carpeta descomprimida.
3. Ve a **Settings → Pages**:
   - En **Source**, elige **Deploy from a branch**.
   - En **Branch**, selecciona `main` y carpeta `/ (root)` → **Save**.
4. Espera ~1 minuto y abre la URL `https://TU-USUARIO.github.io/nexus-personal-os/` en **Chrome en tu Android** → menú `⋮` → **Instalar aplicación** (o toca el botón **Instalar App** arriba a la derecha).

## Privacidad
Todos tus datos (tareas, calificaciones, entrenamientos, proteína, tarjetas Anki y API Key de Gemini) se guardan **únicamente en el `localStorage` de tu navegador**. Usa **Exportar JSON / Importar JSON** en la barra superior para respaldar o pasar tus datos entre PC y Android.
