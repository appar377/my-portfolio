"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cameraFor } from "./scrollCamera";
import { wantsLessMotion } from "./MotionSetting";
import { createPassage, type Passage } from "./OpticalPassage";

const clamp = (n: number) => Math.min(1, Math.max(0, n));
const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const px = (n: number) => n.toFixed(2) + "px";
const move = (x: number, y: number, z: number, angle: number) =>
  `translate3d(${px(x)},${px(y)},0) rotate(${angle.toFixed(3)}deg) scale(${z.toFixed(5)})`;

function anchor(element: HTMLElement, frame: HTMLElement, x: number, y: number) {
  let left = element.offsetWidth * x;
  let top = element.offsetHeight * y;
  let el: HTMLElement | null = element;
  while (el && el !== frame) {
    left += el.offsetLeft;
    top += el.offsetTop;
    el = el.offsetParent as HTMLElement | null;
  }
  return [left, top];
}

// A projection, a CSS clipping plane and the optical shader all use the
// same vanishing point. No wheel, touch or browser history is intercepted.
function flight(scene: number, progress: number, start: number[], w: number, h: number): Passage {
  const t = progress;
  const across = ease(t / 0.54);
  const turn = Math.sin(2 * Math.PI * t) * Math.sin(Math.PI * t);
  const side = Math.min(w, h);
  const far = Math.hypot(w, h) * 0.565;
  const aperture = side * 0.155;
  // Expand over one continuous arc, then rest before the sticky release.
  // The old second acceleration fell on the exact frame the text came in.
  const radius = aperture * ease((t - 0.075) / 0.43) +
    (far - aperture) * ease((t - 0.43) / 0.43) ** 1.16;
  return {
    x: start[0] + (w / 2 - start[0]) * across + side * 0.061 * turn * (scene % 2 ? -1 : 1),
    y: start[1] + (h / 2 - start[1]) * across + side * 0.042 * turn,
    ratio: 0.72 + 0.28 * ease(t / 0.66),
    radius,
    edge: side * 0.028 + (far * 1.7) * ease(t / 0.476),
    opacity: ease(t / 0.196) * (1 - ease((t - 0.75) / 0.11)),
    progress: t,
    scene,
  };
}

