import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
const { webkit }=createRequire(join(process.env.RUNNER_TEMP,"review/package.json"))("playwright-core");
const origin="http://localhost:3077";
const results=[];
await mkdir("webkit-review",{recursive:true});
async function run(mode) {
  const browser=await webkit.launch({headless:true});
  const report={mode, version:browser.version(),log:[],errors:[]};
  const page=await browser.newPage({ viewport:{width:390,height:844},deviceScaleFactor:1,
    isMobile:true,hasTouch:true,locale:"ja",reducedMotion:"reduce" });
  const mark=Date.now();
  const say=(name,data)=>{
    report.log.push([name,Date.now()-mark,data]);
    console.log("OPTICS",mode,name,Date.now()-mark,JSON.stringify(data??""));
  };
  page.setDefaultTimeout(8000);
  page.on("pageerror",e=>report.errors.push(e.message.slice(0,120)));
  page.on("crash",()=>say("crash"));
  page.on("request",r=>{if(r.method()!=="GET"||new URL(r.url()).origin!==origin)report.errors.push("Unexpected request")});
  page.on("response",r=>{if(r.request().isNavigationRequest())say("document",r.status())});
  page.on("domcontentloaded",()=>say("DOM"));
  page.on("console",msg=>{if(/^LIFECYCLE [a-z]+$/.test(msg.text()))say(msg.text())});
  await page.addInitScript(()=>{
    for(const name of ["beforeunload","pagehide","pageshow","popstate"])addEventListener(name,()=>console.log("LIFECYCLE "+name));
  });
  try {
    const plain=mode.startsWith("plain");
    const back=mode.includes("back");
    const filtered=mode.includes("filter");
    const js=mode.includes("js");
    const go=mode.includes("goto");
    const base=origin+"/ja/creations";
    if(plain){
      await page.route("**/*",r=>r.fulfill({contentType:"text/html",body:"<!doctype html><main><h1>Work</h1></main>"}));
    }
    await page.goto(base+(mode==="entry"?"?filter=games":""));
    await page.waitForSelector(plain?"main h1":".filters");
    await page.waitForLoadState("networkidle");
    if(plain||mode.includes("history")) {
      await page.evaluate(()=>{ history.pushState({one:1},"","?filter=game"); history.pushState({two:2},"","?filter=work") });
    } else {
      if(filtered){
        await page.locator(".filters button:last-child").tap();
        await page.waitForFunction(()=>document.querySelectorAll(".work-list a").length===1);
      }
      if(back||mode==="detail") {
        await page.locator(".work-list a").last().tap();
        await page.waitForSelector(".case-page");
      }
    }
    if(back){
      if(js)await page.evaluate(()=>history.back());else await page.goBack();
      if(!plain&&!mode.includes("history"))await page.waitForSelector(".filters");
    }
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(280);
    say("reload",await page.evaluate(()=>[location.pathname,location.search,history.length]));
    if(go)await page.goto(page.url(),{waitUntil:"commit",timeout:11000});
    else if(js){
      const done=page.waitForEvent("domcontentloaded",{timeout:11000});
      await page.evaluate(()=>{ setTimeout(()=>location.reload(),30) });await done;
    }else await page.reload({waitUntil:"commit",timeout:11000});
    await page.waitForSelector("main h1");
    if(filtered&&back)await page.waitForFunction(()=>document.querySelectorAll(".work-list a").length===1);
    say("reload-ok");
    report.reloaded=true;
  }catch(e){
    report.failure=e.message.slice(0,95);say("problem",report.failure);
  }finally{
    results.push(report);await page.close().catch(()=>{});await browser.close().catch(()=>{});
  }
}
const jobs=["plain-back","plain-back-js","entry","filter","history-back","filter-back","filter-back-js","filter-back-goto","detail","back","back-js","back-goto"];
async function work(){while(jobs.length)await run(jobs.shift())}
await Promise.all([work(),work(),work()]);
await writeFile("webkit-review/history.json",JSON.stringify(results,null,2));
console.log("OPTICS_RESULTS",JSON.stringify(results.map(r=>[r.mode,r.reloaded??false,r.errors.length])));
if(results.some(r=>!r.reloaded||r.errors.length))process.exitCode=1;
