import type { Plugin } from "vite";
import path from "node:path";

// Use the readable ESM build pinned by package-lock. Vite minifies the result.
export function gifRenderer(): Plugin {
  const base = path.resolve("node_modules/@excalidraw/excalidraw/dist/dev");
  let patched = false;
  return {
    name: "gif-renderer",
    enforce: "pre",
    config: () => ({
      resolve: {
        alias: [{ find: /^@excalidraw\/excalidraw$/, replacement: path.join(base, "index.js") }],
      },
      optimizeDeps: { exclude: ["@excalidraw/excalidraw"] },
    }),
    transform(code, id) {
      if (!id.startsWith(base + "/")) return;
      if (id === path.join(base, "index.js")) {
        const marker = "const data = await parseClipboard(event, isPlainPaste);";
        if (code.split(marker).length !== 2) throw Error("Check Excalidraw paste integration");
        return (
          'import {readGif} from "/src/lib/gifPaste.js";\n' +
          code.replace(
            marker,
            `
          const pending = !isPlainPaste && event?.clipboardData && file?.type!=="image/gif"
            ? readGif(event,file) : null;
          const parsed = pending?.inline ? null : parseClipboard(event, isPlainPaste);
          const recovered = pending && await pending.result;
          if (recovered) {
            if (!this.excalidrawContainerRef.current?.isConnected || this.state.viewModeEnabled) return;
            file = recovered;
          }
          const data = parsed ? await parsed : {};
        `,
          )
        );
      }
      if (!code.includes("var _renderStaticScene = (")) return;
      function replace(from: string, to: string) {
        if (code.split(from).length !== 2) throw Error("Check Excalidraw GIF integration: " + from);
        code = code.replace(from, to);
      }
      replace(
        "var MAX_ALLOWED_FILE_BYTES = 4 * 1024 * 1024;",
        "var MAX_ALLOWED_FILE_BYTES = 10 * 1024 * 1024;",
      );
      replace(
        "var _renderStaticScene = (",
        "var _renderStaticScene = scene => animateScene(scene,elementWithCanvasCache,paintScene); var paintScene = (",
      );
      replace(
        "context.drawImage(\n          img,",
        "context.drawImage(renderConfig.isExporting ? img : gifSource(img),",
      );
      replace(
        "var resizeImageFile = async (file2, opts) => {",
        'var resizeImageFile = async (file2, opts) => { if(file2.type==="image/gif" && !opts.outputType) return file2;',
      );
      patched = true;
      return 'import {animateScene,gifSource} from "/src/lib/gifPlayback.js";\n' + code;
    },
    generateBundle() {
      if (!patched) this.error("GIF renderer not installed");
    },
  };
}