function mountChapters(root: HTMLElement, surface: HTMLElement, layout: () => void) {
  const query = matchMedia(
    "(prefers-reduced-motion: no-preference) and (min-height: 601px) and (min-width: 701px), " +
      "(prefers-reduced-motion: no-preference) and (min-height: 601px) and (orientation: portrait)",
  );
  const chapters = Array.from(root.querySelectorAll<HTMLElement>(".chapter")).map((page) => ({
    page,
    track: page.querySelector<HTMLElement>(".chapter-track")!,
    lock: page.querySelector<HTMLElement>(".chapter-lock")!,
    face: page.querySelector<HTMLElement>(".chapter-face")!,
    subject: page.querySelector<HTMLElement>(".prints, .arch, .prisms, .paperweight"),
  }));
  const prologue = root.querySelector<HTMLElement>(".prologue");
  if (!prologue || !chapters.length) return null;
  const film = prologue;
  const camera = cameraFor(film);
  const unlisten = camera.listen();
  const passage = createPassage(surface);
  let update = true;
  let active = false;
  let focusFrame = 0;
  let waypoints: number[][] = [];
  let arrivals: number[][] = [];
  let heights: number[] = [];
  let starts: number[] = [];
  const previous = chapters.map(() => "");
  const clear = (lock: HTMLElement) => {
    lock.removeAttribute("data-sailing");
    lock.style.removeProperty("clip-path");
    lock.style.removeProperty("translate");
  };
  let distance = 0;
  let width = 0;
  let height = 0;
  function measure() {
    update = true;
    layout();
  }
  // Give the browser a chance to link the glass shader in the background
  // before the first scroll. Never allocate it in the static layout.
  let cancelWarmup: (() => void) | undefined;
  function warmup() {
    cancelWarmup?.();
    if (!active) return;
    const prepare = () => {
      if (!active || document.hidden) return;
      passage.prepare();
      const timer = window.setTimeout(() => {
        if (active && !document.hidden) passage.warm(width, height);
      }, 180);
      cancelWarmup = () => window.clearTimeout(timer);
    };
    if (typeof window.requestIdleCallback === "function") {
      const idle = window.requestIdleCallback(prepare);
      cancelWarmup = () => window.cancelIdleCallback(idle);
    } else {
      const timer = window.setTimeout(prepare, 320);
      cancelWarmup = () => window.clearTimeout(timer);
    }
  }
  function mode() {
    // The soft keyboard can briefly turn a portrait device into a short
    // viewport. Avoid removing several screenfuls above the focused field.
    const editing = root.querySelector(".contact-form :is(input, textarea):focus");
    if (active && editing && document.documentElement.clientWidth === width &&
        !wantsLessMotion() && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      measure();
      return;
    }
    active = query.matches && !wantsLessMotion();
    warmup();
    root.toggleAttribute("data-depth", active);
    if (!active) {
      passage.suspend();
      camera.measure([], 0);
    }
    previous.fill("");
    for (const { track, lock, face, subject } of chapters) {
      if (subject?.classList.contains("paperweight")) subject.style.removeProperty("transform");
      track.removeAttribute("data-present");
      track.style.removeProperty("--pin");
      clear(lock);
      face.style.removeProperty("--caption");
      face.removeAttribute("data-travelling");
      face.style.removeProperty("--departure");
      face.style.removeProperty("opacity");
      face.style.removeProperty("transform");
      face.style.removeProperty("transform-origin");
    }
    surface.hidden = true;
    // Set the first pose synchronously. Otherwise the newly overlapping
    // work chapter can paint in front of the film for one frame on WebKit.
    update = true;
    if (active) paint(window.scrollY);
    window.dispatchEvent(new Event("storylayout"));
    layout();
  }
  function paint(nativeY: number, now = performance.now()) {
    if (!active) return;
    const firstActive = film.dataset.fallback !== "true";
    if (update) {
      starts = chapters.map(({ page }) => page.getBoundingClientRect().top + nativeY);
      width = document.documentElement.clientWidth;
      height = innerHeight;
      distance = Math.max(1, -parseFloat(getComputedStyle(chapters[0].page).marginBottom));
      heights = chapters.map(({ lock }) => lock.offsetHeight);
      arrivals = [];
      waypoints = chapters.map(({ face, subject }, i) => {
        if (!subject) {
          arrivals.push([width / 2, height / 2]);
          return [width / 2, height / 2];
        }
        const mobile = width <= 700;
        const [u, v] = i === 0 ? [0.365, 0.353] : i === 1 ?
          [0.49, 0.411] : [mobile ? 0.804 : 0.759, mobile ? 0.496 : 0.454];
        const [x, y] = anchor(subject, face, u, v);
        // See the objects at the far end, before the captions enter the frame.
        arrivals.push(anchor(subject, face,
          [0.398, 0.479, 0.474, 0.54][i], [0.407, 0.56, 0.49, 0.49][i]));
        return [x, Math.max(height * .17, Math.min(height * .8, y - Math.max(0, heights[i] - distance)))];
      });
      waypoints.unshift([width * 0.5, height * 0.5]);
      camera.measure(starts, distance);
    }
    const scroll = camera.sample(nativeY, now);
    if (scroll !== nativeY) layout();
    // Give all four arrivals the same quiet interval before document flow.
    const times = starts.map((start, i) => {
      const y = start - scroll;
      if ((i === 0 && !firstActive) || y < .75) return 1;
      const p = clamp(1 - y / distance);
      return p >= .86 ? 1 : p;
    });
    const flights = times.map((t, i) => t > 0 && t < 1 ? flight(i, t, waypoints[i], width, height) : undefined);
    chapters.forEach(({ face, lock, track, subject }, i) => {
      if (update) track.style.setProperty("--pin", px(Math.min(0, distance - heights[i])));
      const arriving = flights[i];
      const exiting = flights[i + 1];
      const departure = exiting?.progress ?? (times[i + 1] || 0);
      const old = i < chapters.length - 1 && times[i + 1] === 1;
      const hidden = old || times[i] === 0 || (arriving?.radius ?? 1) < .25;
      const state = hidden ? "away" : arriving ? "in" + arriving.progress :
        exiting ? "out" + exiting.progress : "read";
      // A large wheel step can carry the native scroller into the reading
      // area before the lens has settled. Offset only the unpinned part,
      // and give it back over the same frames as the lens. Never scrollTo.
      const travel = i === chapters.length - 1 ? Infinity : Math.max(0, heights[i] - distance);
      const within = (y: number) => Math.max(0, Math.min(travel, y - starts[i]));
      const correction = hidden || scroll === nativeY ? 0 : within(nativeY) - within(scroll);
      if (Math.abs(correction) > .05) lock.style.translate = `0 ${px(correction)}`;
      else if (lock.style.translate) lock.style.removeProperty("translate");
      if (!update && previous[i] === state) return;
      previous[i] = state;
      track.toggleAttribute("data-present", !hidden);
      lock.toggleAttribute("data-sailing", !!(arriving || exiting));
      // One opacity drives the caption and its hit targets. Stopping on a
      // readable frame in either direction must leave the links usable.
      const arrival = ease((times[i] - 0.565) / 0.235);
      const caption = Math.min(arrival, clamp(1 - (departure - 0.04) * 5.5));
      face.style.setProperty("--caption", caption.toFixed(4));
      face.style.setProperty("--departure", departure.toFixed(4));
      // Once an opaque tube covers the view the previous page no longer
      // needs a magnified backing store.
      face.style.opacity = exiting && departure > .35
        ? String(1 - ease((departure - .35) / .12)) : "";
      face.toggleAttribute("data-travelling", caption < 0.72);
      // The final subject travels on its own plane. On phones its resting
      // position is high above the viewport centre, beside the heading.
      const jewel = i === chapters.length - 1 ? subject : null;
      if (!arriving && jewel) jewel.style.removeProperty("transform");
      if (arriving) {
        const { x, y, ratio, radius, progress: t } = arriving;
        // Keep the iris a little wider than the wall's inner edge.
        lock.style.clipPath = `ellipse(${px(radius*ratio*1.015)} ${px(radius*1.015)} at ${px(x)} ${px(y)})`;
        face.style.transformOrigin = `${px(width/2)} ${px(height/2)}`;
        const growth = 0.38 + 0.62 * ease((t - 0.21) / 0.46);
        const focus = 1 - ease((t - 0.44) / 0.29);
        const [u, v] = arrivals[i] ?? [width / 2, height / 2];
        const room = Math.max(0, .5 * growth * Math.min(width, height) - radius * 1.08);
        const aim = (v: number) => jewel ? 0 : Math.max(-room, Math.min(room, v * focus * growth));
        if (jewel) {
          const lift = 1 - ease((t - .52) / .265);
          const scale = 1 + (width <= 700 ? .62 : .05) * lift;
          jewel.style.transform = move((width / 2 - u) * lift, (height / 2 - v) * lift, scale, 0);
        }
        const drift = 1 - ease((t - 0.50) / 0.21);
        face.style.transform = move((x - width / 2) * drift + aim(width / 2 - u),
          (y - height / 2) * drift + aim(height / 2 - v), growth,
          (i % 2 ? -1 : 1) * 5 * (1 - ease(t / 0.48)));
      } else {
        lock.style.removeProperty("clip-path");
        if (exiting) {
          const { x, y, progress: t } = exiting;
          const [u, v] = waypoints[i+1];
          face.style.transformOrigin = `${px(u)} ${px(v + Math.max(0, heights[i] - distance))}`;
          // Translate into the reflection, keeping the sheet axis-aligned.
          // The glass shader supplies the roll. Only enlarge the area that
          // is visible before the bore covers the outer corners.
          const flightTime = Math.min(.41, t);
          const zoom = 1 + 1.16 * ease(flightTime / .43) ** 1.55;
          face.style.transform = move(x-u, y-v, zoom, 0);
        } else {
          face.style.transformOrigin = "";
          face.style.transform = "";
        }
      }
    });
    if (scroll > 0 && firstActive && starts[0] > scroll && starts[0] - scroll < distance * 1.5)
      passage.prepare();
    passage.project(flights.find((p) => p !== undefined), width, height);
    update = false;
    return starts[0] - scroll;
  }
  // Focus on a control beyond the aperture must also reveal that control.
  function reveal(event: FocusEvent) {
    const link = event.target;
    if (!active || !(link instanceof HTMLElement) || !link.matches(":focus-visible")) return;
    if (!link.matches("a, button, input, textarea")) return;
    const idx = chapters.findIndex(({ face }) => face.contains(link));
    if (idx < 0 && !film.contains(link)) return;
    cancelAnimationFrame(focusFrame);
    focusFrame = requestAnimationFrame(() => {
      if (document.activeElement !== link) return;
      const rect = link.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const seen = link.contains(document.elementFromPoint(x, y));
      const entering = idx < 0 ? film.dataset.entered === "true" :
        !!chapters[idx].lock.style.clipPath || !!chapters[idx].face.style.transform;
      if (seen && !entering && rect.top > 0 && rect.bottom < innerHeight) return;
      const top = scrollY + (idx < 0 ? film : chapters[idx].page).getBoundingClientRect().top;
      // The page can be taller than the viewport. Clamp the adjustment to
      // the readable interval, before the next chapter starts to cover it.
      const delta = idx < 0 ? 0 : anchor(link, chapters[idx].face, 0, 0)[1];
      const travel = idx < 0 ? 0 : Math.max(0, chapters[idx].lock.offsetHeight - innerHeight);
      const offset = Math.min(travel, Math.max(0, delta - innerHeight * 0.45));
      camera.reset();
      window.scrollTo({ top: top + offset, behavior: "instant" });
    });
  }
  const observer = new ResizeObserver(measure);
  // A responsive picture or a late font can move the object while the
  // chapter itself is still the same height. Refresh the optical axis too.
  for (const { lock, subject } of chapters) {
    observer.observe(lock);
    if (subject) observer.observe(subject);
  }
  observer.observe(film);
  observer.observe(root);
  window.addEventListener("resize", measure);
  query.addEventListener("change", mode);
  window.addEventListener("motionchange", mode);
  root.addEventListener("focusin", reveal);
  mode();
  // The initial native jump can precede hydration and the final chapter heights.
  // Restore only a direct fragment visit, without intercepting manual scroll.
  const target = location.hash === "#contact" || location.hash === "#selected"
    ? document.getElementById(location.hash.slice(1))
    : null;
  let pendingFragment = 0;
  let cancelled = false;
  const inputs = ["wheel", "touchstart", "pointerdown", "keydown", "hashchange", "motionchange"];
  function cancelJump() {
    cancelled = true;
    cancelAnimationFrame(pendingFragment);
    for (const input of inputs) window.removeEventListener(input, cancelJump);
  }
  if (target) {
    for (const input of inputs) window.addEventListener(input, cancelJump, { passive: true });
    const fragment = location.hash;
    document.fonts.ready.then(() => {
      if (cancelled) return;
      const start = performance.now();
      let wasAligned = false;
      // History restoration can run after the first layout on mobile WebKit.
      // Keep the anchor aligned through hydration, but never fight a gesture.
      const align = () => {
        if (cancelled || !target.isConnected || location.hash !== fragment || target.querySelector(":focus"))
          return cancelJump();
        const offset = target.getBoundingClientRect().top;
        if (Math.abs(offset) > 1) {
          if (wasAligned && Math.abs(offset) > 96) return cancelJump();
          camera.reset();
          target.scrollIntoView({ block: "start", behavior: "instant" });
        }
        wasAligned = true;
        if (performance.now() - start < 400) pendingFragment = requestAnimationFrame(align);
        else cancelJump();
      };
      align();
    });
  }
  return {
    paint,
    release() {
      cancelJump();
      cancelWarmup?.();
      cancelAnimationFrame(focusFrame);
      query.removeEventListener("change", mode);
      window.removeEventListener("motionchange", mode);
      root.removeEventListener("focusin", reveal);
      root.removeAttribute("data-depth");
      window.removeEventListener("resize", measure);
      unlisten();
      passage.dispose();
      observer.disconnect();
    },
  };
}

