import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
const { chromium } = createRequire(join(process.env.RUNNER_TEMP, "review/package.json"))("playwright-core");
const origin = "https://my-portfolio-seven-sooty-62.vercel.app";
const name = "Abocado 動作確認";
const email = "verification@example.com";
const message = "ポートフォリオの本番フォームからの到着確認です。ご返信は不要です。\n確認番号　ABOCADOFORM5EBBCBDB625874";
assert.equal(process.env.GITHUB_RUN_ATTEMPT, "1");
const browser = await chromium.launch({ channel: "chrome", headless: true });
let attempts = 0;
let sent = false;
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  locale: "ja-JP", reducedMotion: "no-preference", serviceWorkers: "block" });
page.setDefaultTimeout(15000);
const target = origin + "/api/contact";
let allow = false;
await page.route("**/*", async route => {
  const req = route.request();
  if (req.method() === "GET" && new URL(req.url()).origin === origin) return route.continue();
  if (allow && !attempts && req.url() === target && req.method() === "POST" &&
      req.headers()["content-type"] === "application/json") {
    allow = false;
    assert.deepEqual(req.postDataJSON(), { name, email, message, website: "" });
    attempts++;
    console.log("ONE_SUBMIT", attempts);
    return route.continue();
  }
  return route.abort();
});
try {
  await mkdir("receipt", { recursive: true });
  const current = await page.goto(origin + "/ja", { waitUntil: "load" });
  assert.equal(current.status(), 200);
  await page.locator(".story[data-depth]").waitFor();
  await page.locator(".menu-toggle").tap();
  await page.locator('.mobile-nav a[href="#contact"]').tap();
  await page.waitForFunction(() => Math.abs(document.getElementById("contact").getBoundingClientRect().top) < 2 &&
    document.querySelector(".passage").hidden && document.querySelector(".contact-form").dataset.state === "ready");
  const form = page.locator("#contact .contact-form");
  assert.equal(await form.getAttribute("action"), "/api/contact");
  assert.equal(await form.locator("[required]").count(), 3);
  await form.locator("#enquiry-name").fill(name);
  await form.locator("#enquiry-email").fill(email);
  await form.locator("#enquiry-message").fill(message);
  assert.ok(await form.locator(".send-enquiry").isEnabled());
  assert.equal(attempts, 0);
  const result = page.waitForResponse(res => res.url() === target && res.request().method() === "POST",
    { timeout: 36000 });
  allow = true;
  await form.locator(".send-enquiry").tap();
  const response = await result;
  const status = response.status();
  const accepted = (await response.json().catch(() => ({}))).delivered === true;
  console.log("ONE_RESPONSE", status, accepted, attempts);
  await page.waitForFunction(() => document.querySelector(".contact-form").dataset.state !== "sending");
  const state = await form.getAttribute("data-state");
  console.log("RECEIPT_UI", state);
  assert.equal(attempts, 1);
  assert.equal(accepted, true);
  assert.equal(status, 200);
  assert.equal(state, "sent");
  await page.locator(".contact-receipt").waitFor();
  await page.waitForTimeout(450);
  await page.screenshot({ path: "receipt/mobile.png" });
  assert.equal(await page.locator("[name=email]").count(), 0);
  sent = true;
} finally {
  await writeFile("receipt/check.json", JSON.stringify({ attempts, sent }));
  await browser.close();
}
