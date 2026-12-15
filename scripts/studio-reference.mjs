import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";

const fromTools = createRequire(join(process.env.RUNNER_TEMP, "review/package.json"));
const { chromium } = fromTools("playwright-core");
// The GitHub connector returns text logs but cannot stream bytes from an artifact zip.
// Send bounded chunks of these public-only, digest-checked review assets once.
function emitPreview(name, bytes) {
  const data = bytes.toString("base64");
  for (let offset = 0; offset < data.length; offset += 6400) {
    console.log("STUDIO_REVIEW", name, offset, data.slice(offset, offset + 6400));
  }
}

const origin = "https://my-portfolio-seven-sooty-62.vercel.app";
const expected = {
  "automation.webp": "a436eb4cc6c03fa446821dd220c859dcc23e55fa",
  "card-game.webp": "e9677ef4c7feb4e9df8bc4dd422bc6c2f06da1ef",
  "investment.webp": "de468e4aec9e6ad541ed8b7318cb1a2bb0143a81",
  "messaging.webp": "00771d7860948ea00b6d88758599c81813e3653a",
  "recruitment.webp": "e69d0f6af44b49732b69981f9084dc250517566d",
  "retail.webp": "b2282e6a108ec14637cdabe7ada21354ce93083d",
  "services.webp": "ecf34f068bb859e11499f75bc096cf36934cbf84",
  "workspace.webp": "d4b754ef71420cf3bab107eaa7f813ffc1dc5f37"
};

await mkdir("review", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  console.log("Chrome", browser.version());
  const page = await browser.newPage({ locale: "ja-JP" });
  const source = await page.goto(origin + "/ja", { waitUntil: "domcontentloaded" });
  if (!source.ok() || !page.url().startsWith(origin + "/ja")) throw Error("Unexpected reference");
  console.log("Source", await page.title(), await page.locator("h1").first().innerText());
  for (const [width,height] of [[1440, 960], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map(img => { img.loading = "eager"; return img.decode(); }));
    });
    await page.waitForTimeout(450);
    const jpeg = await page.screenshot({ type: "jpeg", quality: 82, path: "review/before-" + width + ".jpg" });
    emitPreview("before-" + width + ".jpg", jpeg);
  }

  // Only public editorial images from the current site. Verify the deployment digest before reuse.
  for (const [file, sha] of Object.entries(expected)) {
    const response = await page.request.get(origin + "/images/atelier/" + file, { maxRedirects: 0 });
    const bytes = await response.body();
    if (!response.ok() || bytes.toString("ascii", 8, 12) !== "WEBP" || bytes.length > 500000 ||
        createHash("sha1").update(bytes).digest("hex") !== sha) {
      throw new Error("Public asset does not match deployment: " + file);
    }
    emitPreview(file, bytes);
  }
  await writeFile("review/reference.json", JSON.stringify({ origin, images: expected }, null, 2));
} finally {
  await browser.close();
}
