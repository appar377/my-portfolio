// Same isolated replay on two local builds. No third-party requests or form input.
import { createRequire } from "node:module";
import { join } from "node:path";
import { writeFile, mkdir } from "node:fs/promises";
import assert from "node:assert/strict";
const {chromium} = createRequire(join(process.env.RUNNER_TEMP,"review/package.json"))("playwright-core");
const browser=await chromium.launch({channel:"chrome",headless:true});
const results=[];
await mkdir("timings",{recursive:true});
const measure=async(label,port,width,height,kind)=>{
  const origin = "http://localhost:"+port;
  const page = await browser.newPage({viewport:{width,height},hasTouch:width<600,isMobile:width<600,locale:"ja-JP",reducedMotion:"no-preference"});
  await page.route("**/*",r=>r.request().method()==="GET"&&new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message.slice(0,100)));
  if(kind==="light")await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type==="webgl2"?null:get.call(this,type,...args);
    };
  });
  await page.goto(origin+"/ja",{waitUntil:"load"});
  await page.waitForSelector(".story[data-depth]");
  await page.waitForFunction(()=>document.querySelector("video")?.currentTime>.08);
  await page.evaluate(async()=>{await document.fonts.ready; await Promise.all([...document.images].map(i=>{i.loading="eager";return i.decode()}))});
  const experiments={
    reference:"",
    bareVideo:".aperture,.film-content,.film-tools,.film::before,.film::after,.sapphire{display:none!important}.cinema{background:transparent!important}",
    mask:".aperture,.film::before,.film::after{display:none!important}.cinema{background:transparent!important}",
    static:".cinema video{visibility:hidden!important}",
    stillCamera:".cinema{transform:none!important;will-change:auto!important}",
    noFilm:".cinema,.film::before,.film::after{display:none!important}",
    videoFree:".film{visibility:hidden!important}",
    noGl:".passage{display:none!important}",
    caption:".chapter-face{background:#f1f7ff!important}.chapter-face>*{visibility:hidden!important}",
    fixed:".chapter-face{transform:none!important}",
    simple:".aperture,.film::before,.film::after{display:none!important}.cinema{background:transparent!important}.chapter-face::after,.bridge::before{display:none!important}.chapter-face{background:#f1f7ff!important}",
    feather:".passage[data-optics=light]::before{mask:none!important;filter:none!important;transform:translate(-20%,-25%) scale(4)!important}.chapter-face{background:#f1f7ff!important}"
  };
  const css = experiments[label];
  if(css)await page.addStyleTag({content:css});
  const cdp=await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  async function metrics(){
    const v=(await cdp.send("Performance.getMetrics")).metrics;
    return Object.fromEntries(v.filter(x=>/^(LayoutCount|RecalcStyleCount|LayoutDuration|RecalcStyleDuration|ScriptDuration|TaskDuration)$/.test(x.name)).map(x=>[x.name,x.value]));
  }
  const initial=await metrics();
  const trace=await page.evaluate(async({kind})=>{
    const sections=Array.from(document.querySelectorAll(".chapter"));
    const positions=sections.map(c=>scrollY+c.getBoundingClientRect().top);
    const distances=positions.map((p,i)=>[i===0?0:positions[i-1],p]);
    const video=document.querySelector("video");
    const passage=document.querySelector(".passage");
    const canvas=passage.querySelector("canvas");
    const ms=Math.round(innerHeight*1.15);
    const logs=[],busy=[],changes=[];
    const long = new PerformanceObserver(list=>{for(const e of list.getEntries())busy.push([Math.round(e.startTime),Math.round(e.duration)])});
    long.observe({type:"longtask"});
    const shifts=new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)changes.push([+e.value.toFixed(3),Math.round(scrollY),e.sources.map(s=>s.node?.className||s.node?.tagName||null)])});
    shifts.observe({type:"layout-shift"});
    const delay=()=>new Promise(next=>requestAnimationFrame(next));
    const quality=()=>{const e=video.getVideoPlaybackQuality();return [e.totalVideoFrames,e.droppedVideoFrames];};
    const run=async(name,from,to,length)=>{
      const events=[],base=quality();
      const begin=await delay();let previous=begin,lastY=scrollY;
      for(;;){
        const time=await delay();
        const f=Math.min(1,(time-begin)/length);
        const y=from+(to-from)*f;
        const live=scrollY;
        const radius=Number.parseFloat(passage.style.getPropertyValue("--r"))||0;
        events.push([+(time-previous).toFixed(2),Math.round(live),Math.round(live-lastY),passage.hidden?0:1,Math.round(radius),canvas.width,canvas.height]);
        previous=time;lastY=live;
        if(from!==to)scrollTo({top:y,behavior:"instant"});
        if(f===1)break;
      }
      const times=events.map(e=>e[0]).sort((a,b)=>a-b);
      const count=times.length;
      const v=quality();
      logs.push({name,duration:Math.round(previous-begin),from:Math.round(from),to:Math.round(to),frames:count,
        fps:+(1000*count/(previous-begin)).toFixed(1),p50:times[Math.floor(count*.5)],p95:times[Math.floor(count*.95)],max:times.at(-1),over34:times.filter(t=>t>34).length,over50:times.filter(t=>t>50).length,media:[v[0]-base[0],v[1]-base[1]],events});
    };
    await run("idle",0,0,410);
    for(let [i,[a,b]] of distances.entries()) {
      if(i>=2)break;
      if(i===0){await run("approach",a,b-innerHeight,ms);await run("work",b-innerHeight,b,ms*1.5);}
      else await run(["work","services","guide","contact"][i],a,b,ms*1.5);
    }
    const start=positions[1];
    await run("back",start,0,1990);
    await run("rest",0,0,360);
    long.disconnect();shifts.disconnect();
    return {logs,changes,busy,mode:passage.dataset.optics||"none",positions,viewport:[innerWidth,innerHeight],finalY:scrollY};
  },{kind});
  const done=await metrics();
  const costs=Object.fromEntries(Object.keys(done).map(k=>[k,+(done[k]-initial[k]).toFixed(3)]));
  const record={label,kind,width,...trace,costs,errors};
  results.push(record);
  console.log("FRAMES",label,width,kind,trace.mode,JSON.stringify(trace.logs.map(s=>[s.name,s.frames,s.fps,s.p95,s.max,s.over34,s.over50,s.media])));
  console.log("COSTS",label,width,kind,JSON.stringify([costs,trace.busy.length,Math.max(0,...trace.busy.map(e=>e[1])),trace.changes.reduce((a,b)=>a+b[0],0),trace.changes.sort((a,b)=>b[0]-a[0]).slice(0,3),trace.finalY,errors.length]));
  await page.close();
  assert.equal(errors.length,0);
};
try{
  for(const [w,h] of [[1440,900]]){
    for(const kind of ["auto","light"]){
      for(const label of kind==="auto"?["reference","bareVideo","mask","static","stillCamera","noFilm","videoFree","noGl","caption","fixed","simple","reference"]:["reference","feather"]){
        const port=3078;
        await measure(label,port,w,h,kind);
        await writeFile("timings/frames.json",JSON.stringify({version:browser.version(),results},null,2));
      }
    }
  }
}finally{await browser.close();}
