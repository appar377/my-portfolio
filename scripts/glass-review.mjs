import { createHash } from "node:crypto";
import { gallery } from "./review-index.mjs";
import { waitForLanding } from "./contact-landing.mjs";
import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const fromTools = createRequire(join(process.env.RUNNER_TEMP, "review/package.json"));
const { chromium } = fromTools("playwright-core");
const axe = fromTools.resolve("axe-core/axe.min.js");
const base = "http://localhost:3077";
const work = [
  "business-web-mobile",
  "workflow-automation",
  "investment-information",
  "recruitment-matching",
  "messaging-automation",
  "web-card-game",
];
const sharp = fromTools("sharp");
const products = ["mame-no-komichi", "yusuke-kitchen", "experience-journal", "abocado-portfolio"];
const suffixes = [
  "",
  "/services",
  "/creations",
  "/about",
  "/contact",
  ...work.map((id) => "/creations/" + id),
];
const routes = ["ja", "en"].flatMap((language) =>
  suffixes.map((suffix) => "/" + language + suffix),
);
const terms =
  /[無有]償|[無有]報酬|[無有]給|ボランティア|プロボノ|pro[\s-]*bono|\b(?:un)?paid\b|free of charge|uncompensated|豆の小径|雄介の台所|体験記録|自社プロダクト|技術記事|Orifolio|Yusuke.s Kitchen|Mame no Komichi|tech-note-opal|yusukekitchen|mame-no-komichi/i;
const widths = [
  [1440, 900],
  [390, 844],
  [375, 812],
  [768, 1024],
];
const results = {
  sha: process.env.GITHUB_SHA,
  browser: "",
  layouts: [],
  boundaries: [],
  toggles: [],
  operations: [],
  accessibility: [],
  heroContrast: [],
  printedContrast: [],
  external: [],
  errors: [],
  network: [],
  violations: [],
  failures: [],
  screenshots: [],
  regions: {},
  heroAnchors: {},
};
const browser = await chromium.launch({ channel: "chrome", headless: true });
results.browser = browser.version();
await mkdir("review", { recursive: true });

function observe(page) {
  page.setDefaultTimeout(8000);
  page.on("pageerror", (error) =>
    results.errors.push([new URL(page.url()).pathname, error.message.slice(0, 140)]),
  );
  page.on("console", (msg) => {
    if (msg.type() === "error")
      results.errors.push([page.url().split("?")[0], msg.text().slice(0, 140)]);
  });
  page.on("request", (request) => {
    if (request.method() !== "GET" && request.method() !== "HEAD") {
      results.network.push([request.method(), new URL(request.url()).pathname]);
    }
  });
  page.on("response", (response) => {
    if (response.status() >= 400 && response.url().startsWith(base)) {
      results.network.push([response.status(), new URL(response.url()).pathname]);
    }
  });
}

async function check(name, fn) {
  try {
    await fn();
    results.operations.push(name);
  } catch (error) {
    console.log(
      "CHECK FAILED",
      name,
      error.message.slice(0, 340),
      error.stack
        ?.split("\n")
        .filter((l) => l.includes("glass-review.mjs"))
        .slice(0, 3)
        .join(" "),
    );
    results.failures.push({ name, reason: error.message.slice(0, 340) });
  }
}

async function ready(page) {
  await page.locator("main h1").first().waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images].map((img) => {
        img.loading = "eager";
        return img.decode();
      }),
    );
  });
}

async function open(page, path) {
  const response = await page.goto(base + path, { waitUntil: "load", timeout: 15000 });
  assert.equal(response.status(), 200, path);
  await ready(page);
  assert.equal(new URL(page.url()).pathname, path);
}

async function checkCopy(page, path) {
  const complete = await page.evaluate(() => {
    const copy = [...document.querySelectorAll("header.site-header,main,footer")].map(
      (el) => el.textContent,
    );
    const meta = [
      ...document.querySelectorAll("[aria-label],[title],[alt],meta[name='description']"),
    ].flatMap((el) =>
      ["aria-label", "title", "alt", "content"].map((name) => el.getAttribute(name)),
    );
    return [document.title, ...copy, ...meta].join(" ");
  });
  assert.ok(!terms.test(complete), "Unpublished copy on " + path);
  if (/^\/(ja|en)\/creations(\/web-card-game)?$/.test(path)) {
    assert.match(complete, /ブラウザ向けカードゲーム|Browser card game/);
  }
  assert.doesNotMatch(complete, /受付準備中|not open yet|ひな形をコピー|Copy template|整理シート|project worksheet/i);
  if (path.endsWith("/contact")) assert.match(complete, /返信先メールアドレス|Email for replies/);
}
// Preserve the four intentional lines in the Japanese inventory case.
async function checkInventoryHeadline(page) {
  const measured = await page.locator(".case-intro h1").evaluate((el) => {
    const line = parseFloat(getComputedStyle(el).lineHeight);
    return Math.round(el.getBoundingClientRect().height / line);
  });
  assert.equal(measured, 4, "Inventory case heading at " + page.viewportSize().width + "px");
}

async function verifyLayout(page, path, width, bucket) {
  if (path === "/ja/creations/business-web-mobile") await checkInventoryHeadline(page);
  await checkCopy(page, path);
  const measurement = await page.evaluate(() => {
    const root = document.documentElement;
    const headings = [...document.querySelectorAll("main h1")];
    const links = [...document.links];
    const clipped = [
      ...document.querySelectorAll(
        "h1,h2,h3,p:not(.sr-only),li,button,input[required],textarea,label,.line-link,.desktop-nav,.header-inner, .footer-links",
      ),
    ]
      .filter((el) => {
        const box = el.getBoundingClientRect();
        return (
          box.width > 0 &&
          (box.left < -1 ||
            box.right > innerWidth + 1 ||
            (el.clientWidth && el.scrollWidth > el.clientWidth + 2))
        );
      })
      .map((el) => [el.localName, el.className, el.textContent.slice(0, 40)]);
    const hero = document.querySelector(".film h1");
    const headLines = hero
      ? Math.round(
          hero.getBoundingClientRect().height / parseFloat(getComputedStyle(hero).lineHeight),
        )
      : null;
    const bad = links.filter(
      (link) =>
        link.protocol.startsWith("http") &&
        link.origin !== location.origin &&
        (link.protocol !== "https:" ||
          link.target !== "_blank" ||
          !link.rel.includes("noopener") ||
          !link.rel.includes("noreferrer")),
    );
    return {
      path: location.pathname,
      lang: root.lang,
      title: document.title,
      width: innerWidth,
      delta: root.scrollWidth - root.clientWidth,
      h1: headings.length,
      headLines,
      clipped,
      broken: [...document.images].filter((img) => !img.complete || img.naturalWidth === 0).length,
      images: document.images.length,
      badLinks: bad.length,
      forms: document.forms.length,
      fields: [...document.querySelectorAll("form.contact-form [required]")].map(e => e.name),
      links: [
        ...new Set(
          links.filter((link) => link.origin === location.origin).map((link) => link.pathname),
        ),
      ],
      unsafe:
        /([\w.+-]+@[\w-]+\.[a-z]+|\d+[%％]|[0-9]{2,4}-[0-9]{2,4}-[0-9]{4}|株式会社|合同会社|guaranteed results|access_token|開発者用デバッグ)/i.test(
          document.body.innerText,
        ),
    };
  });
  bucket.push(measurement);
  assert.equal(measurement.width, width);
  assert.equal(measurement.path, path);
  assert.equal(measurement.lang, path.slice(1, 3));
  assert.equal(measurement.delta, 0);
  assert.equal(measurement.h1, 1);
  assert.equal(measurement.broken + measurement.badLinks, 0);
  const enquiry = /^\/(ja|en)(\/contact)?$/.test(path);
  assert.equal(measurement.forms, enquiry ? 1 : 0);
  assert.deepEqual(measurement.fields, enquiry ? ["name", "email", "message"] : []);
  assert.equal(measurement.unsafe, false);
  assert.deepEqual(measurement.clipped, []);
  assert.ok(
    measurement.links.every((link) => routes.includes(link)),
    measurement.links.join(","),
  );
  if (measurement.headLines) assert.equal(measurement.headLines, 2);
}

