import { test } from "node:test";
import assert from "node:assert/strict";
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
