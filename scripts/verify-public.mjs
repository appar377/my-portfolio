// Verify a public production release without credentials, form requests, or notifications.
import { waitForLanding } from "./contact-landing.mjs";
import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";

const fromTools = createRequire(join(process.env.RUNNER_TEMP, "review/package.json"));
const { chromium } = fromTools("playwright-core");
const sharp = fromTools("sharp");
const live = "https://my-portfolio-seven-sooty-62.vercel.app";
const origin = process.argv.includes("--local") ? "http://localhost:3077" : live;
const projects = [
  "business-web-mobile",
  "workflow-automation",
  "investment-information",
  "recruitment-matching",
  "messaging-automation",
  "web-card-game",
];
const routes = [
  "",
  "/services",
  "/creations",
  "/about",
  "/contact",
  ...projects.map((id) => "/creations/" + id),
];
const unlisted = [
  "/blog",
  "/blog/example",
  "/apps",
  "/apps/mame-no-komichi",
  "/apps/yusuke-kitchen",
  "/apps/experience-journal",
  "/apps/abocado-portfolio",
];
const excluded =
  /[無有]償|[無有]報酬|プロボノ|pro[ -]*bono|\b(?:un)?paid\b|自社プロダクト|技術記事|Orifolio|yusukekitchen|mame-no-komichi|tech-note-opal/i;
const results = {
  sha: process.env.GITHUB_SHA,
  origin,
  checks: [],
  actions: [],
  screenshots: [],
  failures: [],
};
await mkdir("release-check", { recursive: true });

async function assertBuild() {
  // Wait for the new page, then verify its assets against this checkout byte for byte.
  const expected = /class="contact-form"/;
  for (let n = 0; n < 15; n++) {
    const res = await fetch(origin + "/ja", {
      signal: AbortSignal.timeout(15000),
      redirect: "error",
    });
    if (res.ok && expected.test(await res.text())) return;
    if (origin !== live) break;
    await new Promise((resolve) => setTimeout(resolve, 4000));
  }
  throw new Error("The public hostname has not served the new home page.");
}

async function fetchRoutes() {
  for (const locale of ["ja", "en"]) {
    for (const suffix of [...routes, ...unlisted]) {
      const path = "/" + locale + suffix;
      const response = await fetch(origin + path, {
        redirect: "manual",
        signal: AbortSignal.timeout(16000),
      });
      const redirect = unlisted.includes(suffix);
      const html = await response.text();
      const to = response.headers.get("location");
      if (redirect) {
        assert.ok([307, 308].includes(response.status), path + " HTTP " + response.status);
        assert.equal(new URL(to, origin).href, origin + "/" + locale + "/creations");
      } else {
        assert.equal(response.status, 200, path);
        assert.ok(html.includes('<html lang="' + locale + '"'), path);
        assert.match(html, /<h1[ >]/);
        assert.ok(!excluded.test(html), "Check release copy at " + path);
        if (suffix.endsWith("web-card-game") || suffix === "/creations") {
          assert.match(html, locale === "ja" ? /ブラウザ向けカードゲーム/ : /Browser card game/);
        }
        if (suffix === "/contact" || !suffix) {
          assert.match(html, /<form class="contact-form"/);
          assert.doesNotMatch(html, /受付準備中|not open yet|mailto:|Copy template|ひな形をコピー/i);
        }
      }
      results.checks.push([path, response.status, to]);
    }
  }
  // These former direct links should no longer serve content on the site.
  for (const file of [
    "/images/studio/experience-journal.svg",
    "/images/studio/mame-no-komichi.svg",
    "/images/studio/yusuke-kitchen.svg",
    "/images/v12/home-en-reference.png",
    "/images/v12/home-ja-reference.png",
    "/images/v12/project-en-reference.png",
    "/images/v3/portfolio-v2.1.webp",
  ]) {
    const res = await fetch(origin + file, {
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    });
    assert.equal(res.status, 404, file);
    await res.body?.cancel();
    results.checks.push([file, res.status, null]);
  }
  for (const file of [
    "wide.mp4",
    "tall.mp4",
    "wide.webp",
    "tall.webp",
    "manrope.woff2",
    "noto-jp.woff2",
    "sapphire.webp",
  ]) {
    const resp = await fetch(origin + "/optics/" + file, {
      redirect: "error",
      signal: AbortSignal.timeout(18000),
    });
    assert.ok(resp.ok);
    const bytes = Buffer.from(await resp.arrayBuffer());
    const contents = await readFile("public/optics/" + file);
    assert.ok(bytes.equals(contents), "Asset differs from tested commit: " + file);
    results.checks.push([file, resp.status, bytes.length]);
  }
}