// Axe cannot infer the background behind text over a moving optical film.
// Sample the rendered pixels of the same view with only the text paint hidden.
async function heroContrast(page, path, width) {
  const regions = await page.evaluate(() => {
    const walker = document.createTreeWalker(
      document.querySelector(".film-title"),
      NodeFilter.SHOW_TEXT,
    );
    const regions = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.textContent.trim()) continue;
      const style = getComputedStyle(node.parentElement);
      const color = style.color.match(/\d+/g).slice(0, 3).map(Number);
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (Number(style.fontWeight) >= 700 && size >= 18.67);
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        if (r.width && r.height)
          regions.push({
            tag: node.parentElement.className || node.parentElement.tagName,
            rect: [Math.ceil(r.x), Math.ceil(r.y), Math.floor(r.right), Math.floor(r.bottom)],
            color,
            large,
          });
      }
    }
    return regions;
  });
  assert.ok(regions.length >= 6);
  const hideText = await page.addStyleTag({
    content:
      ".film-title, .film-title * { -webkit-text-fill-color:transparent!important; text-decoration-color:transparent!important; }",
  });
  let pixels;
  try {
    pixels = (await page.screenshot({ type: "png" })).toString("base64");
  } finally {
    await hideText.evaluate((el) => el.remove());
  }
  const readout = await page.evaluate(
    async ({ regions, pixels }) => {
      const source = new Image();
      source.src = "data:image/png;base64," + pixels;
      await source.decode();
      const surface = document.createElement("canvas");
      surface.width = source.naturalWidth;
      surface.height = source.naturalHeight;
      const ctx = surface.getContext("2d");
      ctx.drawImage(source, 0, 0);
      const { data, width, height } = ctx.getImageData(0, 0, surface.width, surface.height);
      const linear = Array.from({ length: 256 }, (_, i) => {
        const v = i / 255;
        return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      const lum = (r, g, b) => 0.2126 * linear[r] + 0.7152 * linear[g] + 0.0722 * linear[b] + 0.05;
      return regions.map(({ tag, color, rect: [x0, y0, x1, y1], large }) => {
        let ratio = 21;
        if (y0 < 0 || y1 > height || x0 < 0 || x1 > width)
          throw Error("Text outside contrast sample");
        const fg = lum(...color);
        for (let y = y0; y < y1; y++) {
          for (let x = x0; x < x1; x++) {
            const p = (y * width + x) * 4;
            const bg = lum(data[p], data[p + 1], data[p + 2]);
            ratio = Math.min(ratio, Math.max(bg, fg) / Math.min(bg, fg));
          }
        }
        return { tag, ratio: Math.floor(ratio * 100) / 100, minimum: large ? 3 : 4.5 };
      });
    },
    { regions, pixels },
  );
  results.heroContrast.push({ path, width, readout });
  for (const { tag, ratio, minimum } of readout)
    assert.ok(ratio >= minimum, tag + " contrast " + ratio);
}

// Inspect the actual backgrounds under painted glyphs. A computed color alone
// doesn't resolve gradients, translucent artwork or video posters in axe.
async function printedContrast(page, path, width, visible) {
  const boxes = await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const list = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      if (!node.textContent.trim() || !parent || parent.closest(
        "noscript,script,style,svg,.sr-only,.skip-link,[hidden],[aria-hidden=true]")) continue;
      const style = getComputedStyle(parent);
      if (style.visibility !== "visible") continue;
      const color = style.color.match(/[0-9.]+/g).map(Number);
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (Number(style.fontWeight) >= 700 && size >= 18.67);
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        if (r.width < 1 || r.height < 1) continue;
        list.push({
          label: node.textContent.trim().slice(0, 32),
          box: [Math.floor(r.left + scrollX), Math.floor(r.top + scrollY),
            Math.ceil(r.right + scrollX), Math.ceil(r.bottom + scrollY)],
          color, min: large ? 3 : 4.5,
        });
      }
    }
    return list;
  });
  const hide = await page.addStyleTag({
    content: "body,body *{-webkit-text-fill-color:transparent!important;text-decoration-color:transparent!important}",
  });
  let hidden;
  try {
    hidden = await page.screenshot({ type: "png", fullPage: true, animations: "disabled" });
  } finally {
    await hide.evaluate((el) => el.remove());
  }
  const raster = (file) => sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [ink, base] = await Promise.all([raster(visible), raster(hidden)]);
  const { height } = base.info;
  assert.equal(base.info.width, width);
  assert.equal(ink.data.length, base.data.length);
  const gamma = Array.from({ length: 256 }, (_, i) => {
    const v = i / 255;
    return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  });
  const luminance = (r, g, b) => .05 + .2126 * gamma[r] + .7152 * gamma[g] + .0722 * gamma[b];
  const readout = [];
  for (const { label, box: [left, top, right, bottom], color, min } of boxes) {
    const fg = luminance(...color);
    let ratio = 21, samples = 0;
    for (let y = Math.max(0, top); y < Math.min(bottom, height); y++) {
      for (let x = Math.max(0, left); x < Math.min(right, width); x++) {
        const n = 3 * (y * width + x);
        const delta = Math.abs(ink.data[n] - base.data[n]) +
          Math.abs(ink.data[n+1] - base.data[n+1]) + Math.abs(ink.data[n+2] - base.data[n+2]);
        if (delta < 36) continue;
        const bg = luminance(base.data[n], base.data[n+1], base.data[n+2]);
        ratio = Math.min(ratio, Math.max(fg, bg) / Math.min(fg, bg));
        samples++;
      }
    }
    if (samples > 0) readout.push({ label, min, ratio: Math.floor(ratio * 100) / 100, samples });
  }
  const misses = readout.filter((s) => s.ratio < s.min);
  const lowest = Math.min(...readout.map((s) => s.ratio));
  console.log("PRINT", path, width, readout.length, lowest, JSON.stringify(misses.slice(0, 4)));
  results.printedContrast.push({ path, width, lowest, readout });
  assert.ok(readout.length > 7 && !misses.length, "Contrast " + path + " " + width + " " + JSON.stringify(misses.slice(0, 3)));
}

async function audit(page, path, width) {
  await page.addScriptTag({ path: axe });
  const run = await page.evaluate(async () => {
    const report = await window.axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    });
    return {
      rules: report.passes.length,
      contrast: report.passes.find((r) => r.id === "color-contrast")?.nodes.length || 0,
      incomplete: report.incomplete.map((r) => [
        r.id,
        r.nodes.map((n) => n.target.join(" ")).slice(0, 15),
      ]),
      violations: report.violations.map((r) => ({
        id: r.id,
        nodes: r.nodes
          .map((n) => [n.target.join(" "), n.failureSummary?.slice(0, 210)])
          .slice(0, 10),
      })),
    };
  });
  results.accessibility.push({ path, width, ...run });
  if (run.violations.length) results.violations.push({ path, width, violations: run.violations });
}

async function checkPublicBuild() {
  let inspected = 0;
  for (const dir of [".next/static", ".next/server/app"]) {
    const files = await readdir(dir, { recursive: true, withFileTypes: true });
    for (const file of files) {
      if (
        !file.isFile() ||
        (!/\.(html|rsc)$/.test(file.name) && !(dir === ".next/static" && file.name.endsWith(".js")))
      )
        continue;
      const source = await readFile(join(file.parentPath, file.name), "utf8");
      // Scan only the output served to visitors. The approved source is an archive.
      assert.ok(!terms.test(source), "Review public copy in " + file.name);
      inspected++;
    }
  }
  assert.ok(inspected > routes.length);
  console.log("Public files inspected", inspected);
}

const ref = (name) => join(process.env.RUNNER_TEMP, "proofs", name + ".png");
async function preview(name, buffer, maxWidth = 1200) {
  const data = await sharp(buffer)
    .resize({ width: maxWidth, withoutEnlargement: true })
    .webp({ quality: 88 })
    .toBuffer();
  await writeFile("review/" + name + ".webp", data);
  if (process.env.REVIEW_IMAGES !== "1") return;
  // Full PNGs and WebPs stay together in the artifact. Keep the log small
  // enough to inspect the critical frames over a remote connection.
  if (!/^(?:desktop-pair|mobile-pair|setting-|guide-ready-|route-|turn-ja-(?:390|1440)-(?:18|58|96|work-half|guide-half|contact(?:-half|-out)?)|enquiry-|spread-contact-pair|fallback-gl-|390-ja-contact|390-en-game|keyboard-ja-)/.test(name)) return;
  const encoded = data.toString("base64");
  const digest = createHash("sha1")
    .update("blob " + data.length + "\0")
    .update(data)
    .digest("hex");
  console.log("ASSET", name + ".webp", encoded.length, digest);
  for (let i = 0; i < encoded.length; i += 3800)
    console.log("BLOCK", name + ".webp", i, encoded.slice(i, i + 3800));
}

async function view(page, name, full = false, stream = false, maxWidth = 1200) {
  const buffer = await page.screenshot({
    type: "png",
    fullPage: full,
    path: "review/" + name + ".png",
    animations: "disabled",
  });
  results.screenshots.push(name);
  if (stream) await preview(name, buffer, maxWidth);
  return buffer;
}

async function comparison(name, source, actual, w, h) {
  const image = await sharp(source).removeAlpha().png().toBuffer();
  const proof = await sharp(image).raw().toBuffer();
  const shot = await sharp(actual).removeAlpha().raw().toBuffer();
  assert.equal(shot.length, proof.length);
  assert.equal(shot.length, w * h * 3);
  const overlay = Buffer.alloc(shot.length);
  const delta = Buffer.alloc(shot.length);
  for (let i = 0; i < shot.length; i++) {
    overlay[i] = Math.round((shot[i] + proof[i]) / 2);
    delta[i] = Math.abs(shot[i] - proof[i]);
  }
  const raw = { width: w, height: h, channels: 3 };
  await sharp(overlay, { raw })
    .png()
    .toFile("review/" + name + "-overlay.png");
  await sharp(delta, { raw })
    .png()
    .toFile("review/" + name + "-diff.png");
  await preview(name + "-diff", await sharp(delta, { raw }).png().toBuffer());
  await preview(name + "-overlay", await sharp(overlay, { raw }).png().toBuffer());
  await writeFile("review/" + name + "-reference.png", image);
  const pair = await sharp({
    create: { width: w * 2 + 8, height: h, channels: 3, background: "#bbb" },
  })
    .composite([
      { input: image, left: 0, top: 0 },
      { input: actual, left: w + 8, top: 0 },
    ])
    .png()
    .toBuffer();
  await writeFile("review/" + name + "-pair.png", pair);
  await preview(name + "-pair", pair, Math.min(1700, w * 2 + 8));
  const areas =
    w > 1000
      ? {
          header: [0, 0, w, 88],
          headline: [88, 236, 732, 447],
          copy: [83, 456, 748, 574],
          cta: [92, 590, 390, 663],
          glass: [755, 90, 1442, 795],
          floor: [0, 792, w, h],
        }
      : {
          header: [0, 0, w, 76],
          headline: [26, 150, 477, 312],
          copy: [26, 316, 481, 419],
          cta: [33, 432, 269, 500],
          glass: [116, 495, 506, 920],
          floor: [0, 920, w, h],
        };
  const diff = {};
  results.regions[name] = {};
  for (const [label, [x0, y0, x1, y1]] of Object.entries(areas)) {
    let sum = 0,
      pixels = 0;
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++)
        for (let c = 0; c < 3; c++) {
          sum += delta[(y * w + x) * 3 + c];
          pixels++;
        }
    diff[label] = +(sum / pixels).toFixed(2);
    results.regions[name][label] = {
      bounds: [x0, y0, x1 - x0, y1 - y0], mean: diff[label],
    };
  }
  console.log("REGIONS", name, JSON.stringify(diff));
}