type LinkIntent = { path: string; x: number; y: number; at: number };

// Let the router commit normally. If the visitor opened an internal page,
// carry the lens from the selected object onto the newly rendered page.
// Loading, Back/Forward, anchors and keyboard navigation stay immediate.
function enterPage(intent: LinkIntent | null, surface: HTMLElement) {
  if (!intent || wantsLessMotion() || location.pathname !== intent.path || location.hash ||
    performance.now() - intent.at > 2800 || matchMedia("(prefers-reduced-motion: reduce)").matches)
    return;
  const article = document.querySelector<HTMLElement>("main > .inner-page");
  if (!article) return;
  const width = document.documentElement.clientWidth;
  const height = innerHeight;
  const stage = createPassage(surface);
  const index = intent.path.endsWith("/contact") ? 3 :
    intent.path.endsWith("/about") ? 2 : intent.path.endsWith("/services") ? 1 : 0;
  const initial = [intent.x, intent.y];
  const events = ["keydown", "pointerdown", "wheel", "touchstart", "resize", "motionchange"];
  let frame = 0;
  let done = false;
  function finish() {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    for (const event of events) window.removeEventListener(event, finish);
    stage.dispose();
    article?.style.removeProperty("transform");
    article?.style.removeProperty("transform-origin");
  }
  for (const event of events) window.addEventListener(event, finish, { passive: true });
  const rect = article.getBoundingClientRect();
  article.style.transformOrigin = `${px(width / 2 - rect.left)} ${px(height / 2 - rect.top)}`;
  stage.prepare();
  const start = performance.now();
  const tick = (now: number) => {
    const u = clamp((now - start) / 765);
    if (u === 1) return finish();
    const t = .26 + .74 * (1 - (1-u) ** 1.42);
    const pose = flight(index, t, initial, width, height);
    pose.opacity = 1 - ease((t - 0.72) / 0.22);
    pose.edge = Math.hypot(width, height) * 1.18;
    stage.project(pose, width, height);
    article.style.transform = move(0, 0, .79 + .21 * ease(u / .81), (index % 2 ? 1 : -1) * (1-u)**3);
    frame = requestAnimationFrame(tick);
  };
  tick(start);
  return finish;
}

