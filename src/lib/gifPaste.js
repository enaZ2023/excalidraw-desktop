/* global atob, File, document, createImageBitmap */
import { nativeGif } from "../ipc/commands";
import { player } from "./gifPlayback";

function asFile(url) {
  if (!url || url.length > 14_000_000 || !/^data:image\/gif;base64,/i.test(url)) return null;
  try {
    const raw = atob(url.slice(22));
    if (!/^GIF8[79]a/.test(raw) || raw.length < 14 || raw.length > 10485760 || !raw.endsWith(";"))
      return null;
    return new File([Uint8Array.from(raw, (c) => c.charCodeAt(0))], "pasted.gif", {
      type: "image/gif",
    });
  } catch {
    return null;
  }
}

// Compare locally. No pasteboard pixels are sent to a page or to the CLI.
async function match(urls, file) {
  const bitmap = await createImageBitmap(file);
  try {
    const { width, height } = bitmap;
    if (width * height > 8388608) return null;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(bitmap, 0, 0);
    const ref = ctx.getImageData(0, 0, width, height).data;
    let found = null;
    for (const src of urls) {
      const p = player({ src });
      if (!p || p.canvas.width !== width || p.canvas.height !== height) continue;
      for (let i = 0; i < Math.min(p.count, 120); i++) {
        p.advance(1e9 * (i + 1));
        if (p.pixels.every((v, k) => Math.abs(v - ref[k]) <= 1)) {
          if (found && found !== src) return null;
          found = src;
          break;
        }
        if (i % 10 === 9) await new Promise((resolve) => globalThis.setTimeout(resolve, 0));
      }
    }
    return asFile(found);
  } finally {
    bitmap.close();
  }
}

export function readGif(event, file) {
  const dt = event.clipboardData;
  const text = dt.getData("text/plain").trim();
  const html = dt.getData("text/html");
  const url = dt.getData("text/uri-list").trim();
  const inline =
    asFile(text) ||
    asFile(url) ||
    asFile(html.match(/<img\b[^>]*?\ssrc\s*=\s*["'](data:image\/gif;base64,[^"']+)["']/i)?.[1]);
  if (inline) return { inline: true, result: Promise.resolve(inline) };
  if (!event.isTrusted || (!file && text && !html)) return null;
  const preview = !!file && file.type === "image/png";
  return {
    inline: false,
    result: nativeGif(preview)
      .then((data) => {
        if (!data?.urls.length) return null;
        if (data.matchPreview) return preview ? match(data.urls, file) : null;
        return asFile(data.urls[0]);
      })
      .catch(() => null),
  };
}