async function references() {
  for (const [width, height, name] of [
    [1586, 992, "desktop"],
    [506, 1024, "mobile"],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 1,
      reducedMotion: "reduce",
      locale: "ja-JP",
    });
    observe(page);
    await open(page, "/ja");
    // Reduced motion uses the real poster at time zero. Match the live chrome
    // by also taking a time-zero capture with normal motion below.
    await view(page, name + "-static", false, false);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.waitForFunction(() => document.querySelector("video")?.readyState >= 2);
    await page.evaluate(async () => {
      const video = document.querySelector("video");
      video.pause();
      video.currentTime = 0;
      await new Promise((r) => video.addEventListener("seeked", r, { once: true }));
    });
    await page.waitForTimeout(120);
    const frame = await view(page, name + "-actual", false, true, 1586);
    const expected =
      name === "desktop"
        ? await readFile(ref("night"))
        : await sharp(ref("mobile")).extract({ left: 0, top: 0, width, height }).png().toBuffer();
    await comparison(name, expected, frame, width, height);
    const metrics = await page.evaluate(() =>
      [
        ".brand-mark",
        ".studio-name",
        "h1",
        ".film-deck",
        ".film-title .line-link",
        ".cinema",
        ".sapphire",
      ].map((q) => {
        const target = document.querySelector(q);
        const { x, y, width, height } = target.getBoundingClientRect();
        return [q, ...[x, y, width, height].map(Math.round), getComputedStyle(target).fontSize];
      }),
    );
    results.heroAnchors[name] = metrics;
    console.log("METRICS", name, JSON.stringify(metrics));
    const lines = await page
      .locator(".film-deck")
      .evaluate((el) => Math.round(el.offsetHeight / parseFloat(getComputedStyle(el).lineHeight)));
    assert.equal(lines, name === "desktop" ? 2 : 3);
    const distance = await page.evaluate(
      () =>
        document.querySelector(".prologue").offsetHeight -
        document.querySelector(".film").offsetHeight,
    );
    for (const [key, position] of [
      ["peek", 0.2],
      ["turn", 0.33],
      ["drop", 0.48],
      ["catch", 0.55],
      ["exit", 0.62],
      ["release", 0.68],
      ["bridge", 0.82],
    ]) {
      await page.evaluate((y) => scrollTo({ top: y, behavior: "instant" }), distance * position);
      await page.waitForTimeout(220);
      await view(page, name + "-" + key, false, true, 1000);
    }
    await page.close();
  }
}

// A six-panel desktop study and two portrait panels accompany the hero.
async function editorialComparisons() {
  const panels = [
    ["home", 7, 7, ""],
    ["work", 660, 7, "/creations"],
    ["detail", 7, 405, "/creations/business-web-mobile"],
    ["services", 660, 405, "/services"],
    ["guide", 7, 803, "/about"],
    ["contact", 660, 803, "/contact"],
    ["mobile-work", 515, 0, "/creations"],
    ["mobile-guide", 1030, 0, "/about"],
  ];
  for (const [name, left, top, suffix] of panels) {
    const mobile = name.startsWith("mobile");
    const width = mobile ? 506 : 645,
      height = mobile ? 1024 : 390;
    const scale = mobile ? 1 : 2;
    const page = await browser.newPage({
      viewport: { width: width * scale, height: height * scale },
      deviceScaleFactor: 1,
      reducedMotion: suffix ? "reduce" : "no-preference",
      locale: "ja-JP",
    });
    observe(page);
    await open(page, "/ja" + suffix);
    if (!suffix) {
      await page.waitForFunction(() => document.querySelector("video")?.readyState >= 2);
      await page.locator("video").evaluate((v) => {
        v.pause();
        v.currentTime = 0;
      });
    }
    await page.waitForTimeout(140);
    if (name === "detail") await checkInventoryHeadline(page);
    const actual = await view(page, "spread-" + name);
    const shot = await sharp(actual).resize(width, height).png().toBuffer();
    const basePanel = await sharp(ref(mobile ? "mobile" : "artboard"))
      .extract({ left, top, width, height })
      .removeAlpha()
      .png()
      .toBuffer();
    const pair = await sharp({
      create: { width: 2 * width + 8, height, channels: 3, background: "#a4adba" },
    })
      .composite([
        { input: basePanel, left: 0, top: 0 },
        { input: shot, left: width + 8, top: 0 },
      ])
      .png()
      .toBuffer();
    await writeFile("review/spread-" + name + "-pair.png", pair);
    await preview("spread-" + name + "-pair", pair, 2 * width + 8);
    const a = await sharp(basePanel).raw().toBuffer(),
      b = await sharp(shot).removeAlpha().raw().toBuffer();
    assert.equal(a.length, b.length);
    const overlay = Buffer.alloc(a.length),
      diff = Buffer.alloc(a.length);
    for (let i = 0; i < a.length; i++) {
      overlay[i] = Math.round((a[i] + b[i]) / 2);
      diff[i] = Math.abs(a[i] - b[i]);
    }
    const raw = { width, height, channels: 3 };
    await sharp(overlay, { raw })
      .png()
      .toFile("review/spread-" + name + "-overlay.png");
    await sharp(diff, { raw })
      .png()
      .toFile("review/spread-" + name + "-diff.png");
    await page.close();
  }
}
async function testFilteredResults(lang, width) {
  const page = await browser.newPage({
    viewport: { width, height: width === 390 ? 844 : 900 },
    reducedMotion: "reduce",
  });
  observe(page);
  await open(page, "/" + lang + "/creations");
  const links = page.locator(".work-list a");
  const labels = async () =>
    links.evaluateAll((all) =>
      all.map((link) => [
        link.pathname.split("/").at(-1),
        link.querySelector(".work-name").textContent,
        link.querySelector(".work-deck").textContent,
      ]),
    );
  const initial = await labels();
  assert.equal(initial.length, 6);
  assert.equal(new Set(initial.map((item) => item[2])).size, 6);
  assert.match(initial[5][2], /対戦|match/);
  const groups = [[0, 3], [1, 4], [2], [5], [0, 1, 2, 3, 4, 5]];
  for (const [i, ids] of groups.entries()) {
    await page
      .locator(".filters button")
      .nth((i + 1) % 5)
      .click();
    await page.waitForFunction(
      (n) => document.querySelectorAll(".work-list a").length === n,
      ids.length,
    );
    assert.deepEqual(
      await labels(),
      ids.map((index) => initial[index]),
    );
    assert.ok(
      (await page.locator(".front-print").getAttribute("href")).endsWith("/" + initial[ids[0]][0]),
    );
    if (i === 3 && (width === 390 || width === 1440))
      await view(page, width + "-" + lang + "-game", true, true, 940);
    for (const locator of [links.first(), page.locator(".work-foot .line-link")]) {
      await locator.click({ trial: true, timeout: 2000 });
      assert.equal(
        await locator.evaluate((link) => {
          const box = link.getBoundingClientRect();
          return (
            document
              .elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
              ?.closest("a") === link
          );
        }),
        true,
        "Filtered item or service link obscured at " + width,
      );
    }
  }
  await page.close();
}
async function fallbackChecks() {
  for (const width of [390, 1440]) {
    await check("refused autoplay " + width, async () => {
      const page = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 900 },
      });
      await page.addInitScript(() => {
        const play = HTMLMediaElement.prototype.play;
        let first = true;
        HTMLMediaElement.prototype.play = function () {
          if (first) {
            first = false;
            return Promise.reject(new DOMException("Autoplay denied", "NotAllowedError"));
          }
          return play.call(this);
        };
      });
      await open(page, "/ja");
      await page.waitForSelector('.prologue[data-fallback="true"]');
      await page.evaluate(() => scrollTo({ top: 40, behavior: "instant" }));
      await page.waitForSelector('.prologue[data-entered="false"]');
      assert.equal(await page.locator(".prologue").getAttribute("data-entered"), "false");
      await page.locator(".film-title a").click({ trial: true });
      assert.equal(await page.locator(".film-control,.timeline,.toggle-film,video[controls]").count(), 0);
      await page.locator(".film-title a").click();
      await page.waitForURL(base + "/ja/creations");
      await page.close();
    });
  }
  for (const lang of ["ja", "en"]) {
    await check("no script touch menu and enquiry fallback " + lang, async () => {
      const page = await browser.newPage({
        javaScriptEnabled: false,
        viewport: { width: 390, height: 844 },
      });
      await page.goto(base + "/" + lang);
      assert.equal(
        await page
          .locator(".menu-toggle:visible,.film-control:visible,.contact-form:visible")
          .count(),
        0,
      );
      await page.locator(".menu-fallback").click();
      await page.waitForURL(base + "/" + lang + "#footer-nav");
      await page.locator("#footer-nav a").last().click();
      await page.waitForURL(base + "/" + lang + "/contact");
      assert.ok(await page.locator(".contact-form").isHidden());
      assert.match(await page.locator(".contact-section").innerText(), /JavaScript/);
      await page.close();
    });
    for (const [w, h] of [
      [667, 375],
      [844, 390],
      [720, 450],
      [1366, 640],
      [1440, 720],
    ]) {
      await check("landscape CTA " + lang + " " + w, async () => {
        const page = await browser.newPage({
          viewport: { width: w, height: h },
          reducedMotion: "no-preference",
        });
        observe(page);
        await open(page, "/" + lang);
        await page.waitForFunction(() => document.querySelector("video").currentTime > 0);
        const action = page.locator(".film-title .line-link");
        if (w === 844 && lang === "ja") await view(page, "landscape", false, true);
        await action.scrollIntoViewIfNeeded();
        await page.waitForTimeout(180);
        assert.equal(await action.evaluate((el) => +getComputedStyle(el).opacity), 1);
        assert.equal(
          await page.locator(".film-title").evaluate((el) => +getComputedStyle(el).opacity),
          1,
        );
        await action.click();
        await page.waitForURL(base + "/" + lang + "/creations");
        await page.close();
      });
    }
    for (const width of [390, 701, 768, 960, 961, 1024, 1440, 1920]) {
      await check("captions, filter links and CTA " + lang + " " + width, () =>
        testFilteredResults(lang, width),
      );
    }
  }
}

