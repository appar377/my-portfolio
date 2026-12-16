// Record real Chrome frames on localhost. No cookies, remote pages or inputs.
import { strict as assert } from "node:assert";
import { createRequire } from "node:module";
import { link, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const load = createRequire(join(process.env.RUNNER_TEMP, "review/package.json"));
const { chromium } = load("playwright-core");
const browser = await chromium.launch({ channel: "chrome", headless: true });
await mkdir("walkthrough", { recursive: true });
const origin = "http://localhost:3077";

async function capture(width, height) {
  const phone = width < 500;
  const dir = join(process.env.RUNNER_TEMP, "walk-" + width);
  await mkdir(dir, { recursive: true });
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: phone,
    hasTouch: phone,
    locale: "ja-JP",
    reducedMotion: "no-preference",
    deviceScaleFactor: 1,
  });
  await page.route("**/*", (route) => {
    if (route.request().url() === origin + "/api/contact" && route.request().method() === "GET")
      return route.fulfill({ json: { available: true } });
    const request = route.request();
    if (request.method() === "GET" && new URL(request.url()).origin === origin)
      return route.continue();
    return route.abort();
  });
  await page.goto(origin + "/ja", { waitUntil: "load" });
  await page.waitForSelector(".story[data-depth]");
  await page.waitForFunction(() => document.querySelector("video").currentTime > 0);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((img) => {
      img.loading = "eager";
      return img.decode();
    }));
    const v = document.querySelector("video");
    v.pause();
    await new Promise((done) => {
      v.addEventListener("seeked", done, { once: true });
      v.currentTime = 0;
    });
  });
  const client = await page.context().newCDPSession(page);
  const frames = [];
  const writes = [];
  client.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    const file = "frame-" + frames.length + ".jpg";
    frames.push([file, metadata.timestamp]);
    writes.push(writeFile(join(dir, file), Buffer.from(data, "base64")));
    client.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await client.send("Page.startScreencast", {
    format: "jpeg", quality: 92, maxWidth: width, maxHeight: height, everyNthFrame: 1,
  });
  const windows = await page.evaluate(async () => {
    const video = document.querySelector("video");
    const pages = [...document.querySelectorAll(".chapter")];
    const ys = pages.map((p) => scrollY + p.getBoundingClientRect().top);
    const end = document.documentElement.scrollHeight - innerHeight;
    const pause = (ms) => new Promise((res) => setTimeout(res, ms));
    const glide = (to, duration) => new Promise((done) => {
      const from = scrollY;
      const start = performance.now();
      function tick(now) {
        const t = Math.min(1, Math.max(0, (now - start) / duration));
        const ease = t * t * (3 - 2 * t);
        scrollTo({ top: from + (to - from) * ease, behavior: "instant" });
        if (t === 1) done();
        else requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
    await video.play();
    await pause(12350);
    await glide(ys[0], 4450);
    await pause(950);
    for (const y of ys.slice(1)) {
      await glide(y, 2960);
      await pause(900);
    }
    await glide(end, 1450);
    await pause(1000);
    await glide(ys[2], 3200);
    await pause(600);
    await glide(ys[3] - innerHeight * .45, 1440);
    await pause(380);
    await glide(ys[3], 1540);
    await pause(700);
    return { ys, end, at: scrollY };
  });
  await client.send("Page.stopScreencast");
  await Promise.all(writes);
  await page.close();
  assert.ok(frames.length > 130);
  assert.ok(Math.abs(windows.at - windows.ys[3]) < 2);
  // Map browser timestamps to a 60 Hz timebase. A JPEG concat list
  // otherwise rounds the duration of every frame to 1/25 second before
  // the fps filter runs. Hold the last real frame across any missed paint.
  const fps = 60;
  const start = frames[0][1];
  const count = Math.ceil((frames.at(-1)[1] - start + .7) * fps);
  assert.ok(count >= 36 * fps && count <= 55 * fps);
  let at = 0;
  for (let n = 0; n < count; n++) {
    const time = start + n / fps;
    while (at + 1 < frames.length && frames[at + 1][1] <= time) at++;
    await link(join(dir, frames[at][0]), join(dir, "view-" + n + ".jpg"));
  }
  const out = "walkthrough/" + (phone ? "mobile" : "desktop") + ".mp4";
  execFileSync("ffmpeg", [
    "-v", "error", "-framerate", String(fps), "-i", join(dir, "view-%d.jpg"),
    "-frames:v", String(count), "-an",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "17", "-preset", "veryfast",
    "-movflags", "+faststart", "-y", out,
  ]);
  const info = JSON.parse(execFileSync("ffprobe", [
    "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,duration,nb_frames,avg_frame_rate",
    "-of", "json", out,
  ], { encoding: "utf8" })).streams[0];
  assert.equal(info.width, width);
  assert.equal(info.height, height);
  assert.equal(info.avg_frame_rate, fps + "/1");
  assert.equal(Number(info.nb_frames), count);
  console.log("CADENCE", width, info.avg_frame_rate, count, frames.length);
  assert.ok(Number(info.duration) >= 36 && Number(info.duration) <= 55);
  console.log("RECORD", out, frames.length, info.width, info.height, info.duration);
  return { out, uniqueFrames: frames.length, info, windows };
}
try {
  const captures = [];
  for (const size of [[1200, 750], [390, 844]]) captures.push(await capture(...size));
  await writeFile("walkthrough/verification.json", JSON.stringify({
    sha: process.env.GITHUB_SHA, browser: browser.version(), captures,
  }, null, 2));
} finally {
  await browser.close();
}
