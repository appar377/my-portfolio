"use client";

import { Layers, Pause, Play } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Locale } from "@/i18n/routing";

const strandCount = 16;
const slabCount = 19;
const slabs = Array.from({ length: slabCount }, (_, i) => i);
const initialYaw = -0.62;
const initialPitch = -0.28;

function strandPath(index: number, time: number) {
  const y = index * 5.6;
  const wave = Math.sin(time * 0.57 + index * 0.075);
  const lift = 54 * wave;
  const far = Math.sin(time * 0.38 - index * 0.11) * 48;
  return `M-100 ${465 + y + far} C165 ${475 + y + far} 365 ${605 - y + lift} 615 ${437 + y * 0.35}
    S895 ${162 + y * 2.1 + lift} 1080 ${276 + y + far}
    S1390 ${435 - y * 2 + lift} 1610 ${68 + y * 2.5 + far}`;
}

const strands = Array.from({ length: strandCount }, (_, i) => i);

// Orthographic projection of parallel cross-sections through the studio mark.
// Each slice is rotated about the same axis, so the edges line up as the view changes.
function project(depth: number, yaw: number, pitch: number, roll: number) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cx = Math.cos(pitch), sx = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const a = cr * cy - sr * sy * sx;
  const b = sr * cy + cr * sy * sx;
  const c = -sr * cx;
  const d = cr * cx;
  const x = (cr * sy + sr * cy * sx) * depth;
  const y = (sr * sy - cr * cy * sx) * depth;
  return `matrix(${a} ${b} ${c} ${d} ${x} ${y})`;
}

function depthOf(index: number, separation: number) {
  return (index - (slabCount - 1) / 2) * separation;
}