async function layouts(width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    reducedMotion: "reduce",
    locale: "ja-JP",
  });
  observe(page);
  for (const path of routes) {
    await check("layout " + width + path, async () => {
      await open(page, path);
      const name = width + path.replaceAll("/", "-");
      const print = width === 1440 || width === 390;
      const home = path.length === 3;
      const stream =
        (print &&
          (home ||
            path === "/ja/creations" ||
            path === "/ja/about" ||
            path === "/ja/contact" ||
            path === "/ja/services" ||
            path === "/ja/creations/business-web-mobile" ||
            path === "/en/creations" ||
            path === "/en/contact")) ||
        (home && width === 768);
      if (print || stream) {
        const frame = await view(page, name, true, stream, width === 1440 ? 930 : width);
        if (print) await check("pixel contrast " + width + path, () => printedContrast(page, path, width, frame));
      }
      if (home) await check("home contrast " + width + path, () => heroContrast(page, path, width));
      await check("dimensions " + width + path, () =>
        verifyLayout(page, path, width, results.layouts),
      );
      if (print) {
        await audit(page, path, width);
        const next = (path.startsWith("/ja") ? "/en" : "/ja") + path.slice(3);
        const toggle = page.locator(".site-header .language-switch a:not([aria-current])");
        await toggle.click();
        await page.waitForURL(base + next);
        await ready(page);
        assert.equal(await page.locator("html").getAttribute("lang"), next.slice(1, 3));
        results.toggles.push([width, path, next]);
      }
    });
  }
  await page.close();
}
async function boundaries() {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  observe(page);
  for (const [w, h] of [
    [320, 690],
    [360, 780],
    [499, 880],
    [500, 920],
    [700, 980],
    [701, 980],
    [800, 600],
    [960, 720],
    [961, 780],
    [1024, 768],
    [1280, 720],
    [1920, 1080],
    [2320, 1160],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    for (const lang of ["ja", "en"])
      for (const suffix of ["", "/creations", "/contact"]) {
        const path = "/" + lang + suffix;
        await check("boundary " + w + path, async () => {
          await open(page, path);
          if (!suffix) {
            assert.equal(await page.locator(".toggle-film:visible").count(), 0);
            assert.equal(await page.locator("video").getAttribute("src"), null);
            await check("contrast " + w + path, () => heroContrast(page, path, w));
          }
          await verifyLayout(page, path, w, results.boundaries);
        });
      }
  }
  await page.close();
}
async function reviewRedirects() {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  observe(page);
  for (const lang of ["ja", "en"]) {
    for (const legacy of [
      "/blog",
      "/blog/example",
      "/apps",
      ...products.map((id) => "/apps/" + id),
    ]) {
      await check("unlisted " + lang + legacy, async () => {
        const res = await page.goto(base + "/" + lang + legacy);
        assert.ok(res.ok());
        await ready(page);
        assert.equal(new URL(page.url()).pathname, "/" + lang + "/creations");
        assert.doesNotMatch(await page.locator("body").innerText(), terms);
      });
    }
  }
  await page.close();
}
async function journeys(lang, mobile) {
  const root = "/" + lang;
  const directory = root + "/creations";
  const label = lang + (mobile ? " touch" : " desktop");
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    hasTouch: mobile,
    isMobile: mobile,
    reducedMotion: "reduce",
    locale: lang === "ja" ? "ja-JP" : "en-US",
  });
  observe(page);
  const nav = mobile ? ".mobile-nav" : ".desktop-nav";
  const menu = page.locator(".menu-toggle");
  async function go(path, locator) {
    if (locator) await page.locator(locator).first().click();
    await page.waitForURL(base + path, { timeout: 6000 });
    await ready(page);
  }
  await check("skip link and focus " + label, async () => {
    await open(page, root);
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(":focus").getAttribute("href"), "#main-content");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => document.activeElement?.id === "main-content");
  });
  await check("home CTA, back, forward " + label, async () => {
    await open(page, root);
    await go(directory, ".film-title .line-link");
    await page.goBack();
    await go(root);
    await page.goForward();
    await go(directory);
  });
  if (mobile)
    await check("menu trap, Escape and history " + label, async () => {
      await open(page, root);
      await menu.focus();
      await page.keyboard.press("Enter");
      await page.locator(".mobile-nav").waitFor();
      assert.equal(await page.locator("main").evaluate((e) => e.inert), true);
      await page.keyboard.press("Tab");
      assert.equal(await page.locator(":focus").getAttribute("href"), directory);
      await page.locator(".mobile-nav a").last().focus();
      await page.keyboard.press("Tab");
      assert.ok(await page.locator(".wordmark:focus").count());
      await page.keyboard.press("Escape");
      await page.locator(".mobile-nav").waitFor({ state: "hidden" });
      assert.equal(await page.locator(".menu-toggle:focus").count(), 1);
      assert.equal(await page.locator("main").evaluate((e) => e.inert), false);
      await menu.tap();
      await menu.tap();
      assert.equal(await menu.getAttribute("aria-expanded"), "false");
    });
  await check("all filters, keyboard, history and language " + label, async () => {
    await open(page, directory);
    const buttons = page.locator(".filters button");
    const rows = page.locator(".work-list li");
    assert.equal(await rows.count(), 6);
    for (const [i, n] of [
      [1, 2],
      [2, 2],
      [3, 1],
      [4, 1],
      [0, 6],
      [4, 1],
    ]) {
      await buttons.nth(i).focus();
      await page.keyboard.press("Enter");
      await page.waitForFunction((n) => document.querySelectorAll(".work-list li").length === n, n);
      assert.equal(await rows.count(), n);
      assert.equal(await buttons.nth(i).getAttribute("aria-pressed"), "true");
    }
    await page.goBack();
    await page.waitForFunction(() => document.querySelectorAll(".work-list li").length === 6);
    await page.goForward();
    await page.waitForFunction(() => document.querySelectorAll(".work-list li").length === 1);
    assert.equal(
      await page.locator(".work-list a").first().getAttribute("href"),
      directory + "/web-card-game",
    );
    const translated = (lang === "ja" ? "/en" : "/ja") + "/creations?filter=game";
    await go(translated, ".site-header .language-switch a:not([aria-current])");
    await page.waitForFunction(() => document.querySelectorAll(".work-list li").length === 1);
    await go(directory + "?filter=game", ".site-header .language-switch a:not([aria-current])");
    await page.waitForFunction(() => document.querySelectorAll(".work-list li").length === 1);
    await go(directory + "/web-card-game", ".work-list a");
    assert.doesNotMatch(await page.locator("main").textContent(), terms);
    await page.locator("summary").click();
    assert.ok(await page.locator("details[open]").count());
    await go(directory + "/" + work[0], ".next-work");
    await go(directory, ".back-link");
    await page.locator(".work-list a").nth(1).focus();
    await page.waitForFunction(() =>
      document.querySelector(".front-print")?.pathname.endsWith("workflow-automation"),
    );
    if (!mobile) {
      await page.locator(".work-list a").nth(3).hover();
      await page.waitForFunction(() =>
        document.querySelector(".front-print")?.pathname.endsWith("recruitment-matching"),
      );
    }
  });
  await check("navigation and related work " + label, async () => {
    await open(page, root);
    if (mobile) await menu.tap();
    await go(root + "/services", nav + " a[href='" + root + "/services']");
    if (mobile) assert.equal(await menu.getAttribute("aria-expanded"), "false");
    await page.locator(".task-links a").nth(2).click();
    await page.waitForURL(base + root + "/services#automation");
    await go(directory + "/" + work[1], "#automation a");
    if (mobile) await menu.tap();
    await go(root + "/about", nav + " a[href='" + root + "/about']");
    await go(root + "/contact", ".guide-page .line-link");
  });
  await check("isolated contact and return " + label, async () => {
    await open(page, root + "/contact");
    await page.locator(".contact-form[data-state='unavailable']").waitFor();
    assert.equal(await page.locator(".contact-field [required]").count(), 3);
    assert.equal(await page.locator(".send-enquiry").isDisabled(), true);
    assert.equal(await page.locator("a[download],a[href^='mailto:']").count(), 0);
    await page.locator(".contact-retry").click();
    await page.locator(".contact-form[data-state='unavailable']").waitFor();
    await go(root + "/services", ".page-outro .line-link");
    if (mobile) await menu.tap();
    await go(root + "/contact", nav + " a[href='" + root + "/contact']");
  });
  await page.close();
}

