import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
const fromTools = createRequire(join(process.env.RUNNER_TEMP, "review/package.json"));
const { chromium } = fromTools("playwright-core");
await mkdir("review", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({locale: "ja-JP", baseURL:"http://localhost:3077"});
  page.on("pageerror", (error) => console.error("Browser error", error.message));
  for (const [width, height] of [[1440,960],[390,844]]) {
    await page.setViewportSize({width, height});
    for (const lang of ["ja", "en"]) {
      await page.goto("/" + lang, { waitUntil: "networkidle" });
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map(img => { img.loading = "eager"; return img.decode(); }));
      });
      const file = lang + "-home-" + width + ".jpg";
      const bytes = await page.screenshot({ type: "jpeg", quality: 83, path: "review/" + file, fullPage: true });
      console.log("Review", file, await page.title(), await page.locator("h1").innerText());
      const data = bytes.toString("base64");
      for (let offset = 0; offset < data.length; offset += 6400) {
        console.log("STUDIO_REVIEW", file, offset, data.slice(offset, offset + 6400));
      }
    }
  }
} finally {
  await browser.close();
}
