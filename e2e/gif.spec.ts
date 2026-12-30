import { test, expect } from "@playwright/test";

// Two opaque 16px frames, red and blue, looping every 400 ms.
const sample =
  "R0lGODlhEAAQAIAAAP8AAAAA/yH/C05FVFNDQVBFMi4wAwEAAAAh+QQAFAAAACwAAAAAEAAQAAACDoSPqcvtD6OctNqLsz4FACH5BAAUAAAALAAAAAAQABAAAAIOjI+py+0Po5y02ouzPgUAOw==";
for (const kind of ["file", "text", "html"]) {
  test(`pasting a GIF as ${kind} plays without mouse movement`, async ({ page }) => {
    await page.goto("/");
    const canvas = page.locator("canvas.interactive");
    await canvas.click({ position: { x: 520, y: 330 } });
    await canvas.evaluate(
      (el, { b64, kind }) => {
        const dt = new DataTransfer();
        const url = "data:image/gif;base64," + b64;
        if (kind === "text") dt.setData("text/plain", url);
        else if (kind === "html") dt.setData("text/html", '<img src="' + url + '">');
        else
          dt.items.add(
            new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], "test.gif", {
              type: "image/gif",
            }),
          );
        el.dispatchEvent(
          new ClipboardEvent("paste", { clipboardData: dt, cancelable: true, bubbles: true }),
        );
      },
      { b64: sample, kind },
    );
    const colors = new Set<string>();
    await expect
      .poll(
        async () => {
          const value = await page.locator("canvas.static").evaluate((el) => {
            const c = el as HTMLCanvasElement;
            const [r, g, b] = c
              .getContext("2d")!
              .getImageData(520 * devicePixelRatio, 330 * devicePixelRatio, 1, 1).data;
            return Math.abs(r - b) > 120 ? [r, g, b].join(",") : "";
          });
          if (value) colors.add(value);
          return colors.size;
        },
        { timeout: 6000, intervals: [80, 110, 100] },
      )
      .toBeGreaterThan(1);
  });
}
