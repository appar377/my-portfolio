import { test } from "node:test";
import assert from "node:assert/strict";
import { createMailReadiness, mailFailure } from "../src/config/mail-readiness.ts";
import { buildMessage, createEnquiryLimit, deliveryConfig, enquirySchema } from "../src/config/contact.ts";

const input = {
  name: " Example ",
  email: "person@example.com",
  message: "Please review the app.\nWe have a first draft.",
};
const account = { to: "studio@example.com", user: "mail@example.com", pass: "unused" };

test("enquiry validation trims fields, rejects extra recipients and caps message size", () => {
  assert.equal(enquirySchema.parse(input).name, "Example");
  assert.ok(enquirySchema.safeParse({ ...input, message: "あ".repeat(5000) }).success);
  for (const invalid of [
    { name: " " }, { name: "a\nb" }, { name: "a".repeat(101) },
    { email: "x" }, { email: "a@example.com,b@example.com" },
    { message: "short" }, { message: "x".repeat(5001) },
    { website: "filled" }, { to: "user@example.com" }, { cc: "user@example.com" },
  ]) {
    assert.ok(!enquirySchema.safeParse({ ...input, ...invalid }).success);
  }
});

test("no delivery on previews, missing settings, disabled or different inbox", () => {
  const env = { GMAIL_USER: account.user, GMAIL_PASS: account.pass };
  for (const scope of ["preview", "development", "production"]) {
    assert.equal(deliveryConfig({ VERCEL_ENV: scope, ...env }), null);
    assert.equal(deliveryConfig({ VERCEL_ENV: scope, ...env, CONTACT_TO: account.to }), null);
  }
  assert.equal(deliveryConfig({ VERCEL_ENV: "production" }), null);
  assert.equal(deliveryConfig({ CONTACT_FORM_ENABLED: "false", ...env }), null);
});

test("only the fixed inbox is addressed and the visitor can receive a reply", () => {
  const mail = buildMessage(enquirySchema.parse(input), account);
  assert.equal(mail.to, account.to);
  assert.equal(mail.from.address, account.user);
  assert.equal(mail.replyTo.address, input.email);
  assert.ok(mail.text.endsWith(input.message));
  assert.ok(!mail.subject.includes("Example"));
  assert.ok(!("html" in mail));
  assert.ok(!JSON.stringify(mail).includes(account.pass));
});

test("double taps and bursts are limited while unrelated enquiries remain possible", () => {
  const accept = createEnquiryLimit();
  assert.ok(accept("a", input, 0));
  assert.ok(!accept("a", input, 2));
  assert.ok(!accept("b", input, 3));
  for (let i = 1; i <= 3; ++i) assert.ok(accept("a", { ...input, name: "User " + i }, 100 + i));
  assert.ok(!accept("a", { ...input, name: "Next" }, 104));
  assert.ok(accept("b", { ...input, name: "Next" }, 105));
  assert.ok(accept("a", input, 601000));
});

test("a concurrent wave shares one check without sending or holding message data", async () => {
  let now = 100;
  let calls = 0;
  const ready = createMailReadiness(() => now);
  const verify = async () => { calls++; return true; };
  const probe = () => ready.check(verify, () => assert.fail("unexpected failure"));
  assert.deepEqual(await Promise.all([probe(), probe(), probe()]), [true, true, true]);
  now += 899_999;
  assert.ok(await probe());
  assert.equal(calls, 1);
  now++;
  assert.ok(await probe());
  assert.equal(calls, 2);
  ready.remember(false);
  assert.equal(await probe(), false);
  now += 120_000;
  assert.ok(await probe());
  assert.equal(calls, 3);
});

test("a stale verification cannot overrule a newer delivery result", async () => {
  const ready = createMailReadiness();
  const check = ready.check(async () => true, () => assert.fail("unexpected failure"));
  ready.remember(false);
  assert.equal(await check, false);
});

test("timeouts and authentication failures disable sending without leaking response text", async () => {
  let now = 0;
  const ready = createMailReadiness(() => now, 10);
  const reasons: string[] = [];
  const report = (e: unknown) => reasons.push(mailFailure(e));
  assert.equal(await ready.check(() => new Promise<boolean>(() => {}), report), false);
  now += 120_000;
  assert.equal(await ready.check(async () => {
    throw { code: "EAUTH", response: "Do not report the server response" };
  }, report), false);
  assert.deepEqual(reasons, ["unconfirmed", "authentication"]);
  assert.equal(mailFailure({ code: "ETIMEDOUT" }), "connection");
  assert.equal(mailFailure({ code: "EMESSAGE" }), "rejected");
  assert.equal(mailFailure({ code: "Other server text" }), "unconfirmed");
  assert.equal(await ready.check(async () => true, report), false);
  now += 120_000;
  assert.equal(await ready.check(async () => true, report), true);
});
