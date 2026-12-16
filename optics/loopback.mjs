import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { setTimeout as pause } from "node:timers/promises";
import { waitForLanding } from "../scripts/contact-landing.mjs";

const origin = "http://localhost:3077";
const account = "studio@example.com";
const testValue = "local-sink-only";
const api = "src/app/api/contact/route.ts";
const delivery = "src/config/contact.ts";
async function fixture(path, pattern, replacement) {
  const before = await readFile(path, "utf8");
  const after = before.replace(pattern, replacement);
  assert.notEqual(after, before);
  await writeFile(path, after);
}
if (process.argv[2] === "setup") {
  // Temporary test inputs in this isolated build only.
  await fixture(api, /https:\/\/my-portfolio-seven-sooty-62\.vercel\.app/, origin);
  await fixture(api, 'service: "gmail",', 'host: "127.0.0.1", port: 25252, secure: false,');
  const pin = createHash("sha256").update("abocado-inbox-v1:" + account).digest("hex");
  await fixture(delivery, /const approvedInbox = "[0-9a-f]{64}";/, 'const approvedInbox = "' + pin + '";');
  process.exit(0);
}
assert.equal(process.argv[2], "check");
const route = await readFile(api, "utf8");
assert.ok(route.includes('host: "127.0.0.1", port: 25252'));
assert.doesNotMatch(route, /service:|\.vercel\.app/);
const req = createRequire(join(process.env.RUNNER_TEMP, "review/package.json"));
const { chromium } = req("playwright-core");
const { SMTPServer } = req("smtp-server");
const { simpleParser } = req("mailparser");
const messages = [];
let connections = 0;
const sink = new SMTPServer({
  secure: false, disabledCommands: ["STARTTLS"], allowInsecureAuth: true,
  onAuth({username,password}, session, done) {
    if (username !== account || password !== testValue) return done(new Error("Unexpected test user"));
    connections++;
    done(null, {user:account});
  },
  onRcptTo(address, session, done) {
    if (address.address !== account) return done(new Error("Unknown test inbox"));
    done();
  },
  onData(source, session, done) {
    simpleParser(source).then(parsed => { messages.push(parsed); done(); }).catch(done);
  }
});
await new Promise(resolve=>sink.listen(25252,"127.0.0.1",resolve));
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "--hostname", "localhost", "--port", "3077"], {
  env:{PATH:process.env.PATH, HOME:process.env.HOME, NEXT_TELEMETRY_DISABLED:"1", VERCEL_ENV:"production", GMAIL_USER:account, GMAIL_PASS:testValue, NODE_ENV:"production"},
  stdio:"inherit"
});
let browser;
try {
  await mkdir("receipt", {recursive:true});
  let first;
  for (let i=0;i<30;i++){
    try {first=await fetch(origin+"/api/contact");break;} catch {await pause(350)}
  }
  assert.ok(first?.ok);
  assert.equal((await first.json()).available,true);
  console.log("VERIFY_WITHOUT_MESSAGE", connections,messages.length);
  assert.equal(connections,1);
  assert.equal(messages.length,0);
  browser = await chromium.launch({channel:"chrome",headless:true});
  for (const [lang,w,h] of [["ja",390,844],["en",1440,900]]) {
    const mobile = w<600;
    const page=await browser.newPage({viewport:{width:w,height:h},isMobile:mobile,hasTouch:mobile,locale:lang,serviceWorkers:"block"});
    page.setDefaultTimeout(14500);
    const input={name:"Abocado 動作確認",email:"verification@example.com",
      message:"ローカルのテスト用メールです。外部には送りません。\n確認番号　LOCAL"+lang,website:""};
    let posts=0;
    await page.route("**/*",route=>{
      const r=route.request();
      if (new URL(r.url()).origin!==origin) return route.abort();
      if (r.method()==="GET") return route.continue();
      if (r.url()===origin+"/api/contact" && r.method()==="POST" && !posts) {
        assert.deepEqual(r.postDataJSON(),input); posts++; console.log("LOCAL_SUBMIT",lang);
        return route.continue();
      }
      return route.abort();
    });
    await page.goto(origin+"/"+lang+(mobile?"":"/contact"),{waitUntil:"domcontentloaded"});
    if(mobile){
      await page.locator(".story[data-depth]").waitFor();
      await page.locator(".menu-toggle").tap();
      await page.locator('.mobile-nav a[href="#contact"]').tap();
      await waitForLanding(page);
    }
    const form=page.locator('.contact-form');
    await page.locator('.contact-form[data-state="ready"]').waitFor();
    for(const key of ["name","email","message"])await form.locator("#enquiry-"+key).fill(input[key]);
    const result=page.waitForResponse(r=>r.url()===origin+"/api/contact" && r.request().method()==="POST");
    if (mobile) await form.locator(".send-enquiry").tap();
    else await form.locator(".send-enquiry").click();
    const response=await result;
    console.log("LOCAL_RESULT",lang,response.status(),messages.length);
    assert.equal(response.status(),200);
    assert.deepEqual(await response.json(), {delivered:true});
    await form.locator(".contact-receipt").waitFor();
    assert.equal(await form.getAttribute("data-state"),"sent");
    assert.equal(posts,1);
    const m=messages.at(-1);
    assert.equal(m.to.value.length,1);
    assert.equal(m.to.value[0].address,account);
    assert.equal(m.replyTo.value[0].address,input.email);
    assert.ok(m.text.includes(input.message));
    assert.ok(m.text.includes(input.name));
    assert.ok(m.subject.includes("Abocado"));
    assert.ok(!m.cc && !m.bcc);
    await page.waitForTimeout(350);
    await page.screenshot({path:"receipt/"+lang+".png"});
    await page.close();
    console.log("CHECK_CONTENT",lang,"body reply-to recipient subject single receipt OK");
  }
  assert.equal(messages.length,2);
  console.log("LOCAL_ONLY",connections,messages.length);
} finally {
  await browser?.close();
  server.kill("SIGTERM");
  sink.close();
}