export default function StudioMotion() {
  const pathname = usePathname();
  const cursor = useRef<HTMLSpanElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const intent = useRef<LinkIntent | null>(null);

  useEffect(() => {
    const dot = cursor.current;
    if (!dot) return;
    const less = matchMedia("(prefers-reduced-motion: reduce)");
    const still = () => less.matches || wantsLessMotion();
    const fine = matchMedia("(hover: hover) and (pointer: fine)");
    const layers = Array.from(document.querySelectorAll<HTMLElement>("[data-float]")).filter(
      (layer) => !layer.closest(".story"),
    );
    const header = document.querySelector<HTMLElement>(".site-header");
    const prologue = document.querySelector<HTMLElement>(".prologue");
    let raf = 0;
    let last = window.scrollY;
    let x = -100,
      y = -100,
      targetX = -100,
      targetY = -100;
    let needLayout = true;
    let hovering = false;
    const root = document.querySelector<HTMLElement>(".story");
    const story = root && surface.current ? mountChapters(root, surface.current, layout) : null;
    const dismiss = !root && surface.current ? enterPage(intent.current, surface.current) : undefined;
    intent.current = null;
    function remember(event: MouseEvent) {
      intent.current = null;
      if (!event.detail || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey ||
        event.shiftKey || !(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.origin !== location.origin || link.hash || link.download ||
          link.target || link.pathname === pathname) return;
      intent.current = {
        path: link.pathname,
        x: event.clientX,
        y: event.clientY,
        at: performance.now(),
      };
    }
    document.addEventListener("click", remember, true);
    function paint(now: number) {
      raf = 0;
      if (needLayout) {
        needLayout = false;
        const h = innerHeight;
        const positions = layers.map((el) => el.getBoundingClientRect());
        const top = window.scrollY;
        const narrow = Math.min(200, innerWidth * .19);
        const boundary = story?.paint(top, now) ?? prologue?.nextElementSibling?.getBoundingClientRect().top ?? 0;
        layers.forEach((el, i) => {
          const pos = positions[i];
          const distance = Math.min(1, Math.max(-1, (pos.top + pos.height / 2 - h / 2) / h));
          const offset = still() ? 0 : distance * Number(el.dataset.float);
          el.style.setProperty("--float", offset.toFixed(2) + "px");
        });
        if (header) {
          header.classList.toggle(
            "light-header",
            !!prologue && boundary < narrow,
          );
          // A tiny bounce or a wheel notch must not flip the bar twice.
          if (Math.abs(top - last) > 13 || top < 48 || still()) {
            if (top < 48 || top < last || still()) header.classList.remove("tucked");
            else if (top > 120) header.classList.add("tucked");
            last = top;
          }
          header.classList.toggle("scrolled", top > 30);
        }
      }
      if (!dot || !hovering) return;
      x += (targetX - x) * 0.26;
      y += (targetY - y) * 0.26;
      dot.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
      if (hovering && Math.abs(x - targetX) + Math.abs(y - targetY) > 0.2) schedule();
    }
    function schedule() {
      if (!raf) raf = requestAnimationFrame(paint);
    }
    function layout() {
      needLayout = true;
      schedule();
    }
    function hide() {
      hovering = false;
      dot?.classList.remove("follow", "over");
    }
    function pointer(event: PointerEvent) {
      if (event.pointerType !== "mouse" || !fine.matches || still()) return hide();
      targetX = event.clientX + 15;
      targetY = event.clientY + 16;
      if (!hovering) {
        x = targetX;
        y = targetY;
      }
      hovering = true;
      dot?.classList.add("follow");
      dot?.classList.toggle(
        "over",
        event.target instanceof Element && !!event.target.closest("button, a, summary"),
      );
      schedule();
    }
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(document.body);
    window.addEventListener("scroll", layout, { passive: true });
    window.addEventListener("resize", layout);
    window.addEventListener("pointermove", pointer, { passive: true });
    document.addEventListener("pointerleave", hide);
    window.addEventListener("blur", hide);
    window.addEventListener("keydown", hide);
    const refresh = () => {
      if (still()) {
        hide();
        dismiss?.();
      }
      layout();
    };
    less.addEventListener("change", refresh);
    window.addEventListener("motionchange", refresh);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      dismiss?.();
      document.removeEventListener("click", remember, true);
      story?.release();
      window.removeEventListener("scroll", layout);
      window.removeEventListener("resize", layout);
      window.removeEventListener("pointermove", pointer);
      document.removeEventListener("pointerleave", hide);
      window.removeEventListener("blur", hide);
      window.removeEventListener("keydown", hide);
      less.removeEventListener("change", refresh);
      window.removeEventListener("motionchange", refresh);
      header?.classList.remove("light-header", "tucked", "scrolled");
      hide();
    };
  }, [pathname]);

  return (
    <>
      <div className="passage" ref={surface} aria-hidden="true" hidden>
        <canvas />
      </div>
      <span className="pointer" ref={cursor} aria-hidden="true" />
    </>
  );
}