async function checkFilm(mobile) {
  const width = mobile ? 390 : 1440,
    height = mobile ? 844 : 900;
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: mobile,
    isMobile: mobile,
    reducedMotion: "no-preference",
  });
  observe(page);
  await check("film playback " + width, async () => {
    await open(page, "/ja");
    const v = page.locator("video");
    await page.exposeFunction("reportPlayback", (state) => console.log("PLAYBACK", width, state));
    await v.evaluate((el) => {
      for (const event of ["play", "playing", "pause", "error", "ended", "seeking", "seeked"]) {
        el.addEventListener(event, () =>
          window.reportPlayback(
            [
              event,
              +el.currentTime.toFixed(2),
              scrollY,
              el.paused,
              document.querySelector(".prologue")?.dataset.fallback,
            ].join(" "),
          ),
        );
      }
    });
    await page.waitForFunction(() => document.querySelector("video")?.currentTime > 0.18);
    const attrs = await v.evaluate((v) => [
      v.loop,
      v.muted,
      v.duration,
      v.videoWidth,
      v.videoHeight,
    ]);
    assert.deepEqual(attrs, [true, true, 12, mobile ? 506 : 1586, mobile ? 1024 : 992]);
    const initial = await page.locator(".sapphire").getAttribute("style");
    await page.waitForTimeout(600);
    assert.notEqual(initial, await page.locator(".sapphire").getAttribute("style"));
    await heroContrast(page, "/ja/playing", width);
    assert.equal(await page.locator(".film-control,.timeline,.toggle-film,video[controls]").count(), 0);
    const motion = await page.evaluate(async () => {
      const video = document.querySelector("video");
      video.pause();
      const snapshots = [];
      for (const sec of [0, 1.5, 3.5, 5, 8.25, 10.5, 11.999]) {
        await new Promise((resolve) => {
          video.addEventListener("seeked", resolve, { once: true });
          video.currentTime = sec;
        });
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        snapshots.push([".studio-name", ".film-title h1", ".film-deck", ".film-title a"].map((q) =>
          +document.querySelector(q).getBoundingClientRect().top.toFixed(2)));
      }
      await video.play();
      return snapshots;
    });
    const ranges = motion[0].map((_,i) => {
      const ys = motion.map(row => row[i]);
      return +(Math.max(...ys) - Math.min(...ys)).toFixed(2);
    });
    console.log("TYPE_MOTION", width, JSON.stringify({ranges, motion}));
    assert.ok(ranges[1] > 4 && ranges[1] < 24 && ranges[2] > 2 && ranges[2] < 16);
    assert.equal(ranges[3], 0);
    assert.ok(motion[0].every((v, i) => Math.abs(v - motion.at(-1)[i]) < .15));
    await v.evaluate((v) => {
      v.currentTime = 11.63;
    });
    await page.waitForFunction(() => document.querySelector("video").currentTime < 1.5);
    assert.ok(await v.evaluate((v) => !v.paused && !v.ended));
    if (!mobile) {
      await page.mouse.move(1170, 460);
      await page.waitForFunction(() => document.querySelector(".pointer.follow"));
    }
    await page.evaluate(() =>
      scrollTo({
        top: document.querySelector(".prologue").offsetHeight * 0.23,
        behavior: "instant",
      }),
    );
    await page.waitForFunction(
      () => Number(getComputedStyle(document.querySelector(".aperture")).opacity) > 0.1,
    );
    assert.equal(await page.locator(".prologue button,.film-tools [role=progressbar]").count(), 0);
    await page.waitForFunction(() => !document.querySelector("video").paused);
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: "instant" }));
    await page.waitForFunction(() => document.querySelector("video").paused);
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForFunction(() => !document.querySelector("video").paused);
    await page.waitForFunction(() => document.querySelector("video").currentTime > 0.15);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
    await page.waitForFunction(() => document.querySelector("video").paused);
    assert.equal(await page.locator(".toggle-film:visible").count(), 0);
    await page.waitForFunction(() => [".studio-name",".film-title h1",".film-deck"].every(selector =>
      getComputedStyle(document.querySelector(selector)).transform === "none"));
    console.log("FILM_OK", width, attrs.join(","));
  });
  await page.close();
}
async function motionChoice(width, height, lang) {
  const phone = width < 600;
  const page = await browser.newPage({
    viewport: { width, height }, hasTouch: phone, isMobile: phone, locale: lang,
    reducedMotion: "no-preference",
  });
  observe(page);
  await check("motion choice, focus and reload " + lang + "-" + width, async () => {
    await open(page, "/" + lang);
    await page.waitForFunction(() => document.querySelector("video").currentTime > .08);
    const setting = page.getByRole("button", {
      name: lang === "ja" ? "動きを減らす" : "Reduce motion", exact: true,
    });
    const choose = async (on) => {
      await setting.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
      const y = await setting.evaluate(el => el.getBoundingClientRect().top);
      if (phone) await setting.tap();
      else {
        await setting.focus();
        await page.keyboard.press("Space");
        assert.ok(await setting.evaluate(el => el === document.activeElement));
      }
      await page.waitForFunction(on =>
        document.querySelector(".motion-setting").getAttribute("aria-pressed") === String(on) &&
        !!document.querySelector(".story[data-depth]") !== on &&
        !!document.querySelector("video").getAttribute("src") !== on, on);
      const after = await setting.evaluate(el => el.getBoundingClientRect().top);
      assert.ok(after >= 0 && after < height - 24 && Math.abs(after - y) < 3,
        "Motion switch moved " + JSON.stringify([y, after]));
    };
    await choose(true);
    if (lang === "ja") await view(page, "setting-" + width, false, true, 920);
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForFunction(() => scrollY === 0 &&
      getComputedStyle(document.querySelector(".film h1")).transform === "none" &&
      document.querySelector("video").paused && document.querySelector(".passage").hidden);
    await page.reload({ waitUntil: "load" });
    await ready(page);
    await page.waitForSelector('html[data-static] .motion-setting[aria-pressed="true"]');
    assert.equal(await page.locator("video").getAttribute("src"), null);
    assert.equal(await page.locator(".story[data-depth]").count(), 0);
    await choose(false);
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForFunction(() => scrollY === 0 && document.querySelector("video").currentTime > .08 &&
      getComputedStyle(document.querySelector(".film h1")).transform !== "none");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.locator(".motion-setting").waitFor({ state: "hidden" });
    await page.waitForFunction(() => !document.querySelector(".story[data-depth]") &&
      !document.querySelector("video").getAttribute("src"));
    console.log("MOTION_SETTING", lang, width, "quiet, reload, resume, system preference");
  });
  await page.close();
}
async function resilience() {
  for (const width of [1440, 390]) {
    await check("poster without media " + width, async () => {
      const page = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 900 },
      });
      await page.route("**/*.mp4", (route) => route.abort("failed"));
      await open(page, "/ja");
      await page.waitForFunction(() => !document.querySelector(".toggle-film"));
      await page.evaluate(() => scrollTo({ top: 40, behavior: "instant" }));
      await page.waitForSelector('.prologue[data-entered="false"][data-fallback="true"]');
      assert.equal(await page.locator(".prologue").getAttribute("data-entered"), "false");
      assert.match(
        await page.locator(".cinema").evaluate((e) => getComputedStyle(e).backgroundImage),
        /webp/,
      );
      await page.locator(".film-title a").click();
      await page.waitForURL(base + "/ja/creations");
      await page.close();
    });
  }
  for (const lang of ["ja", "en"]) {
    await check("no script navigation " + lang, async () => {
      const page = await browser.newPage({
        javaScriptEnabled: false,
        viewport: { width: 1440, height: 900 },
      });
      const res = await page.goto(base + "/" + lang);
      assert.equal(res.status(), 200);
      await page.locator(".film-title .line-link").click();
      await page.waitForURL(base + "/" + lang + "/creations");
      assert.equal(await page.locator(".work-list li").count(), 6);
      await page.close();
    });
    await check("200 percent reflow " + lang, async () => {
      // Halve the CSS viewport and double device scale. Preserve the original
      // 1440 x 900 backing surface, equivalent to browser zoom for layout.
      const page = await browser.newPage({
        viewport: { width: 720, height: 450 },
        deviceScaleFactor: 2,
        reducedMotion: "reduce",
      });
      const measures = [];
      for (const suffix of ["", "/creations", "/services", "/about", "/contact"]) {
        const path = "/" + lang + suffix;
        await open(page, path);
        await verifyLayout(page, path, 720, measures);
        const button = page.locator(".menu-toggle");
        await button.focus();
        await page.keyboard.press("Space");
        await page.locator(".mobile-nav").waitFor();
        await page.keyboard.press("Escape");
        assert.equal(await page.locator(".menu-toggle:focus").count(), 1);
      }
      await view(page, lang + "-double", true, false);
      await page.close();
    });
    await check("home links, fragments and keyboard " + lang, async () => {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
        reducedMotion: "reduce",
      });
      observe(page);
      await open(page, "/" + lang);
      await page.locator(".down").focus();
      await page.keyboard.press("Enter");
      await page.waitForURL(base + "/" + lang + "#selected");
      await page.locator(".home-services .task-links a").nth(1).click();
      await page.waitForURL(base + "/" + lang + "/services#mobile");
      await page.waitForFunction(
        () => document.querySelector("#mobile")?.getBoundingClientRect().top < innerHeight,
      );
      const alt = lang === "en" ? "ja" : "en";
      await page.locator(".site-header .language-switch a:not([aria-current])").click();
      await page.waitForURL(base + "/" + alt + "/services#mobile");
      await open(page, "/" + lang);
      await page.locator(".home-guide .line-link").click();
      await page.waitForURL(base + "/" + lang + "/about");
      await open(page, "/" + lang);
      await page.locator(".contact-link").click();
      await page.waitForURL(base + "/" + lang + "/contact");
      await page.close();
    });
  }
}

// Simulate entering the guide before the remote graphic has decoded. Its
// responsive picture must reserve the correct optical axis in either layout.
async function delayedGuideImage(width, height) {
  const page = await browser.newPage({
    viewport: { width, height }, hasTouch: width < 600, isMobile: width < 600,
    locale: "ja", reducedMotion: "no-preference",
  });
  observe(page);
  let resume;
  const paused = new Promise((resolve) => { resume = resolve; });
  let requested = false;
  await page.route(/\/optics\/steps(-mobile)?\.webp$/, async (route) => {
    requested = true;
    await paused;
    await route.continue();
  });
  try {
    await check("reserve guide image " + width, async () => {
      await page.goto(base + "/ja", { waitUntil: "domcontentloaded" });
      await page.waitForSelector(".story[data-depth]");
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const read = () => page.locator("#guide .prisms img").evaluate((img) =>
        [img.clientWidth, img.clientHeight, img.naturalWidth, img.getAttribute("loading")]);
      const before = await read();
      assert.ok(requested, "Guide image must be requested before scrolling");
      assert.equal(before[3], "eager");
      assert.equal(before[2], 0);
      const ratio = width <= 700 ? 467 / 240 : 802 / 140;
      assert.ok(Math.abs(before[0] / ratio - before[1]) <= 1);
      await page.locator("#guide").evaluate((chapter) => scrollTo({
        top: chapter.getBoundingClientRect().top + scrollY - innerHeight * .46, behavior: "instant",
      }));
      await page.waitForSelector('.passage[data-scene="2"]:not([hidden])');
      resume();
      await page.locator("#guide .prisms img").evaluate((img) => img.decode());
      const after = await read();
      assert.deepEqual(before.slice(0, 2), after.slice(0, 2));
      assert.equal(after[2], width <= 700 ? 467 : 802);
      console.log("GUIDE_RESERVE", width, JSON.stringify([before, after]));
      await view(page, "guide-ready-" + width, false, true, 940);
    });
  } finally {
    resume();
    await page.close();
  }
}

