# Excalidraw GIF

Build with `npm ci` and `npm run tauri -- build --bundles app` on macOS.
This fork uses a separate identifier and leaves the existing desktop app and
Finder file associations alone. Use this app to open saved scenes. The upstream
updater supplies the original app, so skip upstream updates in this build.

## Paste and save

Click the canvas and keep the pointer over it. Paste a GIF with Cmd+V, or
drop a local .gif into the window. Save as .excalidraw to retain the original
bytes. PNG exports are still images. Other editors may show only the first frame.

The editor accepts GIF files, complete `data:image/gif;base64,...` text and
HTML containing an inline GIF image. These paths work locally without browser
automation. Use plain paste to keep a data URL as text.

On macOS, a trusted paste also checks the GIF pasteboard type and Finder
file URL. Chromium sometimes provides only a PNG preview. With the optional
Ego CLI installed at `~/.local/bin/ego-browser`, a paste may briefly open a
temporary browser task and use the signed-in profile in two specific cases.

- Gemini blob links require an active original blob in that profile.
- For a PNG from a ChatGPT conversation, the helper reopens the exact
  conversation URL and looks for inline GIFs. The app compares frames
  locally, without sending clipboard pixels to the conversation. It requires a
  unique match among the candidates (up to 8 GIFs and 120 frames each).
  A resized preview, expired session or unavailable source can prevent recovery.

For sites that provide only a static preview, copy the original GIF file or
its complete data URL. The app does not follow arbitrary web links.

## Renderer

Vite patches the pinned Excalidraw 0.18.1 ESM rendering and paste paths.
Recheck the patch sites when upgrading. The renderer uses the original image
transform, crop and stacking order. It decodes visible frames on demand and
invalidates their cached surfaces without editing the document. Paste and
file drop accept up to 10 MiB. Images
above 8,388,608 pixels fall back to static rendering.

Run `npm run build` and `npx playwright test e2e/gif.spec.ts` to verify frame
changes. For native verification paste on macOS, save, reopen and compare
the decoded file data in the scene with the source GIF.
