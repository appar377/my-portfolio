"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import type { Locale } from "@/i18n/routing";

export default function StudioMotion({ locale }: { locale: Locale }) {
  const path = usePathname();
  const cursor = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const marker = cursor.current;
    const progress = bar.current;
    if (!marker || !progress) return;
    const root = document.documentElement;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    let frame = 0;
    let active: Element | null = null;
    let images: HTMLElement[] = [];
    let enabled = false;

    const hideCursor = () => {
      active?.removeAttribute("data-tracking");
      active = null;
      marker.hidden = true;
    };

    const track = (event: PointerEvent) => {
      if (!enabled || !fine.matches || event.pointerType !== "mouse") return;
      const card = event.target instanceof Element ? event.target.closest("[data-preview]") : null;
      if (card !== active) hideCursor();
      if (!card) return;
      active = card;
      card.setAttribute("data-tracking", "");
      marker.hidden = false;
      marker.style.transform = `translate3d(${event.clientX}px,${event.clientY}px,0) translate(-50%,-50%)`;
    };

    const render = () => {
      frame = 0;
      const viewport = window.innerHeight;
      const range = root.scrollHeight - viewport;
      const ratio = range > 0 ? Math.max(0, Math.min(1, window.scrollY / range)) : 0;
      progress.style.transform = "scaleX(" + ratio + ")";
      if (!enabled) return;
      const offsets = images.map((image) => {
        const rect = image.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > viewport) return null;
        return ((viewport / 2 - rect.top - rect.height / 2) / (viewport + rect.height)) * 0.14;
      });
      images.forEach((image, i) => {
        const offset = offsets[i];
        if (offset !== null) image.style.setProperty("--shift", (offset * 100).toFixed(2) + "%");
      });
    };

    const schedule = () => {
      hideCursor();
      if (!frame) frame = requestAnimationFrame(render);
    };

    const refresh = () => {
      hideCursor();
      enabled = !reduced.matches && !root.hasAttribute("data-motion-paused");
      images = Array.from(document.querySelectorAll<HTMLElement>("[data-parallax]"));
      if (!enabled) images.forEach((image) => image.style.removeProperty("--shift"));
      schedule();
    };

    const changes = new MutationObserver(refresh);
    changes.observe(root, { attributes: true, attributeFilter: ["data-motion-paused"] });
    const main = document.querySelector("main");
    if (main) changes.observe(main, { childList: true, subtree: true });
    refresh();
    reduced.addEventListener("change", refresh);
    fine.addEventListener("change", refresh);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("blur", hideCursor);
    window.addEventListener("keydown", hideCursor);
    document.addEventListener("pointermove", track, { passive: true });
    document.documentElement.addEventListener("pointerleave", hideCursor);
    return () => {
      cancelAnimationFrame(frame);
      hideCursor();
      changes.disconnect();
      reduced.removeEventListener("change", refresh);
      fine.removeEventListener("change", refresh);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("blur", hideCursor);
      window.removeEventListener("keydown", hideCursor);
      document.removeEventListener("pointermove", track);
      document.documentElement.removeEventListener("pointerleave", hideCursor);
    };
  }, [path]);

  return (
    <>
      <div ref={bar} className="read-progress" aria-hidden="true" />
      <span ref={cursor} hidden className="case-cursor" aria-hidden="true">
        {locale === "ja" ? "見る" : "View"}
      </span>
    </>
  );
}
