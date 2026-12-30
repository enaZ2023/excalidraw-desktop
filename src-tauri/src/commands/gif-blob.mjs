/* global createTaskSpace, document */
const url = "__BLOB__";
const path = "__PATH__";
const task = await createTaskSpace("Paste GIF " + Date.now());
try {
  const page = task.page("p1");
  await page.goto(url);
  if (url.startsWith("blob:")) {
    if (await page.evaluate(() => document.contentType === "image/gif")) {
      await page.fetch(url, { saveAs: path, timeout: 7000 });
    }
  } else if ((await page.url()) === url) {
    await page
      .waitForFunction(
        () => Array.from(document.images).some((i) => i.src.startsWith("data:image/gif;base64,")),
        undefined,
        { timeout: 4000 },
      )
      .catch(() => {});
    const candidates = await page.evaluate((expected) => {
      if (document.location.href !== expected) return [];
      const result = new Set();
      let budget = 14000000;
      for (const img of Array.from(document.images).reverse()) {
        const src = img.src;
        if (!src.startsWith("data:image/gif;base64,") || src.length > budget || result.has(src))
          continue;
        result.add(src);
        budget -= src.length;
        if (result.size >= 8) break;
      }
      return [...result];
    }, url);
    const fs = await import("node:fs/promises");
    await fs.writeFile(path, JSON.stringify(candidates), { mode: 0o600 });
  }
} finally {
  await task.finish({ keep: [] });
}
