// Diagnostic variants of one local browser journey. Use the unmodified production
// build, select browser capabilities and vary only the interactions.
import { createRequire } from "node:module";
import { join } from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
const { webkit } = createRequire(join(process.env.RUNNER_TEMP,"review/package.json"))("playwright-core");
const origin = "http://localhost:3077";
const results = [];
await mkdir("webkit-review", { recursive: true });

async function run(mode) {
  const browser = await webkit.launch({headless:true});
  const report = { mode, version: browser.version(), log: [], errors: [] };
  const page = await browser.newPage({ viewport: {width:390,height:844}, deviceScaleFactor:1,
    isMobile:true, hasTouch:true, locale:"ja", reducedMotion:mode==="static"?"reduce":"no-preference" });
  const mark = Date.now();
  let reload = 0;
  const say = (name, data) => {
    report.log.push([name, Date.now()-mark, data]);
    console.log("OPTICS",mode,name,Date.now()-mark,JSON.stringify(data??""));
  };
  page.setDefaultTimeout(11000);
  page.on("pageerror", e=>report.errors.push(e.message.slice(0,120)));
  page.on("crash", ()=>say("crash", Date.now()-reload));
  page.on("request", r=>{
    if(r.method()!=="GET"||new URL(r.url()).origin!==origin) report.errors.push("Unexpected request");
  });
  page.on("response", r=>{ if(r.request().isNavigationRequest())say("document",r.status()) });
  await page.addInitScript((mode)=>{
    if (mode==="nogl"||mode==="still") {
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(name,...options) {
        return name.startsWith("webgl")?null:get.call(this,name,...options);
      };
    }
    if (mode==="novideo"||mode==="still") {
      Object.defineProperty(HTMLMediaElement.prototype,"src",{
        configurable:true,
        get(){return this.getAttribute("src")||""},
        set(){this.setAttribute("src","data:video/mp4;base64,AAAA")}
      });
    }
  },mode);
  const tap = (s)=>page.locator(s).tap();
  const nav = async (where)=>{
    await tap(".menu-toggle");
    await tap('.mobile-nav a[href="'+where+'"]');
  };
  const rest=async()=>{
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(180);
  };
  const at=async (id,ratio)=>{
    await page.locator("#"+id).evaluate((el,r)=>scrollTo({top:scrollY+el.getBoundingClientRect().top-innerHeight*r,behavior:"instant"}),ratio);
    await page.waitForTimeout(180);
  };
  const checkLinks=async (id,r,selector)=>{
    await at(id,r);
    const hit=await page.locator(selector).evaluate((el)=>{
      const b=el.getBoundingClientRect(),p=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
      return [getComputedStyle(el).opacity,getComputedStyle(el).pointerEvents,el.contains(p)];
    });
    say("hit-"+id+"-"+r,hit);
  };
  const stopAt = (id)=>page.waitForFunction((id)=>Math.abs(document.getElementById(id).getBoundingClientRect().top)<2,id);
  try {
    const direct=mode==="list";
    await page.goto(origin+(direct?"/ja/creations":"/ja"));
    await rest();
    if(!direct){
      if (mode!=="static"){
        await page.waitForSelector(".story[data-depth]");
        await page.waitForFunction(()=>document.querySelector("video").currentTime>0||
          document.querySelector(".prologue").dataset.fallback==="true");
        if (await page.locator(".toggle-film").isVisible()) {
          await tap(".toggle-film");await tap(".toggle-film");
        }
        if (mode!=="home"){
          for (const id of ["work","services","guide","contact"])await at(id,.46);
          if(mode==="full"||mode==="nogl"){
            await checkLinks("services",.95,".home-work > .line-link");
            await checkLinks("guide",.24,".home-guide .line-link");
          }
        }
      }
      say("loaded", await page.evaluate(()=>[document.querySelector("video").videoWidth,
        document.querySelector(".passage").dataset.optics,document.querySelector(".prologue").dataset.fallback]));
      await page.evaluate(()=>scrollTo({top:0,behavior:"instant"}));
      await page.waitForTimeout(200);
      if(mode!=="home"&&mode!=="scenes"){
        await nav("#contact");await stopAt("contact");
        await tap("#contact .sheet-link");
        await page.waitForSelector(".contact-page .notice");
        await page.goBack();await stopAt("contact");
        say("contact");
        const isLocale=mode!=="nolocale";
        if(isLocale) {
          const alt='.site-footer .language-switch a[href="/en#contact"]';
          await page.locator(alt).evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
          await page.waitForTimeout(240);
          await tap(alt);
          await page.waitForURL(origin+"/en#contact");
          await page.waitForFunction(()=>document.documentElement.lang==="en");
          await stopAt("contact");
          say("locale");
        }
        if(mode!=="nomediachange"&&mode!=="static"){
          await page.emulateMedia({ reducedMotion:"reduce" });
          await page.waitForFunction(()=>!document.querySelector(".story[data-depth]")&&!document.querySelector("video")?.getAttribute("src"));
        }
        await page.evaluate(()=>scrollTo({top:0,behavior:"instant"}));
        await page.waitForTimeout(180);
        if(mode!=="localeonly"){
          await nav((isLocale?"/en":"/ja")+"/creations");
          await page.waitForSelector(".work-page");
          if(isLocale){
            await tap(".site-header .language-switch a:not([aria-current])");
            await page.waitForURL(origin+"/ja/creations");
            await page.waitForFunction(()=>document.documentElement.lang==="ja");
          }
        }
      }
    }
    if(!["home","scenes","localeonly"].includes(mode)) {
      await tap(".filters button:last-child");
      const filtered=()=>page.waitForFunction(()=>document.querySelectorAll(".work-list a").length===1);
      await filtered();
      await tap(".work-list a");
      await page.waitForSelector(".case-page");
      await page.goBack(); await filtered();
    }
    await rest();
    reload=Date.now();say("reload",new URL(page.url()).pathname);
    await page.reload({waitUntil:"commit",timeout:37000});
    await page.waitForSelector("main h1");say("reload-ok",Date.now()-reload);
    report.reloaded=true;
  } catch(e) {
    report.failure=e.message.slice(0,140);
    say("problem",report.failure);
  } finally {
    results.push(report);
    await page.close().catch(()=>{});
    await browser.close().catch(()=>{});
  }
}

const queue=["full","nogl","novideo","still","static","nomediachange","nolocale","list","home","scenes","localeonly"];
async function worker(){while(queue.length)await run(queue.shift())}
await Promise.all([worker(),worker()]);
await writeFile("webkit-review/probes.json",JSON.stringify(results,null,2));
console.log("OPTICS_RESULTS",JSON.stringify(results.map(r=>[r.mode,r.reloaded||r.failure,r.errors.length])));
if(results.some(r=>!r.reloaded||r.errors.length))process.exitCode=1;