async function capture(page, name) {
  const frame = await page.screenshot({
    path: "release-check/" + name + ".png",
    animations: "disabled",
  });
  if (/^(?:live|build)-\d+-(?:ja|en)(?:-return)?$/.test(name)) {
    const {width, height} = page.viewportSize();
    const patch = await sharp(frame).removeAlpha().extract({
      left: Math.floor(width * .08), top: Math.floor(height * .63),
      width: Math.floor(width * .84), height: Math.floor(height * .33),
    }).raw().toBuffer();
    let blue = 0, glint = 0;
    for (let k = 0; k < patch.length; k += 3) {
      if (patch[k] < 98 && patch[k+2] > patch[k]+18) blue++;
      if (patch[k+2] > 126 && patch[k+2] > patch[k]+15) glint++;
    }
    const shadow = blue*3/patch.length, reflection = glint*3/patch.length;
    console.log("HERO_PIXELS", name, shadow.toFixed(3), reflection.toFixed(3));
    assert.ok(shadow > .42 && reflection > .018, "Film obscured on " + name);
  }
  const shown = await sharp(frame)
    .resize({ width: 1200, withoutEnlargement: true })
    .webp({ quality: 89 })
    .toBuffer();
  const digest = createHash("sha1")
    .update("blob " + shown.length + "\0")
    .update(shown)
    .digest("hex");
  results.screenshots.push([name, digest]);
  if (process.env.REVIEW_IMAGES !== "1" || origin !== live) return;
  const data = shown.toString("base64");
  const file = name + ".webp";
  console.log("ASSET", file, data.length, digest);
  for (let i = 0; i < data.length; i += 3800)
    console.log("BLOCK", file, i, data.slice(i, i + 3800));
}