// Route changes should play the short version once. Never hold a click, or
// restart the dive when navigating history, tabbing or reading a fragment.
async function opticalNavigation(width, height, lang) {
  const root = "/" + lang;
  const page = await browser.newPage({
    viewport: { width, height }, locale: lang,
    isMobile: width < 600, hasTouch: width < 600, reducedMotion: "no-preference",
  });
  observe(page);
  await check("page transition and interruption " + lang + "-" + width, async () => {
    await open(page, root);
    await page.waitForSelector(".story[data-depth]");
    await page.evaluate(() => {
      const lens = document.querySelector(".passage");
      window.observedLenses = [];
      window.routeHeaders = [];
      const log = new MutationObserver(() => {
        if (lens.hidden || window.observedLenses.includes(location.pathname)) return;
        const header = document.querySelector(".site-header");
        const mask = getComputedStyle(header, "::before");
        window.routeHeaders.push({
          ink: getComputedStyle(header).color,
          opacity: Number(mask.opacity),
          covers: parseFloat(mask.height) >= header.offsetHeight,
          gradient: mask.backgroundImage.startsWith("linear-gradient"),
        });
        window.observedLenses.push(location.pathname);
      });
      log.observe(lens, { attributes: true, attributeFilter: ["hidden", "data-scene"] });
    });
    const list = root + "/creations";
    await page.locator(".film-title .line-link").click();
    await page.waitForURL(base + list);
    await page.waitForFunction((path) => window.observedLenses?.includes(path), list);
    const stop = async () => page.waitForFunction(() =>
      document.querySelector(".passage").hidden && !document.querySelector(".inner-page")?.style.transform);
    await stop();
    const details = list + "/business-web-mobile";
    await page.locator(".work-list a").first().click();
    await page.waitForURL(base + details);
    await page.waitForFunction((path) => window.observedLenses?.includes(path), details);
    if (lang === "ja") await view(page, "route-" + width, false, true, 940);
    const headers = await page.evaluate(() => window.routeHeaders);
    console.log("ROUTE_HEADER", width, lang, JSON.stringify(headers));
    assert.equal(headers.length, 2);
    for (const head of headers)
      assert.deepEqual(head, { ink: "rgb(5, 20, 44)", opacity: 1, covers: true, gradient: true });
    await page.keyboard.press("Tab");
    await stop();
    await page.waitForFunction(() =>
      getComputedStyle(document.querySelector(".site-header"), "::before").opacity === "0");
    if (lang === "ja") await view(page, "route-" + width + "-landed", false, true, 940);
    await page.goBack();
    await page.waitForURL(base + list);
    await page.waitForSelector(".work-page");
    await stop();
    await page.locator(".work-list a").first().focus();
    await page.evaluate(() => { window.observedLenses = []; });
    await page.keyboard.press("Enter");
    await page.waitForURL(base + details);
    await page.waitForSelector(".case-page");
    await page.waitForTimeout(100);
    assert.deepEqual(await page.evaluate(() => window.observedLenses), []);
    assert.ok(await page.locator(".passage").evaluate((e) => e.hidden));
  });
  await page.close();
}

// Exercise a series of same-width viewport changes during projection.
// This checks resource reuse, independent of any specific phone toolbar.
async function phoneHeightChanges() {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, locale: "ja", hasTouch: true,
    isMobile: true, reducedMotion: "no-preference",
  });
  observe(page);
  await check("phone height changes inside the tunnel", async () => {
    await open(page, "/ja");
    await page.waitForSelector(".story[data-depth]");
    await page.waitForFunction(() => document.querySelector("video").currentTime > .08);
    const samples = [];
    for (const height of [844, 809, 775, 730, 770, 806, 844]) {
      await page.setViewportSize({ width: 390, height });
      await page.locator("#work").evaluate(el => scrollTo({
        top: scrollY + el.getBoundingClientRect().top - innerHeight * .46,
        behavior: "instant",
      }));
      await page.waitForFunction(h => {
        const gate = document.querySelector(".passage");
        return innerHeight === h && !gate.hidden && gate.dataset.scene === "0" &&
          Math.abs(parseFloat(gate.style.getPropertyValue("--y")) - h / 2) < 8 &&
          document.elementFromPoint(195, h / 2)?.closest(".chapter")?.id === "work";
      }, height);
      samples.push(await page.locator(".passage canvas").evaluate(c => [
        innerHeight, c.width, c.height, c.parentElement.dataset.optics, c.clientHeight,
        document.documentElement.scrollWidth,
      ]));
    }
    console.log("PHONE_RESIZE", JSON.stringify(samples));
    assert.ok(samples.every(([h, w, b, mode, client, width]) =>
      width === 390 && mode === samples[0][3] &&
      (mode === "light" || (client === h && w === samples[0][1] && b === samples[0][2]))));
  });
  await page.close();
}

// The scripted station checks verify geometry. Drive the browser's physical
// input path as well, reversing without lifting the finger in the first ring.
async function manualScroll(width, height) {
  const touch = width < 600;
  const page = await browser.newPage({
    viewport: { width, height }, isMobile: touch, hasTouch: touch, locale: "ja",
    reducedMotion: "no-preference",
  });
  observe(page);
  await check("native " + (touch ? "swipe" : "wheel") + " reversal", async () => {
    await open(page, "/ja");
    await page.waitForSelector(".story[data-depth]");
    await page.waitForFunction(() => document.querySelector("video").currentTime > .08);
    await page.locator("#work").evaluate((el) => scrollTo({
      top: el.getBoundingClientRect().top + scrollY - innerHeight * .74, behavior: "instant",
    }));
    await page.waitForSelector('.passage[data-scene="0"]:not([hidden])');
    const read = () => page.evaluate(() => {
      const lens = document.querySelector(".passage");
      return [scrollY, parseFloat(lens.style.getPropertyValue("--r")), lens.hidden];
    });
    const start = await read();
    if (!touch) await page.evaluate(() => {
      const lens = document.querySelector(".passage");
      const trail = window.wheelTrace = [];
      const watch = () => {
        const r = +parseFloat(lens.style.getPropertyValue("--r")).toFixed(2);
        if (trail.at(-1)?.[1] !== r) trail.push([scrollY, r]);
      };
      watch();
      new MutationObserver(watch).observe(lens, { attributes: true, attributeFilter: ["style"] });
    });
    const session = touch ? await page.context().newCDPSession(page) : null;
    const finger = async (type, y) => {
      await session.send("Input.dispatchTouchEvent", {
        type, touchPoints: y ? [{ id: 1, x: 160, y, radiusX: 4, radiusY: 4 }] : [],
      });
    };
    if (touch) {
      await finger("touchStart", 628);
      for (const y of [598, 562, 502, 440, 388]) await finger("touchMove", y);
    } else {
      await page.mouse.move(width / 2, height / 2);
      await page.mouse.wheel(0, 240);
    }
    const wait = (initial, direction) => page.waitForFunction(([position, r, sign]) => {
      const lens = document.querySelector(".passage");
      return !lens.hidden && (scrollY - position) * sign > 130 &&
        (parseFloat(lens.style.getPropertyValue("--r")) - r) * sign > 10;
    }, [initial[0], initial[1], direction]);
    await wait(start, 1);
    if (!touch) {
      await page.waitForFunction(() => window.wheelTrace.length >= 4);
      const motion = await page.evaluate(() => window.wheelTrace);
      console.log("WHEEL_GLIDE", width, JSON.stringify(motion));
      // A single wheel step must produce multiple in-between lens positions
      // without a single write to the native scroll offset by the camera.
      assert.ok(motion.length >= 4 && motion.slice(1).every((row, i) => row[1] >= motion[i][1]));
    }
    const during = await read();
    if (touch) {
      for (const y of [408, 451, 508, 559, 604]) await finger("touchMove", y);
    } else await page.mouse.wheel(0, -216);
    await wait(during, -1);
    const reversed = await read();
    if (touch) await finger("touchEnd");
    console.log("INPUT", width, JSON.stringify([start, during, reversed]));
    assert.ok(reversed[0] <= start[0] + 75 && reversed[0] > start[0] - 60);
  });
  await page.close();
}

async function fallbackLens(width, height) {
  const page = await browser.newPage({
    viewport: { width, height }, locale: "ja", hasTouch: width < 600, reducedMotion: "no-preference",
  });
  observe(page);
  await check("no WebGL fallback and motion preference change " + width, async () => {
    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...args) {
        if (type === "webgl2") return null;
        return get.call(this, type, ...args);
      };
    });
    await open(page, "/ja");
    await page.waitForSelector(".story[data-depth]");
    await page.waitForFunction(() => document.querySelector("video").currentTime > .08);
    await page.evaluate(() => scrollTo({ top: document.querySelector("#work")
      .getBoundingClientRect().top + scrollY - innerHeight * .51, behavior: "instant" }));
    await page.waitForSelector('.passage[data-optics="light"]:not([hidden])');
    await view(page, "fallback-gl-" + width, false, true, 940);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => !document.querySelector(".story[data-depth]"));
    assert.ok(await page.locator(".passage").isHidden());
    await page.locator(".home-work > .line-link").click();
    await page.waitForURL(base + "/ja/creations");
    await page.waitForSelector(".work-page");
    assert.ok(await page.locator(".passage").isHidden());
  });
  await page.close();
}

