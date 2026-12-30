# Excalidraw GIF

Build with `npm ci` and `npm run tauri -- build --bundles app` on macOS.
This fork uses a separate identifier and leaves the existing desktop app and
Finder file associations alone. Use this app to open saved scenes. The upstream
updater supplies the original app, so skip upstream updates in this build.

## Paste and save

Click the canvas and keep the pointer over it. Paste a GIF with Cmd+V, or
drop a local .gif into the window. Save as .excalidraw to retain the original
bytes. PNG exports are still images. Other editors may show only the first frame.

On macOS, pasting checks the system GIF flavor and Finder file URL before
accepting a flattened WebKit preview. Some Chromium-based browsers copy a
PNG plus a temporary Gemini blob URL. For that case only, if the optional
Ego CLI is installed at `~/.local/bin/ego-browser`, the app opens the blob in
a temporary task space and checks for a GIF. The source tab must still be
alive in that browser profile. The CLI may briefly take focus. No browser
helper is required for a real GIF file. If only a static preview is available,
download the original GIF and paste the file from Finder.

## Renderer

Vite patches the pinned Excalidraw 0.18.1 ESM rendering and paste paths.
Recheck the patch sites when upgrading. The renderer uses the original image
transform, crop and stacking order. It decodes visible frames on demand and
invalidates their cached surfaces without editing the document. The normal
paste size limit is 4 MiB. The file-drop path accepts up to 10 MiB. Images
above 8,388,608 pixels fall back to static rendering.

Run `npm run build` and `npx playwright test e2e/gif.spec.ts` to verify frame
changes. For native verification paste on macOS, save, reopen and compare
the decoded file data in the scene with the source GIF.
