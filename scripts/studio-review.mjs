import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const fromTools = createRequire(join(process.env.RUNNER_TEMP, "review/package.json"));
const { chromium } = fromTools("playwright-core");
const axe = fromTools.resolve("axe-core/axe.min.js");
const base = "http://localhost:3077";
const work = ["business-web-mobile","workflow-automation","investment-information","recruitment-matching","messaging-automation","web-card-game"];
const products = ["mame-no-komichi", "yusuke-kitchen", "experience-journal", "abocado-portfolio"];
const suffixes = ["", "/services", "/creations", "/about", "/blog", "/contact", "/apps",
  ...work.map(id => "/creations/" + id), ...products.map(id => "/apps/" + id)];
const routes = ["ja", "en"].flatMap(language => suffixes.map(suffix => "/" + language + suffix));
const terms = /[無有]償|[無有]報酬|[無有]給|ボランティア|プロボノ|pro[\s-]*bono|\b(?:un)?paid\b|free of charge|uncompensated/i;
const widths = [[1440, 960], [390, 844], [375, 812], [768, 1024]];
const results = {
  sha: process.env.GITHUB_SHA, browser: "", layouts: [], boundaries: [], toggles: [], operations: [],
  accessibility: [], heroContrast: [], external: [], errors: [], network: [], violations: [], failures: [], screenshots: [],
};
const browser = await chromium.launch({ channel: "chrome", headless: true });
results.browser = browser.version();
await mkdir("review", { recursive: true });

function observe(page) {
  page.setDefaultTimeout(7000);
  page.on("pageerror", error => results.errors.push([new URL(page.url()).pathname, error.message.slice(0,140)]));
  page.on("console", msg => {
    if (msg.type() === "error") results.errors.push([page.url().split("?")[0], msg.text().slice(0,140)]);
  });
  page.on("request", request => {
    if (request.method() !== "GET" && request.method() !== "HEAD") {
      results.network.push([request.method(), new URL(request.url()).pathname]);
    }
  });
  page.on("response", response => {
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
    console.log("CHECK FAILED", name, error.message.slice(0,340));
    results.failures.push({name, reason: error.message.slice(0,340)});
  }
}

async function ready(page) {
  await page.locator("main h1").first().waitFor();
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(img => {
      img.loading = "eager";
      return img.decode();
    }));
  });
}

async function open(page, path) {
  const response = await page.goto(base + path, { waitUntil: "load", timeout: 15000 });
  assert.equal(response.status(), 200, path);
  await ready(page);
  assert.equal(new URL(page.url()).pathname, path);
}

async function shot(page, name, fullPage = false, stream = false) {
  const bytes = await page.screenshot({ type: "jpeg", quality: 85, fullPage, path: "review/" + name });
  results.screenshots.push(name);
  if (stream) emit(name, bytes);
}

function emit(name, bytes) {
  const data = bytes.toString("base64");
  for (let offset = 0; offset < data.length; offset += 6400) {
    console.log("STUDIO_REVIEW", name, offset, data.slice(offset, offset + 6400));
  }
}

async function checkCopy(page, path) {
  const content = await page.evaluate(() => {
    const text = [...document.querySelectorAll("header.site-header,main,.site-footer")].map(el => el.textContent);
    const descriptions = [...document.querySelectorAll("[aria-label],[title],[alt],meta[name='description']")]
      .flatMap(el => ["aria-label","title","alt","content"].map(name => el.getAttribute(name)));
    return [document.title, ...text, ...descriptions].join(" ");
  });
  assert.ok(!terms.test(content), "Review the case wording on " + path);
  const ja = path.startsWith("/ja");
  if (/^\/(ja|en)(\/creations)?$/.test(path)) {
    const card = page.locator('main a[href$="/creations/web-card-game"]');
    assert.match(await card.innerText(), ja ? /Webカードゲーム/ : /Web-based card game/);
  }
  assert.equal(await page.locator('.footer-meta a[href="https://tech-note-opal.vercel.app/tech-note/"]').count(), 1);
  if (path.endsWith("/creations/web-card-game")) {
    assert.match(content, ja ? /ブラウザゲーム開発/ : /Browser game development/);
    assert.match(content, ja ? /仕様.*サーバー.*リアルタイム通信.*ユーザーテスト/ : /requirements.*server.*real time.*user testing/i);
  }
}

