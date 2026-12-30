/* global createTaskSpace, document */
// Executed by the optional Ego CLI, in a dedicated, short-lived task space.
const url = "__BLOB__";
const task = await createTaskSpace("Paste GIF " + url.slice(-12));
try {
  const page = task.page("p1");
  await page.goto(url);
  const type = await page.evaluate(() => document.contentType);
  if (type === "image/gif") {
    await page.fetch(url, { saveAs: "__PATH__", timeout: 7000 });
  }
} finally {
  await task.finish({ keep: [] });
}
