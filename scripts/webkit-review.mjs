// A second engine on Linux. It exercises the website, not a physical iPhone.
import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const fromTools = createRequire(join(process.env.RUNNER_TEMP, "review/package.json"));
const { webkit } = fromTools("playwright-core");
const sharp = fromTools("sharp");
const browser = await webkit.launch({ headless: true });
const dir = "webkit-review";
const origin = "http://localhost:3077";
const report = { sha: process.env.GITHUB_SHA, browser: browser.version(), pages: [], flows: [], errors: [] };
await mkdir(dir, { recursive: true });

async function still(page, tag) {
  const png = await page.screenshot({ path: dir + "/" + tag + ".png" });
  if (tag.endsWith("-home") || tag.endsWith("-return")) {
    // At both ends of the round trip, the bottom of the frame must contain
    // the deep-blue moving silk rather than the pale first page.
    const { width, height } = page.viewportSize();
    const region = await sharp(png).removeAlpha().extract({
      left: Math.floor(width * .08), top: Math.floor(height * .63),
      width: Math.floor(width * .84), height: Math.floor(height * .33),
    }).raw().toBuffer();
    let count = 0, dark = 0, glints = 0;
    for (let k = 0; k < region.length; k += 3) {
      if (region[k] < 98 && region[k + 2] > region[k] + 18) dark++;
      if (region[k + 2] > 126 && region[k + 2] > region[k] + 15) glints++;
      count++;
    }
    const cover = await page.evaluate(() => ({
      y: scrollY,
      layer: document.elementFromPoint(innerWidth * .65, innerHeight * .78)?.closest(".chapter")?.id || "",
      video: getComputedStyle(document.querySelector(".cinema")).opacity,
      ink: getComputedStyle(document.querySelector(".site-header")).color,
      background: getComputedStyle(document.querySelector(".site-header")).backgroundColor,
      tracks: Array.from(document.querySelectorAll(".chapter-track")).map(el => getComputedStyle(el).opacity),
    }));
    const darkZone = +(dark/count).toFixed(3);
    const lightZone = +(glints/count).toFixed(3);
    console.log("WEBKIT_SILK", tag, JSON.stringify({ ...cover, darkZone, lightZone }));
    if (cover.ink !== "rgb(255, 255, 255)" || cover.background !== "rgba(0, 0, 0, 0)") {
      report.errors.push([tag, "Header ink or background in transition"]);
    }
    if (cover.layer || cover.y !== 0 || cover.video !== "1" ||
        !(darkZone > .42 && lightZone > .018)) report.errors.push([tag, "Film obscured"]);
  }
  if (tag.endsWith("-work") || tag.endsWith("-contact")) {
    // A visible CSS aperture does not prove that the optical surface was painted.
    // The top strip is well away from the central window on either aspect ratio.
    const width = page.viewportSize().width;
    const strip = await sharp(png).extract({
      left: Math.round(width * .1), top: 42, width: Math.round(width * .8), height: 104,
    }).removeAlpha().raw().toBuffer();
    let sum = 0, squares = 0;
    for (let n = 2; n < strip.length; n += 3) {
      sum += strip[n];
      squares += strip[n] ** 2;
    }
    const mean = sum / (strip.length / 3);
    const spread = Math.sqrt(squares / (strip.length / 3) - mean ** 2);
    console.log("WEBKIT_WALL", tag, Math.round(mean), Math.round(spread));
    if (!(spread > 5 && mean > 56)) report.errors.push([tag, "Missing optical texture"]);
  }
  if (process.env.REVIEW_IMAGES !== "1") return;
  const data = (await sharp(png).resize({ width: 900, withoutEnlargement: true })
    .webp({ quality: 88 }).toBuffer()).toString("base64");
  const file = tag + ".webp";
  console.log("ASSET", file, data.length, "webkit");
  for (let i = 0; i < data.length; i += 3800)
    console.log("BLOCK", file, i, data.slice(i, i + 3800));
}

