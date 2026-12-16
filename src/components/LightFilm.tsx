"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { MoveDown } from "lucide-react";
import type { Locale } from "@/i18n/routing";
import { cameraFor } from "./scrollCamera";
import { wantsLessMotion } from "./MotionSetting";
import { chapterLink } from "./chapterLink";
import orbit from "@/content/orbit.json";
import wideLens from "@/content/wide-lens.json";
import tallLens from "@/content/tall-lens.json";

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const ease = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n));
const tallQuery = "(max-width: 700px), (max-width: 960px) and (orientation: portrait)";

// The last key is a copy of the first. Match the renderer's periodic
// Catmull-Rom spline so a scroll can start at any point in the loop.
function sampleLens(path: number[][], t: number) {
  const count = path.length - 1;
  const position = t * count;
  const key = Math.floor(position) % count;
  const f = position - Math.floor(position);
  return path[key].map((b, axis) => {
    const a = path[(key + count - 1) % count][axis];
    const c = path[key + 1][axis];
    const d = path[(key + 2) % count][axis];
    const start = (c - a) / 2;
    const end = (d - b) / 2;
    return b + f * (start + f * (3 * (c - b) - 2 * start - end +
      f * (2 * (b - c) + start + end)));
  });
}

export default function LightFilm({ children, locale }: { children: ReactNode; locale: Locale }) {
  const stage = useRef<HTMLElement>(null);
  const film = useRef<HTMLVideoElement>(null);
  const sapphire = useRef<HTMLDivElement>(null);
  const [blocked, setBlocked] = useState(false);
  const [failed, setFailed] = useState(false);
  const ja = locale === "ja";

  useEffect(() => {
    const player = film.current;
    return () => {
      // Drop the decoder and any pending byte range when leaving the home page.
      if (!player?.getAttribute("src")) return;
      player.pause();
      player.removeAttribute("src");
      player.load();
    };
  }, []);

  useEffect(() => {
    const root = stage.current;
    const video = film.current;
    const ball = sapphire.current;
    const name = root?.querySelector<HTMLElement>(".studio-name");
    const headline = root?.querySelector<HTMLElement>("h1");
    const deck = root?.querySelector<HTMLElement>(".film-deck");
    if (!root || !video || !ball) return;
    const travelCamera = cameraFor(root);
    const portrait = matchMedia(tallQuery);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const still = () => reduced.matches || wantsLessMotion();
    let active = true;
    let visible = false;
    let covered = false;
    let playRequest = 0;
    let request = 0;
    let lastPreference = still();
    let lastTime = -1;
    let orbitWeight = 1;
    let depthTravel = 0;
    let depart = 0;
    let x = 0,
      y = 0,
      mouseX = 0,
      mouseY = 0;
    let dirty = true;
    let resized = true;
    let top = 0, runway = 0, landing = 0, overlap = 0, center = 0;
    let surge = 0;
    let lastIndex = -1;
    let prevScroll = -1;
    let frameTime = 0;
    const camera = ball.parentElement!;
    const glint = camera.querySelector<HTMLElement>(".aperture")!;
    const filmBox = root.firstElementChild as HTMLElement;
    const work = root.nextElementSibling?.querySelector<HTMLElement>(".chapter-work");

    // Measure the untransformed artwork once per layout update. A video
    // frame only needs the projection and the ball's translation.
    let aim = 0;
    let viewX = 0, viewY = 0, artWidth = 0, artHeight = 0;
    let ballX = 0, ballY = 0, diameter = 1;
    const draw = (now: number) => {
      request = 0;
      if (!active) return;
      if (lastPreference !== still()) loadSource();
      const quiet = still() || blocked;
      const nativeY = window.scrollY;
      const position = quiet ? nativeY : travelCamera.sample(nativeY, now);
      const layoutChanged = dirty || position !== prevScroll;
      prevScroll = position;
      const elapsed = Math.min(50, Math.max(1, now - frameTime));
      frameTime = now;
      if (layoutChanged) {
        dirty = false;
        if (resized) {
          resized = false;
          const bounds = root.getBoundingClientRect();
          const here = window.scrollY;
          top = bounds.top + here;
          overlap = Math.max(0, -parseFloat(getComputedStyle(root).marginBottom));
          runway = Math.max(1, bounds.height - overlap * 2);
          landing = (work?.getBoundingClientRect().top ?? bounds.bottom) + here;
          viewX = filmBox.offsetWidth * 0.5 - camera.offsetLeft;
          viewY = innerHeight * 0.5 - camera.offsetTop;
          artWidth = camera.offsetWidth;
          artHeight = camera.offsetHeight;
          diameter = Math.max(1, ball.offsetWidth);
          ballX = ball.offsetLeft + diameter / 2;
          ballY = ball.offsetTop + diameter / 2;
          center = Math.min(11, Math.max(5, filmBox.offsetWidth * .009));
        }
        const anchored = !quiet && overlap > 0;
        aim = anchored ? ease((position - top) / runway) : 0;
        const revealed = anchored ? clamp(1 - (landing - position) / overlap) : 0;
        const port = portrait.matches;
        // Once inside the throat the shader supplies the remaining depth.
        // Avoid magnifying a masked video into a several-screen texture.
        surge = 1.002 + (port ? .9 : .77) * aim + 1.1 * ease(revealed / .39);
        // Let the optical wall take over the roll. Keep the video aligned
        // until it is almost covered so that the compositor can scale it
        // without rotating an entire movie on every scroll frame.
        // Keep the movie axis-aligned during the crossfade. The incoming
        // optical wall already rolls around the same vanishing point.
        orbitWeight = 1 - ease((aim - 0.08) / 0.9);
        depthTravel = ease(aim);
        depart = ease((aim + revealed * 4 - 0.68) / 0.86);
        root.style.setProperty("--cover", ease((revealed - 0.16) / 0.23).toFixed(4));
        root.style.setProperty("--iris", ease((aim - 0.2) / 0.8).toFixed(4));
        root.style.setProperty("--depart", depart.toFixed(4));
        root.style.setProperty("--veil", ease((revealed - .28) / .12).toFixed(4));
        root.style.setProperty("--approach", aim.toFixed(4));
        root.style.setProperty("--peek", (ease((aim - 0.16) / 0.5) * (1-ease(revealed / 0.34))).toFixed(4));
        root.style.setProperty("--turn", ease((aim - 0.32) / 0.61).toFixed(4));
        root.style.setProperty("--dissolve", ease((aim - 0.11) / 0.4).toFixed(4));
        root.style.setProperty("--bend", (Math.sin(aim * Math.PI) * 0.94).toFixed(4));
        const entered = String(aim > .43);
        if (root.dataset.entered !== entered) root.dataset.entered = entered;
        root.toggleAttribute("data-inside", revealed > 0.24);
        // Stop video decoding under the opaque optical wall and resume
        // behind it on reversal. Keep the same time and camera pose.
        const occluded = covered ? revealed >= .40 : revealed >= .44;
        if (covered !== occluded) {
          covered = occluded;
          playback();
        }
      }
      const t = quiet ? 0 : (video.currentTime % 12) / 12;
      const index = Math.floor(t * 120) % 120;
      const delta = Math.abs(mouseX - x) + Math.abs(mouseY - y);
      if (
        layoutChanged ||
        delta > 0.001 ||
        lastTime !== t ||
        (!quiet && !video.paused)
      ) {
        const follow = 1 - Math.exp(-elapsed / 139);
        x = quiet ? 0 : x + (mouseX - x) * follow;
        y = quiet ? 0 : y + (mouseY - y) * follow;
        const sample = t * 60;
        const i = Math.floor(sample);
        const values = orbit[i].map((v, axis) => v + (orbit[i + 1][axis] - v) * (sample - i));
        const travel = depthTravel;
        const weight = orbitWeight;
        const phase = t * Math.PI * 2;
        const push = (1 - Math.cos(phase * 2)) * 0.5;
        const orbitDepth = values[2] / 720;
        // Only the near pass grows large. The first and last frames have the
        // same pose and velocity, even when the browser loops during a scroll.
        const focalScale = 1 / (1 - orbitDepth);
        const near = Math.max(0, orbitDepth);
        const pan = Math.sin(phase) * weight;
        const [u, v] = sampleLens(portrait.matches ? tallLens : wideLens, t);
        const eyeX = artWidth * u;
        const eyeY = artHeight * v;
        camera.style.setProperty("--eye-x", (u * 100).toFixed(4) + "%");
        camera.style.setProperty("--eye-y", (v * 100).toFixed(4) + "%");
        // Translate the highlight on its own layer. Animating left and top
        // here used to invalidate layout for every decoded video frame.
        glint.style.translate = `${eyeX.toFixed(3)}px ${eyeY.toFixed(3)}px`;
        const dolly = (push * .061 + near * .075) * weight;
        const dx = (viewX - eyeX) * aim - x * weight - .0054 * artWidth * pan;
        const dy = (viewY - eyeY) * aim - y * weight + .0055 * artHeight * pan;
        const zoom = surge * (1 + dolly);
        camera.style.transform = `translate3d(${dx.toFixed(3)}px,${dy.toFixed(3)}px,0) scale(${zoom.toFixed(6)})`;
        ball.style.setProperty("--spark", (near * weight).toFixed(4));
        // The typography rides the same periodic breath as the silk. Do not
        // move the CTA or reflow glyphs. All offsets are zero at the cut.
        const lift = (node: HTMLElement | null | undefined, amount: number) => {
          if (node) node.style.transform = amount === 0 ? "" : `translate3d(0,${amount.toFixed(3)}px,0)`;
        };
        if (layoutChanged || aim < .92) {
          const breath = (delay: number) => .78 * Math.sin(phase * 2 - delay) +
            .22 * Math.sin(phase - delay) + Math.sin(delay) * Math.cos(phase);
          const amplitude = quiet ? 0 : center * (1 - ease(aim / .76));
          lift(name, -amplitude * .37 * breath(-.23));
          lift(headline, -amplitude * .88 * breath(0));
          lift(deck, -amplitude * .57 * breath(.46));
          headline?.style.setProperty("--echo", `${(amplitude * .18 * Math.sin(phase * 3)).toFixed(3)}px`);
        }
        const shiftX =
          values[0] * 48 * weight + x * 19 * weight + travel * 100 * (eyeX - ballX) / diameter -
          Math.sin(travel * Math.PI) * 36;
        const shiftY =
          values[1] * 48 * weight + y * 17 * weight + travel * 100 * (eyeY - ballY) / diameter +
          Math.sin(travel * Math.PI) * 68;
        const z = (1 + (focalScale - 1) * weight + Math.sin(travel * Math.PI) * 0.48) *
          (1 - 0.55 * travel) * (1 - 0.99 * depart);
        ball.style.transform = `translate3d(${shiftX.toFixed(2)}%,${shiftY.toFixed(2)}%,0) scale(${z.toFixed(4)})`;
        if (depart < 1 && lastIndex !== index) {
          ball.style.backgroundPosition = `${((index % 10) / 9) * 100}% ${(Math.floor(index / 10) / 11) * 100}%`;
          lastIndex = index;
        }
        lastTime = t;
      }
      if ((!video.paused && visible && !document.hidden) || (!quiet && delta > 0.001) ||
        (position !== nativeY && position < landing)) queue();
    };
    const queue = () => {
      if (!request && active) request = requestAnimationFrame(draw);
    };
    const onScroll = () => {
      if (!resized && (!visible || covered) && window.scrollY > landing + 80) return;
      dirty = true;
      queue();
    };
    const measure = () => {
      resized = true;
      onScroll();
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || still() || blocked) return;
      mouseX = (event.clientX / innerWidth) * 2 - 1;
      mouseY = (event.clientY / innerHeight) * 2 - 1;
      queue();
    };
    const leave = () => {
      mouseX = mouseY = 0;
      queue();
    };
    const playback = () => {
      if (!active) return;
      if (!visible || covered || document.hidden || still() || blocked) {
        playRequest++;
        video.pause();
      } else if (video.paused && video.getAttribute("src")) {
        // play() marks the element playing before its promise resolves. A fast
        // scroll out and back can abort the old request after the next starts.
        const requestId = ++playRequest;
        video.play().catch((error) => {
          if (!active || requestId !== playRequest || error.name === "AbortError") return;
          setBlocked(true);
        });
      }
      onScroll();
    };
    const loadSource = () => {
      if (!active) return;
      resized = true;
      lastPreference = still();
      if (lastPreference) mouseX = mouseY = x = y = 0;
      if (!lastPreference) {
        const src = "/optics/" + (portrait.matches ? "tall" : "wide") + ".mp4";
        if (video.getAttribute("src") !== src) {
          root.removeAttribute("data-playing");
          video.src = src;
          video.muted = true;
          video.load();
          setFailed(false);
        }
      } else if (video.getAttribute("src")) {
        root.removeAttribute("data-playing");
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
      playback();
    };
    const observe = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      playback();
    });
    const playing = () => {
      if (!active) return;
      root.setAttribute("data-playing", "");
      queue();
    };
    const fail = () => {
      if (!active || !video.error) return;
      root.removeAttribute("data-playing");
      setFailed(true);
      setBlocked(true);
    };
    const resize = new ResizeObserver(() => {
      if (lastPreference !== still()) loadSource();
      else measure();
    });
    observe.observe(filmBox);
    resize.observe(root);
    if (work) resize.observe(work);
    window.addEventListener("resize", measure);
    window.addEventListener("storylayout", measure);
    root.addEventListener("pointermove", move, { passive: true });
    root.addEventListener("pointerleave", leave);
    video.addEventListener("playing", playing);
    video.addEventListener("pause", queue);
    video.addEventListener("seeked", queue);
    video.addEventListener("error", fail);
    reduced.addEventListener("change", loadSource);
    window.addEventListener("motionchange", loadSource);
    portrait.addEventListener("change", loadSource);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", playback);
    const bounds = root.getBoundingClientRect();
    visible = bounds.top < innerHeight && bounds.bottom > 0;
    loadSource();
    return () => {
      active = false;
      cancelAnimationFrame(request);
      observe.disconnect();
      resize.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("storylayout", measure);
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerleave", leave);
      video.removeEventListener("playing", playing);
      root.removeAttribute("data-playing");
      video.removeEventListener("pause", queue);
      video.removeEventListener("seeked", queue);
      video.removeEventListener("error", fail);
      reduced.removeEventListener("change", loadSource);
      window.removeEventListener("motionchange", loadSource);
      portrait.removeEventListener("change", loadSource);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", playback);
      video.pause();
    };
  }, [blocked]);

  return (
    <section className="prologue" ref={stage} data-fallback={blocked}>
      <div className="film">
        <div className="cinema" aria-hidden="true">
          <video
            ref={film}
            playsInline
            muted
            loop
            preload="none"
            disablePictureInPicture
            hidden={failed}
            aria-hidden="true"
          />
          <div className="aperture" />
          <div className="sapphire" ref={sapphire} />
        </div>
        <div className="page-width film-content">{children}</div>
        <div className="film-tools">
          <a
            href="#selected"
            onClick={chapterLink}
            className="down"
            aria-label={ja ? "次のセクションへ" : "Next section"}
          >
            <MoveDown aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