// Exercise the handoff in both directions. A still at the top of a page
// cannot detect a non-sticky parent, an occluded link, or a jump on reversal.
async function storyTurns(width, height, lang) {
  const phone = width < 600;
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: phone,
    isMobile: phone,
    reducedMotion: "no-preference",
    locale: lang,
  });
  observe(page);
  const root = "/" + lang;
  const moveTo = async (y) => {
    await page.evaluate((top) => scrollTo({ top, behavior: "instant" }), y);
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() =>
      requestAnimationFrame(() => requestAnimationFrame(() => done(true))),
    )));
  };
  // Do not let Playwright auto-scroll the link into view. Keep the exact
  // fractional position where a reader can pause on entry or departure.
  const inspectLink = async (selector) => page.locator(selector).evaluate((link) => {
    const box = link.getBoundingClientRect();
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    const front = document.elementFromPoint(x, y);
    let opacity = 1;
    for (let el = link; el; el = el.parentElement) opacity *= +getComputedStyle(el).opacity;
    return { x, y, opacity, hit: link.contains(front), blocking: front?.tagName, href: link.href };
  });
  const edgeLinks = [".home-work > .line-link", ".home-services .task-links a:first-child",
    ".home-guide .line-link", "#contact .contact-link"];
  const tag = lang + "-" + width;
  await check("optical passages and reverse scroll " + tag, async () => {
    await open(page, root);
    await page.waitForSelector(".story[data-depth]");
    await page.waitForFunction(() => document.querySelector("video").currentTime > 0.08);
    const steps = await page.locator(".chapter").evaluateAll((list) =>
      list.map((el) => [el.id, Math.round(scrollY + el.getBoundingClientRect().top)]),
    );
    assert.deepEqual(steps.map(([name]) => name), ["work", "services", "guide", "contact"]);
    assert.equal(await page.locator("#contact form [required]").count(), 3);
    assert.equal(await page.locator("#contact .contact-form").count(), 1);
    const capture = width === 390 || width === 1440;
    const frame = "turn-" + tag + "-";
    const pose = () => page.locator(".sapphire").evaluate((el) => {
      const r = el.getBoundingClientRect();
      return [r.x, r.y, r.width].map(Math.round);
    });
    const seek = async (time) => {
      await page.locator("video").evaluate(async (v, time) => {
        v.pause();
        const finish = new Promise((resolve) => v.addEventListener("seeked", resolve, { once: true }));
        v.currentTime = time;
        await finish;
      }, time);
      await page.waitForTimeout(90);
    };
    const poses = [];
    const clocks = [];
    for (const t of [0, 1.8, 5.8, 9.6, 11.999]) {
      await seek(t);
      poses.push(await pose());
      clocks.push(await page.locator("video").evaluate((el) => [+el.currentTime.toFixed(4), el.paused]));
      if (capture && t < 11) await heroContrast(page, root + "/silk-" + t, width);
      if (capture && t > 0 && t < 11) await view(page, frame + t * 10, false, lang === "ja", 940);
    }
    assert.ok(poses[1][2] > poses[0][2] * 1.4, "No foreground pass");
    assert.ok(poses[3][2] < poses[0][2] * 0.96, "No retreat");
    console.log("ORBIT", tag, JSON.stringify({ poses, clocks }));
    const continuous = poses[0].every((v, i) => Math.abs(v - poses.at(-1)[i]) < 3);
    await seek(0);
    // Enter while the eye is shifting up, down and sideways. The actual
    // illuminated aperture and the ball have to meet at screen centre.
    if (capture) {
      await moveTo(steps[0][1] - height);
      const track = [];
      for (const time of [0, 2.67, 4.34, 7.82, 10.6]) {
        await seek(time);
        const point = await page.evaluate(() => {
          const offset = (selector) => {
            const box = document.querySelector(selector).getBoundingClientRect();
            return Math.hypot(box.x + box.width / 2 - innerWidth / 2,
              box.y + box.height / 2 - innerHeight / 2);
          };
          const s = document.querySelector(".cinema").style;
          return [parseFloat(s.getPropertyValue("--eye-x")), parseFloat(s.getPropertyValue("--eye-y")),
            offset(".aperture"), offset(".sapphire")];
        });
        assert.ok(point[2] < 5 && point[3] < 5, "Eye and lens misaligned " + JSON.stringify(point));
        track.push(point);
        if (lang === "ja" && time === 7.82) await view(page, frame + "wind", false, true, 920);
      }
      const coordinates = track.map((p) => p[0]);
      assert.ok(Math.max(...coordinates) - Math.min(...coordinates) > 5, "Stationary opening");
      console.log("SIGHTLINE", tag, JSON.stringify(track.map(row => row.map(x => +x.toFixed(2)))));
      await seek(0);
    }
    const marks = [];
    const readPose = async (i) =>
      page.evaluate((i) => {
        const pages = [...document.querySelectorAll(".chapter")];
        const back = i === 0 ? document.querySelector(".film") :
          pages[i - 1].querySelector(".chapter-lock");
        const front = pages[i].querySelector(".chapter-face");
        const target = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
        const gate = document.querySelector(".passage");
        const lens = gate.style;
        const incoming = front.parentElement;
        const outgoing = i > 0 ? back.firstElementChild : back.querySelector(".cinema");
        const matrix = new DOMMatrixReadOnly(getComputedStyle(outgoing).transform);
        const rect = back.getBoundingClientRect();
        const style = getComputedStyle(i ? back.firstElementChild : back);
        return {
          y: Math.round(scrollY),
          bottom: Math.round(rect.bottom),
          front: Math.round(front.getBoundingClientRect().top),
          topPage: target?.closest(".chapter")?.id,
          lockTop: Math.round(incoming.getBoundingClientRect().top),
          readable: +getComputedStyle(front).getPropertyValue("--caption"),
          interactive: !front.hasAttribute("data-travelling"),
          departure: +style.getPropertyValue("--departure"),
          scale: +Math.hypot(matrix.a, matrix.b).toFixed(3),
          optics: gate.hidden ? "off" : gate.dataset.optics,
          scene: gate.dataset.scene,
          aperture: parseFloat(lens.getPropertyValue("--r")),
          focus: [parseFloat(lens.getPropertyValue("--x")), parseFloat(lens.getPropertyValue("--y"))].map(Math.round),
          clip: getComputedStyle(incoming).clipPath.startsWith("ellipse"),
          overflow: document.documentElement.scrollWidth - innerWidth,
        };
      }, i);
    for (const [i, [id, y]] of steps.entries()) {
      await moveTo(y - height * 0.72);
      const first = await readPose(i);
      if (capture && lang === "ja") await view(page, frame + id + "-in", false, true, 920);
      await moveTo(y - height * 0.46);
      const middle = await readPose(i);
      if (i === 0) assert.ok(await page.locator("video").evaluate(el => el.paused),
        "Decoder running while film is covered");
      if (capture) await view(page, frame + id + "-half", false, true, 940);
      await moveTo(y - height * 0.24);
      const late = await readPose(i);
      if (capture && lang === "ja") await view(page, frame + id + "-out", false, true, 920);
      if (capture) {
        const entering = await inspectLink(edgeLinks[i]);
        assert.ok(entering.opacity > .79 && entering.hit, "Arrival " + id + JSON.stringify(entering));
        if (i > 0) {
          await moveTo(y - height * .95);
          const leaving = await inspectLink(edgeLinks[i-1]);
          assert.ok(leaving.opacity > .8 && leaving.hit, "Departure " + id + JSON.stringify(leaving));
        }
      }
      await moveTo(y - height * 0.46);
      const reverse = await readPose(i);
      assert.deepEqual(reverse, middle, "Position differs going up, " + id);
      assert.equal(middle.topPage, id, "No next page through lens " + id + JSON.stringify(middle));
      assert.ok(middle.clip && middle.optics !== "off" && middle.scene === String(i), "Missing lens " + id);
      assert.ok(first.aperture < middle.aperture && middle.aperture < late.aperture, "No forward travel " + id);
      assert.ok(first.scale < middle.scale && middle.scale > 2, "No live camera move " + id);
      assert.ok(Math.abs(middle.focus[0] - width * 0.5) < width * .08, "Lens not centered");
      assert.ok(Math.abs(middle.focus[1] - height * 0.5) < height * .08, "Lens not centered");
      assert.equal(middle.overflow, 0);
      assert.ok([first,middle,late].every(pose => Math.abs(pose.lockTop) < 2),
        "Lens drift " + JSON.stringify([first.lockTop, middle.lockTop, late.lockTop]));
      assert.ok(middle.readable < 0.02 && !middle.interactive, "Part of a control visible inside the lens");
      assert.ok(late.readable > .79, "Text must appear on approach");
      if (i > 0) {
        assert.ok(Math.abs(first.bottom - late.bottom) < 3, "Previous camera not held " + id);
        assert.ok(first.departure < middle.departure && middle.departure < late.departure, "Depth " + id);
      }
      marks.push([id, middle.optics, [first, middle, late].map((m) => Math.round(m.aperture)), middle.scale]);
      await moveTo(y);
      const landed = await readPose(i);
      assert.ok(landed.readable === 1 && landed.interactive, "Controls still hidden on arrival " + id);
      if (capture) await view(page, frame + id, false, lang === "ja", 940);
    }
    console.log("CHAPTERS", tag, JSON.stringify({ poses, marks }));
    assert.ok(continuous, "Loop jump " + JSON.stringify(poses));
    await moveTo(0);
    await page.waitForFunction(() => !document.querySelector("video").paused);
    assert.ok(await page.evaluate(() => !document.elementFromPoint(innerWidth*.65,innerHeight*.78)?.closest(".chapter") &&
      !document.querySelector(".chapter-track[data-present]")), "A chapter covers the returned film");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => !document.querySelector(".story[data-depth]"));
    assert.equal(await page.locator(".chapter-lock").first().evaluate((e) =>
      getComputedStyle(e).position), "relative");
  });
  await check("home contact navigation " + tag, async () => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await open(page, root);
    await page.waitForSelector(".story[data-depth]");
    const mobile = width <= 960;
    if (mobile) await page.locator(".menu-toggle").click();
    await page.locator((mobile ? ".mobile-nav" : ".desktop-nav") + ' a[href="#contact"]').click();
    await page.waitForURL(base + root + "#contact");
    const contacts = await waitForLanding(page);
    const touch = async ([x, y]) => {
      if (page.viewportSize().width < 500) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    };
    console.log("CONTACT_TARGET", tag, JSON.stringify(contacts.trace.at(-1)));
    await touch(contacts.targets[2]);
    assert.equal(await page.evaluate(() => document.activeElement.id), "enquiry-email");
    await page.keyboard.press("Tab");
    assert.equal(await page.evaluate(() => document.activeElement.id), "enquiry-message");
    await page.locator("#enquiry-email").focus();
    await page.waitForTimeout(300);
    assert.ok(await page.locator("#contact .contact-link").evaluate((el, [x,y]) =>
      el.contains(document.elementFromPoint(x, y)) &&
        Math.abs(document.querySelector("#contact").getBoundingClientRect().top) < 2, contacts.targets[0]),
      "Contact link moved after focusing the reply address");
    await touch(contacts.targets[0]);
    await page.waitForURL(base + root + "/contact");
    await page.locator(".contact-page .contact-field").first().waitFor();
    await ready(page);
    await page.goBack();
    await page.waitForURL(base + root + "#contact");
    await page.locator("#contact .contact-field").first().waitFor().catch(async (error) => {
      console.log("BACK", tag, await page.evaluate(() =>
        [location.pathname,location.hash,!!history.state, document.querySelector("main > *")?.className,
          !!document.querySelector(".story[data-depth]"),scrollY].join(" ")));
      throw error;
    });
    await page.waitForSelector(".story[data-depth]");
    await ready(page);
    assert.equal(await page.locator("#contact form [required]").count(), 3);
    const visible = () => page.waitForFunction(() => {
      const rect = document.querySelector("#contact .notice").getBoundingClientRect();
      return rect.top >= 0 && rect.bottom < innerHeight;
    });
    await visible();
    const switcher = page.locator(".site-footer .language-switch a:not([aria-current])");
    const alt = lang === "ja" ? "/en" : "/ja";
    assert.equal(await switcher.getAttribute("href"), alt + "#contact");
    await switcher.click();
    await page.waitForURL(base + alt + "#contact");
    await page.waitForFunction((lang) => document.documentElement.lang === lang, alt.slice(1));
    await ready(page);
    await page.waitForSelector(".story[data-depth]");
    await visible();
    assert.equal(await page.locator("html").getAttribute("lang"), alt.slice(1));
    assert.ok(await page.locator(".chapter-contact .send-enquiry").isVisible());
  });
  if (width === 390 || width === 1440) {
    for (const [id, ratio, selector, route] of [
      ["services", .95, edgeLinks[0], "/creations"],
      ["guide", .24, edgeLinks[2], "/about"],
    ]) {
      await check("tap during passage " + tag + " " + id, async () => {
        await open(page, root);
        await page.waitForSelector(".story[data-depth]");
        await page.waitForFunction(() => document.querySelector("video").currentTime > .05);
        const y = await page.locator("#" + id).evaluate((el) => scrollY + el.getBoundingClientRect().top);
        await moveTo(y - height * ratio);
        const { x, y: top, hit, opacity, href } = await inspectLink(selector);
        assert.equal(href, base + root + route);
        assert.ok(hit && opacity > .79, "Missing target " + selector);
        if (phone) await page.touchscreen.tap(x, top);
        else await page.mouse.click(x, top);
        await page.waitForURL(href, { timeout: 5000 });
        await page.locator("main > .inner-page h1").waitFor();
        console.log("EDGE_TAP", tag, id, ratio, +opacity.toFixed(3), route);
      });
    }
  }
  await check("moving chapter focus order " + tag, async () => {
    await open(page, root);
    await page.waitForSelector(".story[data-depth]");
    await moveTo(await page.locator("#contact").evaluate((e) => e.getBoundingClientRect().top + scrollY));
    await page.locator("#contact .contact-link").focus();
    const hit = async (selector) => {
      await page.waitForFunction((selector) => {
        const el = document.activeElement;
        if (!el?.matches(selector) || !el.matches(":focus-visible")) return false;
        const r = el.getBoundingClientRect();
        const front = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return r.y >= 0 && r.bottom <= innerHeight && el.contains(front) &&
          getComputedStyle(el).outlineStyle !== "none";
      }, selector, { timeout: 3200 });
    };
    for (const target of [
      ".home-guide .line-link",
      ".home-services .task-links a:last-child",
      ".home-services .task-links a:nth-child(2)",
      ".home-services .task-links a:first-child",
      ".home-services .kicker",
      ".home-work > .line-link",
    ]) {
      await page.keyboard.press("Shift+Tab");
      await hit(target);
    }
    await page.keyboard.press("Tab");
    await hit(".home-services .kicker");
    if (lang === "ja" && (width === 1440 || width === 390))
      await view(page, "keyboard-" + tag, false, true, 920);
  });
  await page.close();
}

