/* global atob, document, clearTimeout, setTimeout, performance, HTMLImageElement */
import { GifReader } from "omggif";

const players = new WeakMap();
const timers = new WeakMap();

// Decode just the next patch. Keep at most one restore buffer per image.
export function player(img) {
  const url = img.src;
  if (!url.startsWith("data:image/gif;base64,") || url.length > 14_000_000) return null;
  const reader = new GifReader(Uint8Array.from(atob(url.split(",")[1]), (c) => c.charCodeAt(0)));
  const { width: w, height: h } = reader;
  if (reader.numFrames() < 2 || w * h > 8388608 || !w || !h) return null;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const frame = ctx.createImageData(w, h);
  const pixels = frame.data;
  let prev,
    backup,
    i = 0,
    cycles = 0,
    due = 0;
  return {
    canvas,
    pixels,
    count: reader.numFrames(),
    advance(now) {
      if (now < due) return false;
      if (i === reader.numFrames()) {
        const repeats = reader.loopCount();
        if (repeats !== 0 && cycles++ >= (repeats ?? 0)) {
          due = Infinity;
          return false;
        }
        i = 0;
      }
      if (!i) pixels.fill(0);
      else if (prev.disposal === 3) pixels.set(backup);
      else if (prev.disposal === 2) {
        for (let row = prev.y; row < prev.y + prev.height; row++) {
          const start = 4 * (row * w + prev.x);
          pixels.fill(0, start, start + prev.width * 4);
        }
      }
      prev = reader.frameInfo(i);
      if (prev.x + prev.width > w || prev.y + prev.height > h) throw Error("Invalid GIF frame");
      if (prev.disposal === 3) {
        backup ??= new Uint8ClampedArray(pixels.length);
        backup.set(pixels);
      }
      reader.decodeAndBlitFrameRGBA(i++, pixels);
      ctx.putImageData(frame, 0, 0);
      const delay = prev.delay < 2 ? 100 : prev.delay * 10;
      due = (now - due > delay ? now : due) + delay;
      return true;
    },
    get due() {
      return due;
    },
  };
}

export function gifSource(img) {
  return players.get(img)?.canvas ?? img;
}

// One wake-up per visible scene. No editor mutations or undo entries.
export function animateScene(scene, cache, render) {
  const { canvas, renderConfig, visibleElements } = scene;
  if (!canvas || renderConfig.isExporting) return render(scene);
  clearTimeout(timers.get(canvas));
  const now = performance.now(),
    changed = new Set();
  let next = Infinity;
  for (const el of visibleElements) {
    if (el.type !== "image") continue;
    const entry = renderConfig.imageCache.get(el.fileId);
    const img = entry?.image;
    if (entry?.mimeType !== "image/gif" || !(img instanceof HTMLImageElement)) continue;
    try {
      if (!players.has(img)) players.set(img, player(img));
      const p = players.get(img);
      if (!p) continue;
      if (p.advance(now)) changed.add(img);
      if (changed.has(img)) cache.delete(el);
      next = Math.min(next, p.due);
    } catch {
      players.set(img, null);
      cache.delete(el);
    }
  }
  if (Number.isFinite(next)) {
    const tick = () => {
      if (!canvas.isConnected) return;
      if (document.hidden || !canvas.getClientRects().length) {
        timers.set(canvas, setTimeout(tick, 500));
        return;
      }
      animateScene(scene, cache, render);
    };
    timers.set(canvas, setTimeout(tick, Math.max(16, Math.ceil(next - performance.now()))));
  }
  return render(scene);
}
