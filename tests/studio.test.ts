import { test } from "node:test";
import { createCamera } from "../src/components/scrollCamera.ts";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { caseStudies, caseFor } from "../src/content/case-studies.ts";
import { studioProducts, appUsageLinks, productNotice } from "../src/content/apps.ts";
import { workCases } from "../src/content/work.ts";
import { careerItems } from "../src/content/career.ts";
import { services, quality, stages } from "../src/content/studio.ts";
import { copy } from "../src/content/studio-pages.ts";
import { entries, filters } from "../src/content/work-index.ts";
import { navigationItems } from "../src/content/navigation.ts";

test("six existing work routes and kinds remain separate from studio products", () => {
  assert.deepEqual(
    caseStudies.map((study) => study.id),
    workCases.map((work) => work.id),
  );
  assert.equal(caseStudies.length, 6);
  const game = caseFor("web-card-game");
  assert.equal(game.field.ja, "ブラウザゲーム開発");
  assert.equal(game.field.en, "Browser game development");
  assert.match(game.responsibility.ja, /仕様.*設計・実装.*サーバー/);
  assert.match(game.responsibility.en, /requirements.*interface.*server/);
  assert.match(game.result.ja, /リアルタイム通信.*ユーザーテスト/);
  assert.match(game.result.en, /real time.*user testing/i);
  const copy = JSON.stringify([caseStudies, careerItems, workCases]);
  assert.doesNotMatch(
    copy,
    /[有無]償|[有無]報酬|[有無]給|pro[\s-]*bono|\b(?:un)?paid\b|free of charge/i,
  );
  for (const entry of caseStudies) {
    assert.ok(existsSync("public/images/atelier/" + entry.photo + ".webp"));
    for (const text of [entry.challenge, entry.responsibility, entry.result, entry.field]) {
      for (const locale of ["ja", "en"] as const) {
        assert.ok(text[locale].trim());
        assert.doesNotMatch(text[locale], /[%％]|[\w.+-]+@[\w-]+\./);
      }
    }
  }
  assert.throws(() => caseFor("not-an-id"));
});

test("product destinations and status are explicit in both languages", () => {
  assert.deepEqual(
    studioProducts.map((app) => app.id),
    ["mame-no-komichi", "yusuke-kitchen", "experience-journal"],
  );
  assert.deepEqual(
    studioProducts.flatMap((app) => appUsageLinks(app).map((link) => link.url)),
    ["https://mame-no-komichi.vercel.app/", "https://yusukekitchen.com/"],
  );
  for (const product of studioProducts) {
    assert.ok(existsSync("src/content/archive/images/studio/" + product.id + ".svg"));
    assert.equal(existsSync("public/images/studio/" + product.id + ".svg"), false);
    assert.ok(productNotice(product, "en"));
    assert.ok(productNotice(product, "ja"));
  }
  assert.match(productNotice(studioProducts[0], "ja"), /販売準備中/);
  assert.match(productNotice(studioProducts[0], "en"), /sales not open/);
  assert.equal(studioProducts[2].status, "development");
  assert.deepEqual(studioProducts[2].links, []);
});

test("service links, review and human acceptance have matching copy", () => {
  for (const service of services) assert.ok(caseFor(service.work));
  for (const step of [...stages, ...services]) {
    assert.ok(step.title.ja && step.title.en && step.body.ja && step.body.en);
  }
  assert.match(quality.ja.body, /コードレビュー、受入条件の確認は人/);
  assert.match(quality.en.body, /People.*review code.*acceptance criteria/);
  assert.deepEqual(
    navigationItems.map((item) => item.path),
    ["creations", "services", "about", "contact"],
  );
});

test("both locales use the same enquiry form with no public destination", () => {
  for (const key of ["ja", "en"] as const) {
    assert.ok(copy[key].contactLink && copy[key].notice);
    assert.doesNotMatch(JSON.stringify(copy[key]), /ひな形|受付準備中|worksheet|not open yet/i);
  }
  const source = readFileSync("src/components/ContactForm.tsx", "utf8");
  assert.match(source, /<form/);
  assert.match(source, /delivered === true/);
  assert.doesNotMatch(source, /mailto:|localStorage|sessionStorage|sendBeacon|@gmail|GMAIL_PASS|clipboard|download=/);
});

