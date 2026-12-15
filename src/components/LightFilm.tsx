"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { MoveDown, Pause, Play } from "lucide-react";
import type { Locale } from "@/i18n/routing";
import orbit from "@/content/orbit.json";

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const ease = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n));
const tallQuery = "(max-width: 700px), (max-width: 960px) and (orientation: portrait)";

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
    let previous = -1;
    let lastPreference = reduced.matches;
    let lastFrame = -1;
    let scroll = 0;
    let depart = 0;
    let landingX = 0,
      landingY = 0,
      landingSize = 1;
    let x = 0,
      y = 0,
      mouseX = 0,
      mouseY = 0;
    let dirty = true;

    const draw = () => {
      request = 0;
      if (!active) return;
      if (lastPreference !== reduced.matches) loadSource();
      const quiet = reduced.matches || blocked;
      if (dirty) {
        dirty = false;
        const bounds = root.getBoundingClientRect();
        const extra = bounds.height - (root.firstElementChild as HTMLElement).offsetHeight;
        const anchored = !quiet && extra > 1;
        scroll = anchored ? clamp(-bounds.top / extra) : 0;
        // The camera is stationary at the end of the zoom. Fly the sphere
        // towards the exact start of the glass rail on the following spread.
        depart = anchored ? ease((scroll - 0.79) / 0.21) : 0;
        if (depart > 0) {
          const camera = ball.parentElement!;
          const portraitFilm = portrait.matches;
          const scale = portraitFilm ? 1.361 : 1.477;
          const box = camera.offsetWidth * scale;
          const height = camera.offsetHeight * scale;
          const edge = portraitFilm && innerWidth <= 960 ? 1.35 : 1;
          const railX = (edge === 1 ? 0.532 : 0.5682) * bounds.width;
          const railY =
            (root.firstElementChild as HTMLElement).offsetHeight + bounds.width * edge * 0.074;
          const originX = portraitFilm ? 0.63 : 0.695;
          const originY = portraitFilm ? 0.68 : 0.45;
          const left =
            camera.offsetLeft +
            camera.offsetWidth * originX -
            box * originX -
            camera.offsetWidth * (portraitFilm ? 0.05 : 0.06);
          const top =
            camera.offsetTop +
            camera.offsetHeight * originY -
            height * originY -
            camera.offsetHeight * (portraitFilm ? 0.09 : 0.02);
          const diameter = box * (portraitFilm ? 0.1644 : 0.0732);
          landingX =
            ((railX - left - box * (portraitFilm ? 0.6195 : 0.6948)) / diameter) * 100 - 50;
          landingY =
            ((railY - top - height * (portraitFilm ? 0.6391 : 0.3739)) / diameter) * 100 - 50;
          landingSize = (bounds.width * edge * 0.069) / diameter;
        }
        root.style.setProperty("--depart", depart.toFixed(4));
        const near = ease(scroll / 0.93);
        const peek = ease((scroll - 0.1) / 0.56);
        root.style.setProperty("--approach", near.toFixed(4));
        root.style.setProperty("--peek", peek.toFixed(4));
        root.style.setProperty("--turn", ease((scroll - 0.47) / 0.35).toFixed(4));
        root.style.setProperty("--dissolve", ease((scroll - 0.34) / 0.18).toFixed(4));
        root.style.setProperty("--bend", (Math.sin(scroll * Math.PI) * 0.94).toFixed(4));
        root.style.setProperty("--wash", ease((scroll - 0.62) / 0.38).toFixed(4));
        root.dataset.entered = String(scroll > 0.5);
      }
      const t = quiet ? 0 : (video.currentTime % 12) / 12;
      const index = Math.floor(t * 120) % 120;
      const delta = Math.abs(mouseX - x) + Math.abs(mouseY - y);
      if (
        delta > 0.001 ||
        previous !== scroll + depart ||
        lastFrame !== index ||
        (!quiet && !video.paused)
      ) {
        x = quiet ? 0 : x + (mouseX - x) * 0.1;
        y = quiet ? 0 : y + (mouseY - y) * 0.1;
        root.style.setProperty("--look-x", x.toFixed(3));
        root.style.setProperty("--look-y", y.toFixed(3));
        const sample = t * 60;
        const i = Math.floor(sample);
        const values = orbit[i].map((v, axis) => v + (orbit[i + 1][axis] - v) * (sample - i));
        const travel = ease((scroll - 0.08) / 0.76);
        const drift = 1 - depart;
        const shiftX =
          (values[0] * 50 - travel * 125 + x * 13) * drift +
          landingX * depart -
          Math.sin(depart * Math.PI) * 12;
        const shiftY = (values[1] * 50 + travel * 90 + y * 11) * drift + landingY * depart;
        const z = (1 + values[2] / 740 + travel * 0.1) * drift + landingSize * depart;
        ball.style.transform = `translate3d(${shiftX.toFixed(2)}%,${shiftY.toFixed(2)}%,0) scale(${z.toFixed(4)})`;
        ball.style.backgroundPosition = `${((index % 10) / 9) * 100}% ${(Math.floor(index / 10) / 11) * 100}%`;
        previous = scroll + depart;
        lastFrame = index;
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
    observe.observe(root);
    resize.observe(root);
    root.addEventListener("pointermove", move, { passive: true });
    root.addEventListener("pointerleave", leave);
    video.addEventListener("playing", queue);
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
      root.removeEventListener("pointermove", move);
      root.removeEventListener("pointerleave", leave);
      video.removeEventListener("playing", queue);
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