export default function StudioSculpture({ locale }: { locale: Locale }) {
  const scene = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [spread, setSpread] = useState(false);
  const targetGap = useRef(0);
  const currentGap = useRef(0);
  const [reduced, setReduced] = useState(false);
  const ja = locale === "ja";

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const root = scene.current;
    if (!root) return;
    document.documentElement.toggleAttribute("data-motion-paused", paused);
    return () => document.documentElement.removeAttribute("data-motion-paused");
  }, [paused]);

  useEffect(() => {
    targetGap.current = spread ? 1 : 0;
  }, [spread]);

  const clock = useRef(0);
  useEffect(() => {
    const root = scene.current;
    if (!root || paused || reduced || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const layers = root.querySelectorAll<SVGGElement>("[data-slab]");
    const seed = root.querySelector<SVGGElement>("[data-seed]");
    const light = root.querySelector<SVGLinearGradientElement>("#glass-glint");
    const hero: HTMLElement = root.closest<HTMLElement>("section") ?? root;
    const lines = root.querySelectorAll<SVGPathElement>("[data-strand]");
    let frame = 0, previous = 0, targetX = 0, targetY = 0, x = 0, y = 0;
    let inView = false;
    const pointer = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const box = hero.getBoundingClientRect();
      targetX = (event.clientX - box.left) / box.width - 0.5;
      targetY = (event.clientY - box.top) / box.height - 0.5;
    };
    const reset = () => { targetX = 0; targetY = 0; };

    function draw(now: number) {
      frame = requestAnimationFrame(draw);
      if (now - previous < 1000 / 40) return;
      const seconds = previous ? Math.min((now - previous) / 1000, 0.065) : 0;
      previous = now;
      clock.current += seconds;
      const t = clock.current;
      const follow = 1 - Math.exp(-seconds * 5.5);
      x += (targetX - x) * follow;
      y += (targetY - y) * follow;
      const scroll = Math.min(1, window.scrollY / Math.max(window.innerHeight, 1));
      currentGap.current += (targetGap.current - currentGap.current) * follow;
      const expand = currentGap.current;
      const yaw = Math.min(-0.12, initialYaw + 0.29 * Math.sin(t * 0.53) + x * 0.42 + scroll * 0.32 - expand * 0.26);
      const pitch = initialPitch + 0.12 * Math.sin(t * 0.82) - y * 0.36;
      const roll = -0.08 + Math.sin(t * 0.45) * 0.08 + scroll * 0.16;
      const gap = 9 + 2.1 * Math.sin(t * 0.72) + scroll * 4 + expand * 12;
      layers.forEach((layer, i) => {
        layer.setAttribute("transform", project(depthOf(i, gap), yaw, pitch, roll));
      });
      lines.forEach((line, i) => line.setAttribute("d", strandPath(i, t + scroll * 1.3)));
      seed?.setAttribute("transform", `translate(${-25 + x * 52 + Math.sin(t * 0.7) * 15} ${108 + Math.sin(t * 1.07) * 13 - y * 22 + expand * 32})`);
      light?.setAttribute("gradientTransform", `translate(${0.36 * Math.sin(t * 0.71)} 0)`);
      root?.style.setProperty("--drift", (Math.sin(t * 0.83) * 7 + scroll * 36) + "px");
    }

    function sync() {
      cancelAnimationFrame(frame);
      previous = 0;
      if (inView && !document.hidden) frame = requestAnimationFrame(draw);
    }

    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    });
    observer.observe(root);
    document.addEventListener("visibilitychange", sync);
    hero.addEventListener("pointermove", pointer, { passive: true });
    hero.addEventListener("pointerleave", reset);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
      hero.removeEventListener("pointermove", pointer);
      hero.removeEventListener("pointerleave", reset);
    };
  }, [paused, reduced]);

  const pauseLabel = ja ? "動きを止める" : "Pause motion";
  const playLabel = ja ? "動きを再開する" : "Resume motion";
  return (
    <div className="sculpture" ref={scene}>
      <svg className="wave-field" viewBox="0 0 1500 600" preserveAspectRatio="none" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="current" x1="0" x2="1" y1="0" y2="0">
            <stop stopColor="#61bfab" stopOpacity=".38" />
            <stop offset=".22" stopColor="#61bfab" stopOpacity=".03" />
            <stop offset=".42" stopColor="#61bfab" stopOpacity=".12" />
            <stop offset=".57" stopColor="#91edd1" stopOpacity=".72" />
            <stop offset=".73" stopColor="#71c2ae" stopOpacity=".16" />
            <stop offset=".94" stopColor="#efc38c" stopOpacity=".68" />
          </linearGradient>
        </defs>
        {strands.map((i) => (
          <path data-strand="" key={i} d={strandPath(i, 0)} stroke="url(#current)" strokeWidth=".75"
            vectorEffect="non-scaling-stroke" opacity={0.3 + Math.sin(i / strandCount * Math.PI) * 0.44} />
        ))}
      </svg>
      <svg className="sculpture-art" viewBox="0 0 650 550" aria-hidden="true" fill="none">
        <defs>
          <linearGradient id="glass-edge" x1=".1" y1="0" x2=".86" y2="1">
            <stop stopColor="#fcffdb" />
            <stop offset=".26" stopColor="#c5ffeb" />
            <stop offset=".48" stopColor="#438d83" />
            <stop offset=".74" stopColor="#96d6bd" />
            <stop offset="1" stopColor="#f8db9c" />
          </linearGradient>
          <linearGradient id="glass-glint" x1=".05" y1=".12" x2=".93" y2=".86" spreadMethod="reflect">
            <stop stopColor="#174947" />
            <stop offset=".18" stopColor="#7fceb6" />
            <stop offset=".32" stopColor="#dcffed" />
            <stop offset=".4" stopColor="#8ccdb8" />
            <stop offset=".62" stopColor="#287066" />
            <stop offset=".9" stopColor="#19494b" />
            <stop offset="1" stopColor="#f8dfb2" />
          </linearGradient>
          <radialGradient id="amber" cx=".3" cy=".21" r=".82">
            <stop stopColor="#fff6ce" />
            <stop offset=".19" stopColor="#ffdf9d" />
            <stop offset=".54" stopColor="#ef973f" />
            <stop offset=".82" stopColor="#a5491f" />
            <stop offset=".92" stopColor="#88391e" />
            <stop offset="1" stopColor="#e6a362" />
          </radialGradient>
          <radialGradient id="reflection">
            <stop stopColor="#000c0b" stopOpacity=".72" />
            <stop offset="1" stopColor="#000c0b" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="halo">
            <stop stopColor="#ffa457" stopOpacity=".26" />
            <stop offset="1" stopColor="#f6904b" stopOpacity="0" />
          </radialGradient>
          <path id="glass-arch" d="M2 42 17.5 6.8Q19.5 2 24 2Q28.5 2 30.5 6.8L46 42H35L24 15.7 13 42Z" strokeLinejoin="round" />
        </defs>
        <ellipse cx="332" cy="486" rx="266" ry="39" fill="url(#reflection)" />
        <g className="float">
          <g transform="translate(335 248)">
            {slabs.map((i) => (
              <g key={i} data-slab="" transform={project(depthOf(i, 9), initialYaw, initialPitch, -0.08)}>
                <use href="#glass-arch" transform="scale(9.65) translate(-24 -22)"
                  fill="url(#glass-glint)" fillOpacity={i === slabCount - 1 ? 0.9 : 0.14}
                  stroke="url(#glass-edge)" strokeOpacity={0.32 + 0.65 * i / slabCount}
                  strokeWidth={i === slabCount - 1 ? 0.25 : 0.125} />
              </g>
            ))}
            <g data-seed="" transform="translate(-25 108)">
              <circle r="100" fill="url(#halo)" />
              <circle r="42" fill="url(#amber)" />
              <ellipse cx="-13" cy="-22" rx="11" ry="4" transform="rotate(-24)" fill="#fff4ce" opacity=".6" />
            </g>
          </g>
        </g>
      </svg>
      {!reduced && (
        <div className="motion-controls">
          <button className="layers-toggle" type="button" onClick={() => setSpread(!spread)}
            disabled={paused} aria-pressed={spread}
            title={ja ? "層を広げる" : "Expand layers"}
            aria-label={ja ? "層を広げる" : "Expand layers"}>
            <Layers aria-hidden="true" />
          </button>
          <button className="motion-toggle" type="button" onClick={() => setPaused((value) => !value)}
          aria-label={paused ? playLabel : pauseLabel} title={paused ? playLabel : pauseLabel}>
          {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          </button>
        </div>
      )}
    </div>
  );
}