test("the live directory and both languages use the same six client records", () => {
  assert.deepEqual(
    entries.map(({ id }) => id),
    workCases.map(({ id }) => id),
  );
  assert.deepEqual(
    entries.map(({ filter }) => filter),
    workCases.map(({ category }) => category),
  );
  assert.equal(entries[5].ja.name, "ブラウザ向けカードゲーム");
  assert.equal(entries[5].en.name, "Browser card game");
  for (const locale of ["ja", "en"] as const) {
    assert.equal(copy[locale].filters.length, filters.length);
    assert.equal(copy[locale].stages.length, 3);
    for (const service of copy[locale].services) assert.ok(caseFor(service.work));
    for (const work of entries) {
      assert.ok(existsSync("public/optics/" + work.image + ".webp"));
      assert.ok(
        work[locale].caption && work[locale].name && work[locale].headline && work[locale].summary,
      );
    }
  }
  assert.match(copy.ja.quality[1], /仕様.*レビュー.*確認するのは人/);
  assert.match(copy.en.quality[1], /People decide.*review.*check/);
  assert.doesNotMatch(
    JSON.stringify([entries, copy, navigationItems]),
    /[無有]償|プロボノ|pro[ -]*bono|\b(?:un)?paid\b|自社プロダクト|技術記事|豆の小径|雄介の台所|体験記録|Orifolio/i,
  );
});

test("unlisted product and notes routes have no public content", () => {
  for (const path of ["apps", "apps/[id]", "blog", "blog/[id]"]) {
    const route = readFileSync("src/app/[locale]/" + path + "/page.tsx", "utf8");
    assert.match(route, /redirect\(.*creations/);
    assert.doesNotMatch(route, /appProjects|blogCopy|technicalNotesUrl/);
  }
});

test("one wheel step moves both film and iris through the same intermediate poses", () => {
  for (const fps of [30, 60, 120]) {
    const camera = createCamera();
    camera.measure([1530, 3660, 5700, 7700], 900);
    assert.equal(camera.sample(870, 0), 870);
    camera.step(1);
    let last = 870;
    for (let frame = 1; frame <= fps / 2; frame++) {
      const at = frame * 1000 / fps;
      const next = camera.sample(1110, at);
      assert.equal(camera.sample(1110, at), next);
      assert.ok(next >= last && next <= 1110);
      if (frame === 1) assert.ok(next > 870 && next < 1020);
      last = next;
    }
    assert.equal(last, 1110);
  }
});

test("reversal, normal scrolling and focus do not retain an old wheel target", () => {
  const camera = createCamera();
  camera.measure([1530, 3660, 5700], 900);
  assert.equal(camera.sample(800, 100), 800);
  assert.equal(camera.sample(856, 117), 856);
  camera.step(120);
  const entered = camera.sample(1080, 134);
  assert.ok(entered > 856 && entered < 1080);
  camera.step(145);
  const reversed = camera.sample(840, 151);
  assert.ok(reversed < entered && reversed > 840);
  camera.reset();
  assert.equal(camera.sample(820, 168), 820);
  camera.step(172);
  assert.equal(camera.sample(2020, 185), 2020);
  assert.equal(camera.sample(2110, 202), 2110);
  camera.measure([], 0);
  camera.step(210);
  assert.equal(camera.sample(250, 217), 250);
  assert.equal(camera.sample(430, 234), 430);
});

test("a wheel step glides through the pin and settles without an end snap", () => {
  for (const fps of [30, 60, 90, 120]) {
    const camera = createCamera();
    camera.measure([1530, 3660], 900);
    let previous = camera.sample(1320, 0);
    camera.step(1);
    const poses: number[] = [];
    for (let i = 1; i <= fps * .6; i++) {
      if (i === 2) camera.measure([1530.25, 3660], 900);
      const value = camera.sample(1560, 1000 * i / fps);
      assert.ok(value >= previous && value <= 1560);
      assert.ok(value - previous < 240 * 13 / fps);
      previous = value;
      poses.push(value);
    }
    assert.ok(poses.some(y => y > 1530 && y < 1560));
    assert.equal(previous, 1560);
    assert.ok(1560 - poses[poses.indexOf(1560) - 1] < .25);
  }
});

test("fine input keeps its fractional tail and a repeated paint is idempotent", () => {
  const camera = createCamera();
  camera.measure([1700, 3500], 840);
  camera.sample(1300, 0);
  camera.step(1, true);
  const p = camera.sample(1314, 16);
  assert.ok(p > 1300 && p < 1314);
  assert.equal(camera.sample(1314, 16), p);
  assert.ok(camera.sample(1314, 33) > p);
  camera.reset();
  assert.equal(camera.sample(1500, 50), 1500);
});

test("a continuous scroll never drops the camera offset after the last chapter", () => {
  for (const step of [36, 40]) {
    const camera = createCamera();
    camera.measure([1500, 3200, 4550, 6600], 844);
    let y = 6520;
    let p = camera.sample(y, 0);
    for (let i = 1; i <= 30; i++) {
      const now = i * 1000 / 60;
      if (i < 9) camera.step(now, step < 40);
      y += step;
      const next = camera.sample(y, now);
      assert.ok(next >= p && next - p <= step * 1.05, "jump after release " + (next - p));
      p = next;
    }
    for (let i = 31; i <= 70; ++i) p = camera.sample(y, i * 1000 / 60);
    assert.equal(p, y);
  }
});
