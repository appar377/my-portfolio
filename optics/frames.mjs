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
    const shifts=new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)changes.push(e.value)});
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
    await run("idle",0,0,850);
    for(let [i,[a,b]] of distances.entries()) {
      if(kind==="light" && i>=2)break;
      if(i===0){await run("approach",a,b-innerHeight,ms);await run("work",b-innerHeight,b,ms*1.5);}
      else await run(["work","services","guide","contact"][i],a,b,ms*1.5);
    }
    const start=positions[kind==="light"?1:3];
    await run("back",start,0,kind==="light"?1800:3600);
    await run("rest",0,0,360);
    long.disconnect();shifts.disconnect();
    return {logs,changes,busy,mode:passage.dataset.optics||"none",positions,viewport:[innerWidth,innerHeight],finalY:scrollY};
  },{kind});
  console.log("SLOW", label, width, kind, JSON.stringify(trace.logs.filter(l=>l.name==="back"||l.name==="work").map(l=>[l.name,l.events.filter(e=>e[0]>40).map(e=>[e[0],e[1],e[4]]).slice(0,8)])));
  const done=await metrics();
  const stops=[];
  for (const [scene, from, delta] of [[0,.53,224],[1,.69,142],[2,.56,195],[3,.57,205],[0,.89,160],[2,.70,-155],[3,.60,36]]){
    const y=Math.round(trace.positions[scene] - (1-from)*height);
    await page.evaluate(y=>scrollTo({top:y,behavior:"instant"}), y);
    await page.waitForTimeout(250);
    await page.evaluate(scene=>{
      const face=document.querySelectorAll(".chapter-face")[scene];
      const el=document.querySelector(".passage"), s=window.sample=[];
      const start=performance.now();
      function tick(t){
        s.push([+(t-start).toFixed(1),scrollY,+face.style.getPropertyValue("--caption"),el.hidden?-1:Math.round(parseFloat(el.style.getPropertyValue("--r"))),+face.parentNode.getBoundingClientRect().top.toFixed(2)]);
        if(t<start+680)requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    },scene);
    await page.mouse.wheel(0,delta);
    await page.waitForTimeout(740);
    const events=await page.evaluate(()=>window.sample);
    const maxStep=i=>Math.max(...events.slice(1).map((p,j)=>i===3&&(p[i]<0||events[j][i]<0)?0:Math.abs(p[i]-events[j][i])));
    const changes=i=>events.slice(1).filter((e,j)=>e[i]!==events[j][i]).length;
    const stats=[scene,from,delta,events.at(-1)[1]-y,+(maxStep(2)).toFixed(3),changes(2),maxStep(3),changes(3),+maxStep(4).toFixed(1),Math.round(maxStep(0)),events.at(-1)[2]];
    stops.push({stats,events});
  }
  trace.stops=stops;
  const ramp=await page.evaluate(async()=>{
    const pane=document.querySelector("#contact");
    const next=()=>new Promise(done=>requestAnimationFrame(done));
    const at=scrollY+pane.getBoundingClientRect().top;
    const out=[];
    for(let type of ["touch","wheel"]){
      scrollTo({top:at-132,behavior:"instant"});
      await new Promise(done=>setTimeout(done,580));
      const list=[];
      const add=(t)=>list.push([Math.round(t),scrollY,+pane.querySelector(".chapter-lock").getBoundingClientRect().top.toFixed(2)]);
      add(await next());
      for(let i=0;i<16;i++){
        if(type==="wheel")window.dispatchEvent(new WheelEvent("wheel",{deltaY:40}));
        else if(i<3)window.dispatchEvent(new Event("touchmove"));
        scrollBy({top:type==="wheel"?40:25,behavior:"instant"});
        add(await next());
      }
      for(let i=0;i<35;i++)add(await next());
      let maxMove=0,backwards=0;
      for(let i=1;i<list.length;i++){
        const dx=list[i-1][2]-list[i][2];
        if(dx < -.1)backwards++;
        maxMove=Math.max(maxMove,dx);
      }
      out.push({type,maxMove:+maxMove.toFixed(1),backwards,final:list.at(-1)[2],list});
    }
    return out;
  });
  trace.ramp=ramp;
  console.log("RAMP",label,width,JSON.stringify(ramp.map(k=>[k.type,k.maxMove,k.backwards,k.final])));
  console.log("LANDINGS",label,width,kind,JSON.stringify(stops.map(s=>s.stats)));
  const costs=Object.fromEntries(Object.keys(done).map(k=>[k,+(done[k]-initial[k]).toFixed(3)]));
  const record={label,kind,width,...trace,costs,errors};
  results.push(record);
  console.log("FRAMES",label,width,kind,trace.mode,JSON.stringify(trace.logs.map(s=>[s.name,s.frames,s.fps,s.p95,s.max,s.over34,s.over50,s.media])));
  console.log("COSTS",label,width,kind,JSON.stringify([costs,trace.busy.length,Math.max(0,...trace.busy.map(e=>e[1])),trace.changes.reduce((a,b)=>a+b,0),trace.finalY,errors.length]));
  if (!label.startsWith("second-")) {
    for (const [name,frac] of [["tunnel",.54],["arrival",.76],["contact",1]]) {
      await page.evaluate(frac=>{
        const e=document.querySelector("#contact");
        scrollTo({top:scrollY+e.getBoundingClientRect().top-(1-frac)*innerHeight,behavior:"instant"});
      },frac);
      await page.waitForTimeout(600);
      await page.screenshot({path:"timings/"+label+"-"+width+"-"+name+".png"});
    }
  }
  await page.close();
  assert.equal(errors.length,0);
};
try{
  for(const [w,h] of [[1440,900],[390,844]]){
    for(const kind of ["auto"]){
      const builds = process.argv.slice(2);
      const bothWays = kind === "auto" ? [...builds, ...builds.slice().reverse().map(k=>"second-"+k)] : builds;
      for(const arg of bothWays){
        const [label,port]=arg.split(":");
        await measure(label,port,w,h,kind);
        await writeFile("timings/frames.json",JSON.stringify({version:browser.version(),results},null,2));
      }
    }
  }
}finally{await browser.close();}
const sharp = createRequire(join(process.env.RUNNER_TEMP,"review/package.json"))("sharp");
for(const [w,h] of [[1440,900],[390,844]]) {
  const panels=[];
  for(const [i,name] of ["tunnel","arrival","contact"].entries())
    for(const [col,key] of ["before","after"].entries())
      panels.push({input:"timings/"+key+"-"+w+"-"+name+".png",left:col*(w+12),top:i*(h+12)});
  await sharp({create:{width:2*w+12,height:3*h+24,channels:3,background:"#1a304b"}})
    .composite(panels).png().toFile("timings/before-after-"+w+".png");
}
await writeFile("timings/readme.txt", "Left column: 889bb50. Right column: 5ebbcbd. Top to bottom: tunnel, arrival, contact. Both run on localhost with email disabled. All recordings use Chrome viewport emulation. The timing samples precede screenshot capture.\n");