// Isolated delivery simulation. No POST leaves the browser. The normal
// layout runs exercise a real local server with no mailbox configured.
async function enquiryFlow(width, height, lang) {
  const phone = width < 500;
  const page = await browser.newPage({
    viewport: { width, height }, locale: lang, hasTouch: phone,
    isMobile: phone, reducedMotion: "no-preference",
  });
  page.setDefaultTimeout(8500);
  const seen = [], unexpected = [], errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", async route => {
    const req = route.request();
    if (req.url() === base + "/api/contact") {
      if (req.method() === "GET") return route.fulfill({ json: { available: true } });
      if (req.method() === "POST") {
        seen.push(req.postDataJSON());
        if (seen.length === 1) return route.fulfill({ status: 502, json: { delivered: false } });
        if (seen.length === 2) return route.fulfill({ json: { delivered: false } });
        if (seen.length === 3) return route.fulfill({ status: 429, json: { delivered: false } });
        await new Promise(resolve => setTimeout(resolve, 480));
        return route.fulfill({ json: { delivered: true } });
      }
    }
    if (req.method() === "GET" && new URL(req.url()).origin === base) return route.continue();
    unexpected.push(req.method());
    return route.abort();
  });
  await check("enquiry validation, retry, focus and single submission " + lang + width, async () => {
    await open(page, "/" + lang + (phone ? "" : "/contact"));
    if (phone) {
      await page.waitForSelector(".story[data-depth]");
      await page.locator(".menu-toggle").tap();
      await page.locator('.mobile-nav a[href="#contact"]').tap();
      await waitForLanding(page);
    }
    const key = "enquiry-" + lang + "-" + width;
    const state = (value) => page.locator(".contact-form[data-state='" + value + "']").waitFor();
    await state("ready");
    await view(page, key, false, true, 1280);
    const button = page.locator(".send-enquiry");
    const name = page.locator("#enquiry-name"), email = page.locator("#enquiry-email");
    const message = page.locator("#enquiry-message");
    const active = () => page.evaluate(() => document.activeElement.id);
    await button.click();
    assert.equal(await active(), "enquiry-name");
    await name.fill("Browser review");
    await page.keyboard.press("Tab");
    assert.equal(await active(), "enquiry-email");
    await email.fill("not-an-address");
    await button.click();
    assert.equal(await active(), "enquiry-email");
    await email.fill("sender@example.com");
    await message.fill("short");
    await button.click();
    assert.equal(await active(), "enquiry-message");
    assert.equal(seen.length, 0);
    if (phone) {
      await page.setViewportSize({ width, height: 480 });
      await page.waitForTimeout(250);
      assert.ok(await page.locator(".story[data-depth]").count(), "keyboard collapsed the story");
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(300);
    }
    const body = "A new project for review.\nSecond line.";
    await message.fill(body);
    await button.click();
    await state("failed");
    assert.equal(await message.inputValue(), body);
    await button.click();
    await page.waitForFunction(() => document.querySelector("form").dataset.state === "failed");
    assert.equal(await email.inputValue(), "sender@example.com");
    await button.click();
    await state("limit");
    assert.ok(await page.locator("#contact-feedback").innerText());
    await button.click();
    await state("sending");
    assert.ok(await button.isDisabled());
    await page.locator(".contact-form").evaluate(form => form.requestSubmit());
    await state("sent");
    assert.equal(seen.length, 4);
    assert.deepEqual(seen.at(-1), { name: "Browser review", email: "sender@example.com", message: body, website: "" });
    assert.ok(await page.locator(".contact-receipt").evaluate(r => r === document.activeElement));
    assert.equal(await page.locator("textarea").count(), 0);
    assert.doesNotMatch(page.url(), /sender|project|Browser/);
    await view(page, key + "-sent", false, true, 1080);
    assert.deepEqual(unexpected, []);
    assert.deepEqual(errors, []);
  });
  await page.close();
}

try {
  for (const lang of ["ja", "en"]) for (const [w, h] of widths.slice(0, 2)) await enquiryFlow(w, h, lang);
  await check("public static HTML, RSC and client chunks", checkPublicBuild);
  await check("reference captures", references);
  await check("additional page comparisons", editorialComparisons);
  for (const [w, h] of widths) await layouts(w, h);
  for (const lang of ["ja", "en"]) for (const mobile of [false, true]) await journeys(lang, mobile);
  for (const mobile of [false, true]) await checkFilm(mobile);
  await resilience();
  await phoneHeightChanges();
  for (const [w, h] of widths) {
    for (const lang of ["ja", "en"]) await storyTurns(w, h, lang);
  }
  for (const [w, h] of widths.slice(0, 2)) {
    for (const lang of ["ja", "en"]) await motionChoice(w, h, lang);
    await delayedGuideImage(w, h);
    await manualScroll(w, h);
    await fallbackLens(w, h);
    for (const lang of ["ja", "en"]) await opticalNavigation(w, h, lang);
  }
  await fallbackChecks();
  await reviewRedirects();
  await boundaries();
  await check("submission disabled on isolated server", async () => {
    const res = await fetch(base + "/api/contact", { method: "POST" });
    assert.equal(res.status, 503);
  });
  await check("old screenshots stay in the archive", async () => {
    for (const path of [
      "v12/home-ja-reference.png",
      "v12/home-en-reference.png",
      "v12/project-en-reference.png",
      "v3/portfolio-v2.1.webp",
      ...products.slice(0, 3).map((id) => "studio/" + id + ".svg"),
    ]) {
      const res = await fetch(base + "/images/" + path);
      assert.equal(res.status, 404);
    }
  });
  await check("external repository link", async () => {
    const url = "https://github.com/appar377/my-portfolio";
    const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(12000) });
    results.external.push([url, res.status]);
    assert.ok(res.ok);
  });
} finally {
  await browser.close();
  await writeFile("review/results.json", JSON.stringify(results, null, 2));
  const {
    layouts,
    boundaries,
    toggles,
    accessibility,
    operations,
    violations,
    errors,
    failures,
    external,
    network,
  } = results;
  const summary = {
    sha: results.sha,
    browser: results.browser,
    layouts: layouts.length,
    boundaries: boundaries.length,
    toggles: toggles.length,
    audits: accessibility.length,
    contrast: accessibility.reduce((sum, t) => sum + t.contrast, 0),
    incomplete: [...new Set(accessibility.flatMap((t) => t.incomplete.map((r) => r[0])))],
    printScreens: results.printedContrast.length,
    printLines: results.printedContrast.reduce((sum, page) => sum + page.readout.length, 0),
    printMinimum: Math.min(...results.printedContrast.map((page) => page.lowest)),
    heroSamples: results.heroContrast.length,
    minContrast: Math.min(...results.heroContrast.flatMap((t) => t.readout.map((v) => v.ratio))),
    operations: operations.filter((t) => !t.startsWith("layout") && !t.startsWith("boundary"))
      .length,
    screenshots: results.screenshots.length,
    errors: errors.length,
    failures: failures.length,
    violations: violations.length,
    network: network.length,
    external,
  };
  await gallery(summary, suffixes, results.regions);
  console.log("REPORT", JSON.stringify(summary));
  for (const type of ["failures", "errors", "network", "violations"])
    for (const item of results[type].slice(0, 14))
      console.log("ISSUE", type, JSON.stringify(item).slice(0, 850));
  for (const l of [...layouts, ...boundaries]
    .filter((l) => l.clipped.length || l.delta || l.headLines > 2)
    .slice(0, 24))
    console.log("LAYOUT", l.width, l.path, l.delta, JSON.stringify(l.clipped));
  if (
    failures.length ||
    violations.length ||
    errors.length ||
    network.length ||
    layouts.length !== routes.length * 4 ||
    toggles.length !== routes.length * 2 ||
    accessibility.length !== routes.length * 2 ||
    boundaries.length !== 78 ||
    results.heroContrast.length !== 52 ||
    results.printedContrast.length !== routes.length * 2 ||
    external.length !== 1
  )
    process.exitCode = 1;
}