async function exercise(browser, lang, width, height) {
  const onPhone = width < 500;
  const path = "/" + lang;
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: onPhone,
    hasTouch: onPhone,
    locale: lang,
  });
  page.setDefaultTimeout(12000);
  await page.route("**/*", (route) => {
    const req = route.request();
    if (["GET", "HEAD"].includes(req.method()) && new URL(req.url()).origin === origin)
      return route.continue();
    results.failures.push("unexpected request " + req.method() + " " + req.resourceType());
    return route.abort();
  });
  page.on("pageerror", () => results.failures.push("page error " + lang + " " + width));
  page.on("response", (res) => {
    if (res.status() >= 400) results.failures.push([new URL(res.url()).pathname, res.status()]);
  });
  const name = (origin === live ? "live-" : "build-") + width + "-" + lang;
  const ready = async (expected) => {
    await page.waitForURL(origin + expected);
    await page.locator("main h1").waitFor();
    assert.equal(
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(
          [...document.images]
            .filter((e) => e.getBoundingClientRect().top < innerHeight)
            .map((e) => {
              e.loading = "eager";
              return e.decode();
            }),
        );
        return document.documentElement.scrollWidth - innerWidth;
      }),
      0,
      "Horizontal overflow",
    );
    assert.doesNotMatch(await page.locator("main").innerText(), excluded);
  };
  try {
    await page.goto(origin + path, { waitUntil: "domcontentloaded" });
    await ready(path);
    await page.waitForFunction(() => document.querySelector("video")?.currentTime > 0.1);
    assert.deepEqual(
      await page.locator("video").evaluate((v) => [v.videoWidth, v.duration, v.loop, v.muted]),
      [onPhone ? 506 : 1586, 12, true, true],
    );
    assert.equal(await page.locator(".chapter").count(), 4);
    await page.locator(".story[data-depth]").waitFor();
    assert.equal(await page.locator("#contact form [required]").count(), 3);
    await capture(page, name);
    assert.equal(await page.locator(".prologue button,.film-control,.timeline,.toggle-film,video[controls]").count(), 0);
    const anchorY = await page.locator(".film-title a").evaluate(el => el.getBoundingClientRect().y);
    const title = await page.locator(".film-title h1").evaluate(el => getComputedStyle(el).transform);
    await page.waitForFunction((initial) =>
      getComputedStyle(document.querySelector(".film-title h1")).transform !== initial, title);
    assert.equal(await page.locator(".film-title a").evaluate(el => el.getBoundingClientRect().y), anchorY);
    console.log("LIVE_TYPE", name, "floating heading, stationary link, no film controls");
    // Exercise every passage on the deployed code with the same media files.
    // Only GET requests to this host are allowed in the browser context.
    const points = await page.locator(".chapter").evaluateAll((pages) =>
      pages.map((item) => [item.id, Math.round(item.getBoundingClientRect().top + scrollY)]));
    assert.deepEqual(points.map(([id]) => id), ["work", "services", "guide", "contact"]);
    const tracks = [];
    for (const [i, [id, point]] of points.entries()) {
      await page.evaluate((position) => scrollTo({ top: position, behavior: "instant" }), point - height * .46);
      await page.waitForFunction(([id, i]) => {
        const gate = document.querySelector(".passage");
        const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
        return !gate.hidden && gate.dataset.scene === String(i) &&
          el?.closest(".chapter")?.id === id && +parseFloat(gate.style.getPropertyValue("--r")) > 0;
      }, [id, i]);
      const mode = await page.locator(".passage").getAttribute("data-optics");
      assert.ok(["glass", "light"].includes(mode));
      tracks.push(mode);
      const subject = ["#work .front-print > img", "#services .arch img", "#guide .prisms img",
        "#contact .paperweight img"][i];
      await page.locator(subject).evaluate((img) => img.decode());
      if (lang === "ja") await capture(page, name + "-to-" + id);
    }
    console.log("PASSAGES", name, tracks.join(" "));
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.waitForFunction(() =>
      document.querySelector(".passage").hidden && !document.querySelector("video").paused &&
      scrollY === 0 && !document.querySelector(".site-header").matches(".scrolled, .light-header"));
    assert.ok(await page.evaluate(() =>
      !document.elementFromPoint(innerWidth*.65,innerHeight*.78)?.closest(".chapter")));
    const header = await page.locator(".site-header").evaluate(el => {
      const style = getComputedStyle(el);
      return [style.color, style.backgroundColor];
    });
    assert.deepEqual(header, ["rgb(255, 255, 255)", "rgba(0, 0, 0, 0)"]);
    await capture(page, name + "-return");
    if (onPhone) await page.locator(".menu-toggle").tap();
    const nav = onPhone ? ".mobile-nav" : ".desktop-nav";
    await page.locator(nav + ' a[href="#contact"]').click();
    await page.waitForURL(origin + path + "#contact");
    const contacts = await waitForLanding(page);
    const alt = lang === "ja" ? "/en" : "/ja";
    assert.equal(await page.locator(".site-footer .language-switch a:not([aria-current])")
      .getAttribute("href"), alt + "#contact");
    await capture(page, name + "-last");
    assert.ok(await page.locator("#contact .contact-link").evaluate((el, [x,y]) =>
      el.contains(document.elementFromPoint(x, y)), contacts.targets[0]));
    await page.waitForFunction(() => document.querySelector(".passage").hidden &&
      Math.abs(document.querySelector("#contact").getBoundingClientRect().top) < 3);
    await page.goto(origin + path, { waitUntil: "domcontentloaded" });
    await ready(path);
    await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    await page.locator(".film-title .line-link").click();
    await ready(path + "/creations");
    assert.equal(await page.locator(".work-list a").count(), 6);
    await page.locator(".filters button").last().click();
    await page.waitForFunction(() => document.querySelectorAll(".work-list li").length === 1);
    const card = page.locator(".work-list a");
    assert.match(await card.textContent(), /対戦|match/);
    await card.click();
    await ready(path + "/creations/web-card-game");
    await page.locator(".site-header .language-switch a:not([aria-current])").click();
    const next = lang === "ja" ? "/en" : "/ja";
    await ready(next + "/creations/web-card-game");
    if (onPhone) await page.locator(".menu-toggle").tap();
    await page
      .locator((onPhone ? ".mobile-nav" : ".desktop-nav") + " a")
      .last()
      .click();
    await ready(next + "/contact");
    await page.waitForSelector(".contact-form:not([data-state='checking'])");
    assert.equal(await page.locator(".contact-form [required]").count(), 3);
    const state = await page.locator(".contact-form").getAttribute("data-state");
    console.log("FORM_STATE", origin === live ? "production" : "test", width, next, state);
    assert.equal(await page.locator(".send-enquiry").isEnabled(), state === "ready");
    if (origin !== live) assert.equal(state, "unavailable");
    if (origin === live && state !== "ready") results.failures.push("Contact unavailable " + next);
    const contact = (origin === live ? "live-" : "build-") + width + next.replace("/", "-") + "-contact";
    await capture(page, contact + "-entry");
    await page.waitForFunction(() => document.querySelector(".passage").hidden &&
      !document.querySelector(".contact-page").style.transform &&
      getComputedStyle(document.querySelector(".site-header"), "::before").opacity === "0");
    await capture(page, contact);
    const setting = page.locator("footer .motion-setting");
    assert.equal(await setting.getAttribute("aria-pressed"), "false");
    assert.equal(await setting.innerText().then(t => t.trim()), next === "/ja" ? "動きを減らす" : "Reduce motion");
    await setting.click();
    await page.waitForSelector('html[data-static] footer .motion-setting[aria-pressed="true"]');
    await setting.click();
    await page.waitForSelector('html:not([data-static]) footer .motion-setting[aria-pressed="false"]');
    console.log("LIVE_SETTING", name, "motion preference on and off");
    results.actions.push(name);
  } finally {
    await page.close();
  }
}

let browser;
try {
  await assertBuild();
  await fetchRoutes();
  browser = await chromium.launch({ channel: "chrome", headless: true });
  results.browser = browser.version();
  for (const lang of ["ja", "en"])
    for (const [w, h] of [
      [1440, 900],
      [390, 844],
    ]) {
      await exercise(browser, lang, w, h);
    }
  assert.deepEqual(results.failures, []);
} finally {
  if (browser) await browser.close();
  await writeFile("release-check/results.json", JSON.stringify(results, null, 2));
  console.log(
    "PUBLIC_CHECK",
    JSON.stringify({
      sha: results.sha,
      origin,
      checks: results.checks.length,
      routes: results.checks,
      actions: results.actions,
      failures: results.failures,
      browser: results.browser,
      captures: results.screenshots.length,
    }),
  );
}