async function test(width, height, lang) {
  const phone = width < 700;
  const tag = "webkit-" + width + "-" + lang;
  const settings = {
    viewport: { width, height }, locale: lang, deviceScaleFactor: 1,
    isMobile: phone, hasTouch: phone, reducedMotion: "no-preference",
  };
  const page = await browser.newPage(settings);
  const home = "/" + lang;
  const log = { tag, scenes: [], checks: [] };
  report.flows.push(log);
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => report.errors.push([tag, e.message.slice(0, 140)]));
  // Collect local requests without intercepting WebKit's byte-range media loads.
  // The runner never follows a remote link. Detect unexpected traffic.
  const timeline = [];
  const stamp = (event) => {
    const url = new URL(page.url());
    timeline.push([event, url.pathname, url.hash]);
  };
  page.on("request", (req) => {
    if (req.isNavigationRequest()) timeline.push(["request", new URL(req.url()).pathname]);
    if (req.method() !== "GET" || new URL(req.url()).origin !== origin)
      report.errors.push([tag, "unexpected request", req.method(), req.resourceType()]);
  });
  page.on("response", (res) => {
    if (res.request().isNavigationRequest()) timeline.push(["response", new URL(res.url()).pathname, res.status()]);
  });
  page.on("requestfailed", (req) => {
    if (req.isNavigationRequest()) timeline.push(["navigation-failed", new URL(req.url()).pathname]);
  });
  page.on("framenavigated", (f) => { if (f === page.mainFrame()) stamp("commit"); });
  page.on("domcontentloaded", () => stamp("DOM"));
  page.on("load", () => stamp("load"));
  const open = async (route, page) => {
    const res = await page.goto(origin + home + route, { waitUntil: "domcontentloaded" });
    assert.equal(res.status(), 200);
    await page.waitForSelector("main h1");
    await page.waitForLoadState("load");
    const metrics = await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.images].map((img) => {
        img.loading = "eager";
        return img.decode();
      }));
      return [location.pathname, document.documentElement.lang, innerWidth, document.documentElement.scrollWidth];
    });
    // Allow lazy work and Next prefetch to settle before the next hard URL.
    await page.waitForLoadState("networkidle");
    report.pages.push(metrics);
    assert.deepEqual(metrics, [home + route, lang, width, width]);
  };
  const tap = (selector) => phone ? page.locator(selector).tap() : page.locator(selector).click();
  try {
    await open("", page);
    await page.waitForSelector(".story[data-depth]");
    await page.waitForFunction(() => document.querySelector("video").currentTime > .06 ||
      document.querySelector(".prologue").dataset.fallback === "true");
    log.media = await page.locator("video").evaluate((v) => [v.videoWidth, v.duration || 0,
      document.querySelector(".prologue").dataset.fallback === "true"]);
    await still(page, tag + "-home");
    if (!log.media[2]) {
      assert.deepEqual(log.media, [phone ? 506 : 1586, 12, false]);
      assert.equal(await page.locator(".toggle-film,.timeline,.film-control,video[controls]").count(), 0);
      const head = await page.locator(".film-title h1").evaluate(el => getComputedStyle(el).transform);
      await page.waitForFunction((initial) => getComputedStyle(document.querySelector(".film-title h1")).transform !== initial, head);
      log.checks.push("unobstructed moving title");
    }
    for (const [i, id] of ["work", "services", "guide", "contact"].entries()) {
      if (log.media[2] && i === 0) continue;
      await page.locator("#" + id).evaluate((el) => scrollTo({
        top: scrollY + el.getBoundingClientRect().top - innerHeight * .46,
        behavior: "instant",
      }));
      await page.waitForFunction(([id, scene]) => {
        const gate = document.querySelector(".passage");
        const layer = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
        return !gate.hidden && gate.dataset.scene === String(scene) && layer?.closest(".chapter")?.id === id;
      }, [id, i]);
      log.scenes.push([id, await page.locator(".passage").getAttribute("data-optics")]);
      if (lang === "ja" && (i === 0 || i === 3)) {
        // Let WebKit composite the GPU surface, then make sure it remains visible at rest.
        await page.evaluate(() => new Promise((done) => requestAnimationFrame(() =>
          requestAnimationFrame(() => requestAnimationFrame(() => done(true))))));
        await page.waitForTimeout(190);
        await still(page, tag + "-" + id);
      }
    }
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForFunction(() => document.querySelector(".passage").hidden && scrollY === 0 &&
      !document.querySelector(".site-header").matches(".scrolled, .light-header"));
    await page.waitForFunction(() => !document.querySelector("video").paused ||
      document.querySelector(".prologue").dataset.fallback === "true");
    await still(page, tag + "-return");
    if (phone) await tap(".menu-toggle");
    await tap((phone ? ".mobile-nav" : ".desktop-nav") + ' a[href="#contact"]');
    const visible = () => page.waitForFunction(() => {
      const section = document.getElementById("contact");
      if (!section || Math.abs(section.getBoundingClientRect().top) > 2) return false;
      const link = section.querySelector(".contact-link");
      const r = link.getBoundingClientRect();
      return link.contains(document.elementFromPoint(r.x + r.width * .5, r.y + r.height * .5));
    });
    await visible();
    if (lang === "ja") await still(page, tag + "-last");
    await tap("#contact .contact-link");
    await page.waitForURL(origin + home + "/contact");
    await page.waitForSelector(".contact-page .notice");
    assert.equal(await page.locator("form.contact-form [required]").count(), 3);
    await page.locator(".contact-form[data-state='unavailable']").waitFor();
    await page.locator("#enquiry-name").fill("Browser review");
    assert.ok(await page.locator(".send-enquiry").isDisabled());
    log.checks.push("contact");
    await page.goBack();
    await page.waitForURL(origin + home + "#contact");
    await page.waitForSelector(".story[data-depth] #contact .contact-form");
    const inspectLanding = () => page.evaluate(() => {
      const section = document.getElementById("contact");
      const link = section.querySelector(".contact-link");
      const r = link.getBoundingClientRect();
      const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return [scrollY, section.getBoundingClientRect().top, r.y, top?.className,
        document.activeElement?.tagName, document.activeElement?.id, link.contains(top)];
    });
    try {
      await visible();
    } finally {
      console.log("BACK_LANDING", tag, JSON.stringify(await inspectLanding()));
    }
    const alt = lang === "ja" ? "/en" : "/ja";
    const switcher = '.site-footer .language-switch a:not([aria-current])';
    await page.waitForFunction(([selector, href]) =>
      document.querySelector(selector)?.getAttribute("href") === href, [switcher, alt + "#contact"]);
    assert.equal(await page.locator(switcher).getAttribute("href"), alt + "#contact");
    await page.locator(switcher).evaluate((el) =>
      el.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForFunction((selector) => {
      const el = document.querySelector(selector);
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }, switcher);
    stamp("language");
    if (phone) await page.locator(switcher).tap({ noWaitAfter: true });
    else await page.locator(switcher).click({ noWaitAfter: true });
    await page.waitForURL(origin + alt + "#contact", { waitUntil: "commit", timeout: 14000 });
    await page.waitForFunction((lang) => document.documentElement.lang === lang, alt.slice(1));
    await page.waitForSelector(".story[data-depth]");
    await visible();
    await page.waitForLoadState("load");
    log.checks.push("Back / locale #contact");
    const switchMotion = ".motion-setting";
    await page.locator(switchMotion).evaluate((el) =>
      el.scrollIntoView({ block: "center", behavior: "instant" }));
    await tap(switchMotion);
    await page.waitForFunction(() => !document.querySelector(".story[data-depth]") &&
      !document.querySelector("video").getAttribute("src") &&
      document.querySelector(".motion-setting").getAttribute("aria-pressed") === "true");
    const settled = await page.locator(switchMotion).evaluate(async el => {
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      const r = el.getBoundingClientRect();
      return [r.y, r.bottom, innerHeight];
    });
    console.log("MOTION_FOOTER", tag, JSON.stringify(settled));
    assert.ok(settled[0] > 0 && settled[1] <= settled[2]);
    await tap(switchMotion);
    await page.waitForFunction(() => document.querySelector(".story[data-depth]") &&
      document.querySelector("video").getAttribute("src") &&
      document.querySelector(".motion-setting").getAttribute("aria-pressed") === "false");
    log.checks.push("motion choice");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => !document.querySelector(".story[data-depth]") &&
      !document.querySelector("video")?.getAttribute("src"));
    log.checks.push("reduced");
    // Reach the directory through the visible site navigation, switch back
    // to the starting language, then confirm the same page on a fresh load.
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForFunction(() => scrollY === 0);
    if (phone) await tap(".menu-toggle");
    await tap((phone ? ".mobile-nav" : ".desktop-nav") + ' a[href="' + alt + '/creations"]');
    await page.waitForURL(origin + alt + "/creations");
    await page.waitForSelector(".work-page");
    await tap(".site-header .language-switch a:not([aria-current])");
    await page.waitForURL(origin + home + "/creations");
    await page.waitForFunction((value) => document.documentElement.lang === value, lang);
    log.checks.push("directory navigation");

    await page.waitForSelector(".filters button:last-child");
    await tap(".filters button:last-child");
    await page.waitForFunction(() => document.querySelectorAll(".work-list a").length === 1);
    await tap(".work-list a");
    await page.waitForURL(origin + home + "/creations/web-card-game");
    await page.waitForSelector(".case-page");
    log.checks.push("filter / card game");
    await page.goBack();
    await page.waitForURL((url) => url.pathname === home + "/creations");
    await page.waitForFunction(() => document.querySelectorAll(".work-list a").length === 1);
    log.checks.push("Back to filtered list");
    await page.waitForLoadState("networkidle");
    const mark = Date.now();
    await page.reload({ waitUntil: "commit", timeout: 35000 });
    await page.waitForSelector(".filters");
    await page.waitForFunction(() => document.querySelectorAll(".work-list a").length === 1);
    log.checks.push(["reload filter", Date.now() - mark]);
  } catch (error) {
    stamp("failed");
    console.log("WEBKIT_NAV", tag, JSON.stringify(timeline.slice(-14)));
    report.errors.push([tag, error.message.slice(0, 600), error.stack?.split("\n")
      .filter((line) => line.includes("webkit-review.mjs")).slice(0, 2)]);
    if (!page.isClosed()) await still(page, tag + "-failed").catch(() => {});
  } finally {
    console.log("WEBKIT", JSON.stringify(log));
    await page.close();
  }
  // Exercise direct server entry separately from the JS router.
  const direct = await browser.newPage({ ...settings, reducedMotion: "reduce" });
  direct.setDefaultTimeout(15000);
  direct.on("pageerror", (e) => report.errors.push([tag, e.message.slice(0, 140)]));
  direct.on("request", (req) => {
    if (req.method() !== "GET" || new URL(req.url()).origin !== origin)
      report.errors.push([tag, "unexpected request", req.method(), req.resourceType()]);
  });
  try {
    for (const path of ["/creations", "/about", "/services", "/contact", "/creations/business-web-mobile",
      "/creations/workflow-automation", "/creations/investment-information", "/creations/recruitment-matching",
      "/creations/messaging-automation", "/creations/web-card-game"]) await open(path, direct);
  } catch (error) {
    report.errors.push([tag, "direct entry", error.message.slice(0, 400)]);
  } finally {
    await direct.close();
  }
}

try {
  for (const lang of ["ja", "en"]) for (const [w, h] of [[390, 844], [1440, 900]]) await test(w, h, lang);
} finally {
  await browser.close();
  await writeFile(dir + "/report.json", JSON.stringify(report, null, 2));
  console.log("WEBKIT_TOTAL", report.browser, report.pages.length, report.errors.length);
  for (const issue of report.errors) console.log("WEBKIT_ISSUE", JSON.stringify(issue));
  if (report.pages.length !== 44 || report.errors.length) process.exitCode = 1;
}