async function verifyLayout(page, path, width, bucket) {
  await checkCopy(page, path);
  const measurement = await page.evaluate(() => {
    const root = document.documentElement;
    const headings = [...document.querySelectorAll("main h1")];
    const links = [...document.links];
    const clipped = [...document.querySelectorAll("h1,h2,h3,p,li,button,.text-link,.desktop-nav,.header-inner, .footer-links")].filter(el => {
      const box = el.getBoundingClientRect();
      return box.width > 0 && (box.left < -1 || box.right > innerWidth + 1 || (el.clientWidth && el.scrollWidth > el.clientWidth + 2));
    }).map(el => [el.localName, el.className, el.textContent.slice(0,40)]);
    const hero = document.querySelector(".hero h1");
    const headLines = hero ? Math.round(hero.getBoundingClientRect().height / parseFloat(getComputedStyle(hero).lineHeight)) : null;
    const bad = links.filter(link => link.protocol.startsWith("http") && link.origin !== location.origin &&
      (link.protocol !== "https:" || link.target !== "_blank" || !link.rel.includes("noopener") || !link.rel.includes("noreferrer")));
    return {
      path: location.pathname, lang: root.lang, title: document.title, width: innerWidth, delta: root.scrollWidth - root.clientWidth,
      h1: headings.length, headLines, clipped, broken: [...document.images].filter(img => !img.complete || img.naturalWidth === 0).length,
      images: document.images.length, badLinks: bad.length, forms: document.forms.length,
      links: [...new Set(links.filter(link => link.origin === location.origin).map(link => link.pathname))],
      unsafe: /([\w.+-]+@[\w-]+\.[a-z]+|\d+[%％]|[0-9]{2,4}-[0-9]{2,4}-[0-9]{4}|株式会社|合同会社|guaranteed results|access_token|開発者用デバッグ)/i.test(document.body.innerText),
    };
  });
  bucket.push(measurement);
  assert.equal(measurement.width, width);
  assert.equal(measurement.path, path);
  assert.equal(measurement.lang, path.slice(1, 3));
  assert.equal(measurement.delta, 0);
  assert.equal(measurement.h1, 1);
  assert.equal(measurement.broken + measurement.forms + measurement.badLinks, 0);
  assert.equal(measurement.unsafe, false);
  assert.deepEqual(measurement.clipped, []);
  assert.ok(measurement.links.every(link => routes.includes(link)), measurement.links.join(","));
  if (measurement.headLines) assert.equal(measurement.headLines, 2);
}

// Axe cannot infer the background behind text over a moving SVG/gradient.
// Sample the rendered pixels of the same view with only the text paint hidden.
async function heroContrast(page, path, width) {
  const regions = await page.evaluate(() => {
    const walker = document.createTreeWalker(document.querySelector(".hero-copy"), NodeFilter.SHOW_TEXT);
    const regions = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.textContent.trim()) continue;
      const style = getComputedStyle(node.parentElement);
      const color = style.color.match(/\d+/g).slice(0,3).map(Number);
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (Number(style.fontWeight) >= 700 && size >= 18.67);
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) {
        if (r.width && r.height) regions.push({
          tag: node.parentElement.className || node.parentElement.tagName,
          rect:[Math.ceil(r.x),Math.ceil(r.y),Math.floor(r.right),Math.floor(r.bottom)], color, large,
        });
      }
    }
    return regions;
  });
  assert.ok(regions.length >= 7);
  const hideText = await page.addStyleTag({content:
    ".hero-copy, .hero-copy * { -webkit-text-fill-color:transparent!important; text-decoration-color:transparent!important; }"
  });
  let pixels;
  try {
    pixels = (await page.screenshot({type:"png"})).toString("base64");
  } finally {
    await hideText.evaluate(el => el.remove());
  }
  const readout = await page.evaluate(async ({regions,pixels}) => {
    const source = new Image();
    source.src = "data:image/png;base64,"+pixels;
    await source.decode();
    const surface = document.createElement("canvas");
    surface.width = source.naturalWidth;
    surface.height = source.naturalHeight;
    const ctx = surface.getContext("2d");
    ctx.drawImage(source,0,0);
    const {data, width, height} = ctx.getImageData(0, 0, surface.width, surface.height);
    const linear = Array.from({length:256},(_,i) => {
      const v = i / 255;
      return v <= 0.04045 ? v / 12.92 : ((v+0.055)/1.055)**2.4;
    });
    const lum = (r,g,b) => 0.2126*linear[r] + 0.7152*linear[g] + 0.0722*linear[b] + 0.05;
    return regions.map(({tag,color,rect:[x0,y0,x1,y1],large}) => {
      let ratio = 21;
      if (y0 < 0 || y1 > height || x0 < 0 || x1 > width) throw Error("Text outside contrast sample");
      const fg = lum(...color);
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const p = (y*width+x)*4;
          const bg = lum(data[p],data[p+1],data[p+2]);
          ratio = Math.min(ratio, Math.max(bg,fg) / Math.min(bg,fg));
        }
      }
      return {tag, ratio:Math.floor(ratio * 100) / 100, minimum:large ? 3 : 4.5};
    });
  }, {regions,pixels});
  results.heroContrast.push({path,width,readout});
  for (const {tag,ratio,minimum} of readout) assert.ok(ratio >= minimum, tag + " contrast " + ratio);
}

