import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { caseStudies, caseFor } from "../src/content/case-studies.ts";
import { studioProducts, appUsageLinks, productNotice } from "../src/content/apps.ts";
import { workCases } from "../src/content/work.ts";
import { careerItems } from "../src/content/career.ts";
import { services, quality, stages } from "../src/content/studio.ts";
import { contactFormEnabled } from "../src/config/contact.ts";
import { navigationItems } from "../src/content/navigation.ts";

test("six existing work routes and kinds remain separate from studio products", () => {
  assert.deepEqual(caseStudies.map((study) => study.id), workCases.map((work) => work.id));
  assert.equal(caseStudies.length, 6);
  const game = caseFor("web-card-game");
  assert.equal(game.field.ja, "ブラウザゲーム開発");
  assert.equal(game.field.en, "Browser game development");
  assert.match(game.responsibility.ja, /仕様.*設計・実装.*サーバー/);
  assert.match(game.responsibility.en, /requirements.*interface.*server/);
  assert.match(game.result.ja, /リアルタイム通信.*ユーザーテスト/);
  assert.match(game.result.en, /real time.*user testing/i);
  const copy = JSON.stringify([caseStudies, careerItems, workCases]);
  assert.doesNotMatch(copy, /[有無]償|[有無]報酬|[有無]給|pro[\s-]*bono|\b(?:un)?paid\b|free of charge/i);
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
  assert.deepEqual(studioProducts.map((app) => app.id), ["mame-no-komichi", "yusuke-kitchen", "experience-journal"]);
  assert.deepEqual(studioProducts.flatMap((app) => appUsageLinks(app).map((link) => link.url)), [
    "https://mame-no-komichi.vercel.app/", "https://yusukekitchen.com/",
  ]);
  for (const product of studioProducts) {
    assert.ok(existsSync("public/images/studio/" + product.id + ".svg"));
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
  assert.deepEqual(navigationItems.map((item) => item.path), ["services", "creations", "apps", "about", "contact"]);
});

test("enquiry template cannot submit or send personal data", () => {
  assert.equal(contactFormEnabled, false);
  const source = ["src/app/[locale]/contact/page.tsx", "src/components/EnquiryMemo.tsx"]
    .map((file) => readFileSync(file, "utf8")).join("\n");
  assert.match(source, /受付準備中/);
  assert.match(source, /not open yet/);
  assert.match(source, /コピーとダウンロード専用.*送信はできません/);
  assert.match(source, /only copy or download.*cannot send/);
  assert.doesNotMatch(source, /<form|<input|<textarea|fetch\(|mailto:|localStorage|sessionStorage|sendBeacon|\/api\/contact/);
});
