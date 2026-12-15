"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { MoveDown, Pause, Play } from "lucide-react";
import type { Locale } from "@/i18n/routing";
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
  const progress = useRef<HTMLSpanElement>(null);
  const [paused, setPaused] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [failed, setFailed] = useState(false);
  const ja = locale === "ja";
  const stopped = paused || blocked;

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
    const meter = progress.current;
    if (!root || !video || !ball) return;
    const portrait = matchMedia(tallQuery);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let active = true;
    let visible = false;
    let playRequest = 0;
    let request = 0;
    let lastPreference = reduced.matches;
    let lastTime = -1;
    let orbitWeight = 1;
    let depthTravel = 0;
    let depart = 0;
    let x = 0,
      y = 0,
      mouseX = 0,
      mouseY = 0;
    let dirty = true;
    const camera = ball.parentElement!;
    const filmBox = root.firstElementChild as HTMLElement;
    const work = root.nextElementSibling?.querySelector<HTMLElement>(".chapter-work");

    // Measure the untransformed artwork once per layout update. A video
    // frame only needs the projection and the ball's translation.
    let aim = 0;
    let viewX = 0, viewY = 0, artWidth = 0, artHeight = 0;
    let ballX = 0, ballY = 0, diameter = 1;
    const draw = () => {
      request = 0;
      if (!active) return;
      if (lastPreference !== reduced.matches) loadSource();
      const quiet = reduced.matches || blocked;
      const layoutChanged = dirty;
      if (dirty) {
        dirty = false;
        const bounds = root.getBoundingClientRect();
        const height = filmBox.offsetHeight;
        const overlap = Math.max(0, -parseFloat(getComputedStyle(root).marginBottom));
        const extra = bounds.height - height;
        const anchored = !quiet && extra > 1 && overlap > 0;
        // First aim through the hole in the fluttering ring. The work section
        // then comes into view on the far side, through the same point.
        aim = anchored ? ease(-bounds.top / Math.max(1, bounds.height - overlap * 2)) : 0;
        const face = work?.getBoundingClientRect();
        const revealed = anchored && face ? clamp(1 - face.top / overlap) : 0;
        const port = portrait.matches;
        viewX = filmBox.offsetWidth * 0.5 - camera.offsetLeft;
        viewY = innerHeight * 0.5 - camera.offsetTop;
        artWidth = camera.offsetWidth;
        artHeight = camera.offsetHeight;
        diameter = Math.max(1, ball.offsetWidth);
        ballX = ball.offsetLeft + diameter / 2;
        ballY = ball.offsetTop + diameter / 2;
        const zoom = 1.002 + (port ? 0.90 : 0.77) * aim + 3.85 * ease(revealed / 0.53) ** 1.8;
        camera.style.setProperty("--scale", zoom.toFixed(5));
        camera.style.setProperty("--roll", ((port ? 1.7 : 3.5) * aim - 18 * ease(revealed / 0.57)).toFixed(3) + "deg");
        orbitWeight = 1 - ease((aim - 0.08) / 0.9);
        depthTravel = ease(aim);
        depart = ease((aim + revealed * 4 - 0.68) / 0.86);
        root.style.setProperty("--cover", ease((revealed - 0.16) / 0.23).toFixed(4));
        root.style.setProperty("--iris", ease((aim - 0.2) / 0.8).toFixed(4));
        root.style.setProperty("--depart", depart.toFixed(4));
        root.style.setProperty("--veil", ease((revealed - 0.36) / 0.13).toFixed(4));
        root.style.setProperty("--approach", aim.toFixed(4));
        root.style.setProperty("--peek", (ease((aim - 0.16) / 0.5) * (1-ease(revealed / 0.34))).toFixed(4));
        root.style.setProperty("--turn", ease((aim - 0.32) / 0.61).toFixed(4));
        root.style.setProperty("--dissolve", ease((aim - 0.11) / 0.4).toFixed(4));
        root.style.setProperty("--bend", (Math.sin(aim * Math.PI) * 0.94).toFixed(4));
        root.dataset.entered = String(aim > 0.43);
        root.toggleAttribute("data-inside", revealed > 0.24);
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
        x = quiet ? 0 : x + (mouseX - x) * 0.1;
        y = quiet ? 0 : y + (mouseY - y) * 0.1;
        root.style.setProperty("--look-x", x.toFixed(3));
        root.style.setProperty("--look-y", y.toFixed(3));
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
        camera.style.setProperty("--target-x", ((viewX - eyeX) * aim).toFixed(2) + "px");
        camera.style.setProperty("--target-y", ((viewY - eyeY) * aim).toFixed(2) + "px");
        camera.style.setProperty("--dolly", ((push * 0.061 + near * 0.075) * weight).toFixed(5));
        camera.style.setProperty("--pan", pan.toFixed(4));
        camera.style.setProperty("--spark", (near * weight).toFixed(4));
        const shiftX =
          values[0] * 48 * weight + x * 19 * weight + travel * 100 * (eyeX - ballX) / diameter -
          Math.sin(travel * Math.PI) * 36;
        const shiftY =
          values[1] * 48 * weight + y * 17 * weight + travel * 100 * (eyeY - ballY) / diameter +
          Math.sin(travel * Math.PI) * 68;
        const z = (1 + (focalScale - 1) * weight + Math.sin(travel * Math.PI) * 0.48) *
          (1 - 0.55 * travel) * (1 - 0.99 * depart);
        ball.style.transform = `translate3d(${shiftX.toFixed(2)}%,${shiftY.toFixed(2)}%,0) scale(${z.toFixed(4)})`;
        ball.style.backgroundPosition = `${((index % 10) / 9) * 100}% ${(Math.floor(index / 10) / 11) * 100}%`;
        lastTime = t;
      }
      if (meter) meter.style.transform = `scaleX(${t})`;
      if ((!video.paused && visible && !document.hidden) || (!quiet && delta > 0.001)) queue();
    };
    const queue = () => {
      if (!request && active) request = requestAnimationFrame(draw);
    };
    const onScroll = () => {
      dirty = true;
      queue();
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || reduced.matches || paused || blocked) return;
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
      if (!visible || document.hidden || reduced.matches || paused || blocked) {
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
      lastPreference = reduced.matches;
      if (!reduced.matches) {
        const src = "/optics/" + (portrait.matches ? "tall" : "wide") + ".mp4";
        if (video.getAttribute("src") !== src) {
          video.src = src;
          video.muted = true;
          video.load();
          setFailed(false);
        }
      } else if (video.getAttribute("src")) {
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
    const fail = () => {
      if (!active || !video.error) return;
      setFailed(true);
      setBlocked(true);
    };
    const resize = new ResizeObserver(() => {
      if (lastPreference !== reduced.matches) loadSource();
      else onScroll();
    });
    observe.observe(filmBox);
    resize.observe(root);
    if (work) resize.observe(work);
    window.addEventListener("resize", onScroll);
    window.addEventListener("storylayout", onScroll);
    root.addEventListener("pointermove", move, { passive: true });
    root.addEventListener("pointerleave", leave);
    video.addEventListener("playing", queue);
    video.addEventListener("pause", queue);
    video.addEventListener("seeked", queue);
    video.addEventListener("error", fail);
    reduced.addEventListener("change", loadSource);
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
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("storylayout", onScroll);
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerleave", leave);
      video.removeEventListener("playing", queue);
      video.removeEventListener("pause", queue);
      video.removeEventListener("seeked", queue);
      video.removeEventListener("error", fail);
      reduced.removeEventListener("change", loadSource);
      portrait.removeEventListener("change", loadSource);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", playback);
      video.pause();
    };
  }, [paused, blocked]);

  function toggle() {
    if (stopped) {
      setBlocked(false);
      setPaused(false);
    } else setPaused(true);
  }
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
          {!failed && (
            <div className="film-control">
              <span className="timeline" aria-hidden="true">
                <span ref={progress} />
              </span>
              <button
                type="button"
                onClick={toggle}
                className="toggle-film"
                aria-label={
                  stopped ? (ja ? "映像を再生" : "Play film") : ja ? "映像を一時停止" : "Pause film"
                }
              >
                {stopped ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