async function audit(page, path, width) {
  await page.addScriptTag({path: axe});
  const run = await page.evaluate(async () => {
    const report = await window.axe.run(document, {
      runOnly: {type: "tag", values: ["wcag2a","wcag2aa","wcag21a","wcag21aa"]},
    });
    return {
      rules: report.passes.length,
      contrast: report.passes.find(r => r.id === "color-contrast")?.nodes.length || 0,
      incomplete: report.incomplete.map(r => [r.id, r.nodes.map(n => n.target.join(" ")).slice(0,15)]),
      violations: report.violations.map(r => ({
        id:r.id, nodes:r.nodes.map(n => [n.target.join(" "),n.failureSummary?.slice(0,210)]).slice(0,10),
      })),
    };
  });
  results.accessibility.push({path, width, ...run});
  if (run.violations.length) results.violations.push({path,width,violations:run.violations});
}

async function navigate(page, locator, next, touch = false) {
  await (touch ? locator.tap() : locator.click());
  await page.waitForURL(base + next, { waitUntil: "domcontentloaded" });
  await ready(page);
}

async function compare(width) {
  const page = await browser.newPage({viewport:{width:2*width+24, height:width===1440 ? 1018 : 902}});
  try {
    const before = (await readFile("review/before-" + width + ".jpg")).toString("base64");
    const after = (await readFile("review/ja-top-" + width + ".jpg")).toString("base64");
    await page.setContent(`<!doctype html><html lang="ja"><meta charset="utf-8"><style>
      body{margin:0;display:flex;gap:24px;background:#f4f4ef;color:#08202b;font:600 17px/58px "Noto Sans CJK JP",sans-serif}
      section{width:${width}px}img{display:block;width:100%;height:auto}span{padding-left:18px}
      </style><section><span>現在の本番</span><img src="data:image/jpeg;base64,${before}"></section>
      <section><span>Abocado スタジオ案</span><img src="data:image/jpeg;base64,${after}"></section></html>`);
    await page.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
    await shot(page, "comparison-" + width + ".jpg", true, true);
  } finally {
    await page.close();
  }
}
async function layoutPass(width, height) {
  const context = await browser.newContext({
    baseURL: base, locale: "ja-JP", viewport: { width, height }, hasTouch: width <= 768, isMobile: width <= 768,
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  observe(page);
  try {
    for (const path of routes) {
      await check("layout " + width + path, async () => {
        await open(page, path);
        await verifyLayout(page, path, width, results.layouts);
        if (path.length === 3) {
          await heroContrast(page, path, width);
          if (width === 768 && path === "/ja") await shot(page, "ja-top-768.jpg", false, true);
        }
        if ([390,1440].includes(width)) {
          if (["/ja","/en"].includes(path)) {
            const tag = path.slice(1);
            await page.waitForTimeout(380);
            await shot(page, tag + "-top-" + width + ".jpg", false, true);
            await shot(page, tag + "-full-" + width + ".jpg", true);
            if (tag==="ja") await compare(width);
          }
          if (["/ja/creations/web-card-game","/en/creations/web-card-game","/en/creations","/ja/creations","/ja/creations/business-web-mobile","/ja/contact","/ja/apps","/ja/services","/ja/about","/ja/apps/yusuke-kitchen","/en/contact","/en/apps/experience-journal"].includes(path)) {
            const name = path.slice(1).replaceAll("/", "-") + "-" + width + ".jpg";
            await shot(page, name, true, width === 390 && ["/ja/contact","/ja/creations/web-card-game","/en/creations/web-card-game","/ja/creations/business-web-mobile"].includes(path));
          }
          await audit(page, path, width);
          const next = (path.startsWith("/ja") ? "/en" : "/ja") + path.slice(3);
          await navigate(page, page.locator(".site-header .language-switch a:not([aria-current])"), next, width===390);
          assert.equal(await page.locator("html").getAttribute("lang"), next.slice(1,3));
          results.toggles.push({width, path, next});
        }
      });
    }
    console.log("Layouts complete", width, results.layouts.length, "issues", results.failures.length);
  } finally {
    await context.close();
  }
}

async function operations(lang, mobile) {
  const width = mobile ? 390 : 1440;
  const context = await browser.newContext({
    baseURL:base, viewport:{width, height:mobile ? 844 : 960}, isMobile:mobile, hasTouch:mobile,
    locale: lang==="ja" ? "ja-JP" : "en-US", permissions:["clipboard-read","clipboard-write"],
  });
  const page = await context.newPage();
  observe(page);
  const home = "/" + lang;
  const name = (s) => lang + "-" + width + " " + s;
  const go = (selector, suffix) => navigate(page, page.locator(selector), home + suffix, mobile);
  const press = async (item) => mobile ? item.tap() : item.click();
  const now = () => new URL(page.url()).pathname;
  try {
    await check(name("skip link"), async () => {
      await open(page,home);
      await page.keyboard.press("Tab");
      assert.equal(await page.evaluate(() => document.activeElement.className), "skip-link");
      await page.keyboard.press("Enter");
      await page.waitForFunction(() => document.activeElement.id === "main-content");
    });
    await check(name("motion, layers and pause"), async () => {
      await open(page,home);
      const state = () => page.evaluate(() => [
        document.querySelector("[data-slab]").getAttribute("transform"),
        document.querySelector("[data-seed]").getAttribute("transform"),
        document.querySelector("[data-strand]").getAttribute("d"),
      ]);
      const initial = await state();
      await page.waitForTimeout(350);
      const playing = await state();
      assert.ok(initial.every((value, i) => value !== playing[i]), "animation should move on screen");
      await press(page.locator(".layers-toggle"));
      await page.locator(".layers-toggle[aria-pressed=true]").waitFor();
      await page.waitForTimeout(700);
      assert.ok(Math.hypot(...(await state())[0].slice(7,-1).split(" ").map(Number).slice(4)) > 40);
      await heroContrast(page,home+"-expanded",width);
      if (lang==="ja") await shot(page,"layers-" + width + ".jpg",false,true);
      await press(page.locator(".motion-toggle"));
      await page.waitForSelector("html[data-motion-paused]");
      const stopped = await state();
      await page.waitForTimeout(400);
      assert.deepEqual(await state(),stopped);
      assert.ok(await page.locator(".layers-toggle").isDisabled());
      await press(page.locator(".motion-toggle"));
      await page.waitForTimeout(350);
      assert.notDeepEqual(await state(),stopped);
      await press(page.locator(".layers-toggle"));
      await page.locator(".layers-toggle[aria-pressed=false]").waitFor();
      await page.emulateMedia({reducedMotion:"reduce"});
      await page.locator(".motion-toggle").waitFor({state:"detached"});
      const reduced = await state();
      await page.waitForTimeout(300);
      assert.deepEqual(await state(), reduced);
      await page.emulateMedia({reducedMotion:"no-preference"});
      await page.locator(".motion-toggle").waitFor();
    });
    await check(name("work anchor, parallax and pointer"), async () => {
      await open(page,home);
      await go(".hero a[href='#work']", "#work");
      await page.waitForFunction(() => Math.abs(document.querySelector("#work").getBoundingClientRect().top)<80);
      const first = page.locator(".work-card-link").first();
      const image = first.locator("[data-parallax]");
      const offset = () => image.evaluate(el => el.style.getPropertyValue("--shift"));
      const before = await offset();
      await page.evaluate(() => window.scrollBy(0,100));
      await page.waitForTimeout(140);
      assert.notEqual(await offset(), before);
      if (!mobile) {
        await first.hover();
        await page.locator(".case-cursor").waitFor();
        assert.equal(await first.evaluate(el => getComputedStyle(el).cursor), "none");
        await page.mouse.move(3,8);
        assert.ok(await page.locator(".case-cursor").isHidden());
      } else {
        assert.ok(await page.locator(".case-cursor").isHidden());
      }
      await navigate(page, first, home + "/creations/" + work[0], mobile);
      await press(page.locator("main summary"));
      assert.ok(await page.locator("details[open]").isVisible());
      await go(".next-case", "/creations/" + work[1]);
      await page.goBack();
      await page.waitForURL(base+home+"/creations/"+work[0]);
      await page.goForward();
      await page.waitForURL(base+home+"/creations/"+work[1]);
      await go(".back","/creations");
    });
    await check(name("filters and reset"), async () => {
      await open(page,home+"/creations");
      assert.equal(await page.locator(".work-card").count(),6);
      for (const [index,count] of [[1,2],[2,2],[3,1],[4,1],[0,6]]) {
        const button = page.locator(".filters button").nth(index);
        await press(button);
        await page.locator(".filters button").nth(index).evaluate(el => el.blur());
        await page.waitForFunction(n => document.querySelectorAll(".work-card").length===n,count);
        assert.equal(await button.getAttribute("aria-pressed"),"true");
        assert.equal(await page.locator(".filters button[aria-pressed=true]").count(),1);
        assert.match(await page.locator(".result-count").innerText(),new RegExp(String(count)));
        assert.ok(!terms.test(await page.locator("main").textContent()));
        if (index === 4) {
          await checkCopy(page,home+"/creations");
          assert.match(await page.locator(".work-card .field").innerText(),
            lang === "ja" ? /ブラウザゲーム開発/ : /Browser game development/);
          await ready(page);
          await page.waitForTimeout(350);
          await shot(page, lang + "-game-filter-" + width + ".jpg", true, mobile);
        }
      }
      await page.locator(".filters button").nth(4).focus();
      await page.keyboard.press("Space");
      await page.waitForSelector('.filters button:nth-child(5)[aria-pressed="true"]');
      assert.equal(await page.locator(".work-card").count(),1);
      await go(".work-card-link", "/creations/web-card-game");
      await press(page.locator(".disclosure summary"));
      await page.locator(".disclosure[open]").waitFor();
      await checkCopy(page, home+"/creations/web-card-game");
      await page.goBack();
      await page.waitForURL(base + home + "/creations");
    });
    for (const key of ["web","mobile","automation"]) {
      await check(name("service " + key), async () => {
        await open(page,home);
        const hash = "#service-" + key;
        await go('.capabilities a[href$="' + hash + '"]',"/services"+hash);
        await page.waitForFunction(id => {
          const rect = document.querySelector(id).getBoundingClientRect();
          return rect.top >= -1 && rect.top < innerHeight;
        }, hash);
        await go(hash + " a","/creations/" + (key === "automation" ? work[1] : work[0]));
      });
    }
    await check(name("CTA, copy and download"), async () => {
      await open(page,home);
      assert.match(await page.locator(".brief-notice").innerText(), lang === "ja" ? /コピー・保存専用.*送信はできません/ : /Copy or download only.*No online submission/);
      await go(".hero .button","/contact");
      assert.equal(await page.locator("form,input,textarea").count(),0);
      assert.match(await page.locator(".pending").innerText(),/受付準備中|not open yet/);
      assert.match(await page.locator(".pending").innerText(), lang==="ja" ? /コピーとダウンロード専用.*送信はできません/ : /only copy or download.*cannot send/);
      await press(page.locator(".enquiry-memo button"));
      await page.waitForFunction(() => document.querySelector(".copy-feedback").innerText.trim().length>0);
      const text = await page.evaluate(() => navigator.clipboard.readText());
      assert.match(text,/今の作業|Current task/);
      const hit = page.waitForEvent("download");
      await press(page.locator(".enquiry-memo a[download]"));
      const file = await hit;
      assert.equal(file.suggestedFilename(), "abocado-"+lang+".txt");
      assert.equal(await readFile(await file.path(),"utf8"), text);
      await go(".enquiry-page > .text-link","/services");
      await go(".enquiry-band .button","/contact");
    });
    for (const section of ["services","creations","apps","about","contact"]) {
      await check(name("navigation " + section), async () => {
        await open(page,home);
        if (mobile) {
          await press(page.locator(".menu-toggle"));
          await page.locator(".mobile-nav").waitFor();
        }
        const container = mobile ? ".mobile-nav" : ".desktop-nav";
        await go(container + ' a[href$="/' + section + '"]',"/"+section);
        assert.ok(await page.locator(".mobile-nav").isHidden());
        assert.equal(await page.locator("main").evaluate(el => el.inert), false);
        await go(".wordmark","");
        assert.equal(now(),home);
      });
    }
    await check(name("profile and articles"), async () => {
      await open(page,home+"/about");
      await press(page.locator("summary"));
      assert.equal(await page.locator(".career-list li").count(),15);
      await go(".owner > .text-link","/blog");
      assert.equal(await page.locator("main a[target='_blank']").count(),2);
    });
    if (mobile) {
      await check(name("menu keyboard, resize and history"), async () => {
        await open(page,home);
        const toggle = page.locator(".menu-toggle");
        await toggle.focus();
        await page.keyboard.press("Enter");
        await page.waitForSelector("main[inert]",{state:"attached"});
        await page.keyboard.press("Tab");
        await page.waitForFunction(() => document.activeElement === document.querySelector(".mobile-destinations a"));
        await shot(page, lang+"-menu-390.jpg",false,lang==="ja");
        await page.locator(".mobile-destinations a").last().focus();
        await page.keyboard.press("Tab");
        assert.ok(await page.locator(".wordmark").evaluate(el => el===document.activeElement));
        await page.keyboard.press("Shift+Tab");
        assert.ok(await page.locator(".mobile-destinations a").last().evaluate(el => el===document.activeElement));
        await page.keyboard.press("Escape");
        assert.ok(await toggle.evaluate(el => el===document.activeElement));
        await toggle.tap();
        await page.waitForSelector("main[inert]",{state:"attached"});
        await page.setViewportSize({width:1024,height:768});
        await page.waitForSelector("main:not([inert])",{state:"attached"});
        await page.setViewportSize({width:390,height:844});
        await toggle.tap();
        await go('.mobile-nav a[href$="/about"]',"/about");
        await page.goBack();
        await page.waitForURL(base+home);
        assert.equal(await toggle.getAttribute("aria-expanded"),"false");
        await page.goForward();
        await page.waitForURL(base+home+"/about");
        assert.equal(await toggle.getAttribute("aria-expanded"),"false");
      });
    }
    for (const id of products.slice(0,3)) {
      await check(name("product " + id), async () => {
        await open(page,home);
        await go('.product-link[href$="/' + id + '"]',"/apps/"+id);
        const external = page.locator("main a[target=_blank]");
        assert.equal(await external.count(),id==="experience-journal"?0:1);
        if(id==="experience-journal") assert.match(await page.locator(".field").innerText(),/開発中|In development/);
        await go(".back","/apps");
      });
    }
  } finally {
    await context.close();
  }
}

async function externalReview() {
  const page = await browser.newPage({baseURL:base,viewport:{width:1440,height:960}});
  page.setDefaultTimeout(12000);
  const destinations = [
    ["/ja/apps/mame-no-komichi","https://mame-no-komichi.vercel.app/","豆の小径"],
    ["/ja/apps/yusuke-kitchen","https://yusukekitchen.com/","ユースケの台所"],
    ["/ja/blog","https://tech-note-opal.vercel.app/tech-note/","orifolio"],
    ["/ja/blog","https://github.com/abocado-pj/tech-note","tech-note"],
    ["/ja","https://github.com/appar377/my-portfolio","my-portfolio"],
    ["/ja/apps/abocado-portfolio","https://my-portfolio-seven-sooty-62.vercel.app/ja","abocado"],
  ];
  for (const [path, target, title] of destinations) {
    await check("external " + target, async () => {
      await open(page,path);
      const link = page.locator('a[href="' + target + '"]').first();
      assert.equal(await link.getAttribute("target"),"_blank");
      const pending = page.waitForEvent("popup");
      await link.click();
      const tab = await pending;
      try {
        await tab.waitForURL(url => url.host === new URL(target).host, {waitUntil:"domcontentloaded",timeout:18000});
        await tab.waitForFunction(() => document.title.trim().length > 0, null, {timeout:12000});
        const text = await tab.title();
        const url = new URL(tab.url());
        results.external.push({target, title:text, url:url.origin+url.pathname});
        assert.equal(url.host,new URL(target).host);
        assert.equal(url.pathname.replace(/\/$/,""),new URL(target).pathname.replace(/\/$/,""));
        assert.ok(text.toLowerCase().includes(title), text);
      } finally { await tab.close(); }
    });
  }
  await page.close();
}

async function checkPublicBuild() {
  let inspected = 0;
  for (const dir of [".next/static", ".next/server/app"]) {
    const files = await readdir(dir, { recursive: true, withFileTypes: true });
    for (const file of files) {
      if (!file.isFile() || (!/\.(html|rsc)$/.test(file.name) && !(dir === ".next/static" && file.name.endsWith(".js")))) continue;
      const source = await readFile(join(file.parentPath, file.name), "utf8");
      // Scan only the output served to visitors. The approved source is an archive.
      assert.ok(!terms.test(source), "Review public copy in " + file.name);
      inspected++;
    }
  }
  assert.ok(inspected > routes.length);
  console.log("Public files inspected", inspected);
}

try {
  await check("public static HTML, RSC and client chunks", checkPublicBuild);
  for (const [w,h] of widths) await layoutPass(w,h);
  const page = await browser.newPage({baseURL:base,reducedMotion:"reduce"});
  observe(page);
  for (const w of [320,360,640,641,760,761,960,961,1024,1920]) {
    await page.setViewportSize({width:w,height:900});
    for (const path of ["/ja","/en","/ja/creations","/en/creations","/ja/contact","/en/contact"]) {
      await check("boundary " + w + path, async () => {
        await open(page,path);
        await verifyLayout(page,path,w,results.boundaries);
        assert.equal(await page.locator(".motion-toggle:visible").count(),0);
        if (path.length === 3) await heroContrast(page, path+"-reduced", w);
      });
    }
  }
  await page.close();
  for (const lang of ["ja","en"]) {
    for (const mobile of [false,true]) await operations(lang,mobile);
  }
  await externalReview();
} finally {
  await browser.close();
  await writeFile("review/results.json",JSON.stringify(results,null,2));
  const {layouts,boundaries,toggles,accessibility,operations,violations,errors,failures,external,network} = results;
  const summary = {
    sha:results.sha,browser:results.browser,layouts:layouts.length,boundaries:boundaries.length,
    toggles:toggles.length,audits:accessibility.length,contrast:accessibility.reduce((sum,t) => sum + t.contrast, 0),
    incomplete:[...new Set(accessibility.flatMap(t => t.incomplete.map(r => r[0])))],
    incompletePaths:accessibility.filter(t => t.incomplete.length).map(t => t.width+t.path),
    heroSamples: results.heroContrast.length,
    heroMin: Math.min(...results.heroContrast.flatMap(t => t.readout.map(v => v.ratio))),
    heroTablet: results.heroContrast.filter(t => t.width === 768).map(t => [t.path,Math.min(...t.readout.map(v => v.ratio))]),
    operations:operations.filter(t=>!t.startsWith("layout")&&!t.startsWith("boundary")).length,
    screenshots:results.screenshots.length,errors:errors.length,failures:failures.length,violations:violations.length,network:network.length,external,
  };
  console.log("STUDIO_REPORT", JSON.stringify(summary));
  console.log("STUDIO_ISSUES",JSON.stringify({errors:errors.slice(0,5),failures:failures.slice(0,12),violations:violations.slice(0,3),network:network.slice(0,8)}));
  console.log("STUDIO_CONTRAST",JSON.stringify(accessibility.filter(r=>r.incomplete.length).slice(0,2)));
  console.log("STUDIO_LAYOUT",JSON.stringify([...layouts,...boundaries].filter(l=>l.clipped.length||l.delta||l.headLines>2).slice(0,4)));
  if (failures.length || violations.length || errors.length || network.length ||
    results.heroContrast.length !== 32 || external.length !== 6 || layouts.length !== 136 || toggles.length !== 68 || accessibility.length !== 68 || boundaries.length !== 60) process.exitCode = 1;
}
