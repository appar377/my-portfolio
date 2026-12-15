"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

// Native scroll remains the timeline. The measured chapter height includes
// wrapped text, so small screens and zoom keep all the lower controls in reach.
function mountChapters(element: HTMLElement | null, layout: () => void) {
  if (!element) return null;
  const root = element;
  const query = matchMedia(
    "(prefers-reduced-motion: no-preference) and (min-height: 601px) and (min-width: 701px), " +
      "(prefers-reduced-motion: no-preference) and (min-height: 601px) and (orientation: portrait)",
  );
  const chapters = Array.from(root.querySelectorAll<HTMLElement>(".chapter")).map((page) => ({
    page,
    lock: page.querySelector<HTMLElement>(".chapter-lock")!,
    face: page.querySelector<HTMLElement>(".chapter-face")!,
  }));
  const prologue = root.querySelector<HTMLElement>(".prologue");
  if (!prologue || !chapters.length) return null;
  const film = prologue;
  let update = true;
  let active = false;
  let focusFrame = 0;
  const curve = (n: number) => {
    const t = Math.max(0, Math.min(1, n));
    return t * t * (3 - 2 * t);
  };
  function measure() {
    update = true;
    layout();
  }
  function mode() {
    active = query.matches;
    root.toggleAttribute("data-depth", active);
    for (const { lock, face } of chapters) {
      lock.style.removeProperty("--pin");
      face.style.removeProperty("--lift");
      face.style.removeProperty("--fold");
    }
    window.dispatchEvent(new Event("storylayout"));
    measure();
  }
  function paint() {
    if (!active) return;
    // Read only untransformed page positions, then commit all visual changes.
    const positions = chapters.map(({ page }) => page.getBoundingClientRect().top);
    const sizes = update ? chapters.map(({ lock }) => lock.offsetHeight) : null;
    const distance = Math.max(1, chapters[0].page.offsetHeight - chapters[0].lock.offsetHeight);
    chapters.forEach(({ face, lock }, i) => {
      if (sizes) lock.style.setProperty("--pin", `min(0px, 100svh - ${sizes[i]}px)`);
      const lift = curve(positions[i] / distance);
      const fold = curve(1 - (positions[i + 1] ?? distance) / distance);
      const a = lift.toFixed(4);
      const b = fold.toFixed(4);
      if (a !== face.style.getPropertyValue("--lift")) face.style.setProperty("--lift", a);
      if (b !== face.style.getPropertyValue("--fold")) face.style.setProperty("--fold", b);
    });
    update = false;
  }
  // A sticky card may be physically inside the viewport but covered by its
  // successor. A backward tab must reveal the actual focused control.
  function reveal(event: FocusEvent) {
    const link = event.target;
    if (!active || !(link instanceof HTMLElement) || !link.matches(":focus-visible")) return;
    if (!link.matches("a, button, pre")) return;
    const idx = chapters.findIndex(({ face }) => face.contains(link));
    if (idx < 0 && !film.contains(link)) return;
    cancelAnimationFrame(focusFrame);
    focusFrame = requestAnimationFrame(() => {
      if (document.activeElement !== link) return;
      const rect = link.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const seen = link.contains(document.elementFromPoint(x, y));
      const fold = idx < 0 ? 0 : Number(chapters[idx].face.style.getPropertyValue("--fold"));
      if (seen && fold < 0.14 && rect.top > 0 && rect.bottom < innerHeight) return;
      const top = scrollY + (idx < 0 ? film : chapters[idx].page).getBoundingClientRect().top;
      // The page can be taller than the viewport. Clamp the adjustment to
      // the readable interval, before the next chapter starts to cover it.
      const delta = idx < 0 ? 0 : rect.top - chapters[idx].face.getBoundingClientRect().top;
      const travel = idx < 0 ? 0 : Math.max(0, chapters[idx].lock.offsetHeight - innerHeight);
      const offset = Math.min(travel, Math.max(0, delta - innerHeight * 0.45));
      window.scrollTo({ top: top + offset, behavior: "instant" });
    });
  }
  const observer = new ResizeObserver(measure);
  for (const { lock } of chapters) observer.observe(lock);
  query.addEventListener("change", mode);
  root.addEventListener("focusin", reveal);
  mode();
  // The initial native jump can precede hydration and the final card heights.
  // Restore only a direct fragment visit, without intercepting manual scroll.
  const target = location.hash === "#contact" || location.hash === "#selected"
    ? document.getElementById(location.hash.slice(1))
    : null;
  let cancelled = false;
  const cancelJump = () => { cancelled = true; };
  if (target) {
    window.addEventListener("wheel", cancelJump, { once: true, passive: true });
    window.addEventListener("touchstart", cancelJump, { once: true, passive: true });
    const fragment = location.hash;
    document.fonts.ready.then(() => {
      if (!cancelled && target.isConnected && location.hash === fragment)
        target.scrollIntoView({ block: "start", behavior: "instant" });
    });
  }
  return {
    paint,
    release() {
      cancelled = true;
      window.removeEventListener("wheel", cancelJump);
      window.removeEventListener("touchstart", cancelJump);
      cancelAnimationFrame(focusFrame);
      query.removeEventListener("change", mode);
      root.removeEventListener("focusin", reveal);
      root.removeAttribute("data-depth");
      observer.disconnect();
    },
  };
}

export default function StudioMotion() {
  const pathname = usePathname();
  const cursor = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const dot = cursor.current;
    if (!dot) return;
    const less = matchMedia("(prefers-reduced-motion: reduce)");
    const fine = matchMedia("(hover: hover) and (pointer: fine)");
    const layers = Array.from(document.querySelectorAll<HTMLElement>("[data-float]"));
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
    const story = mountChapters(document.querySelector<HTMLElement>(".story"), layout);
    function paint() {
      raf = 0;
      if (needLayout) {
        needLayout = false;
        const h = innerHeight;
        const positions = layers.map((el) => el.getBoundingClientRect());
        const boundary = prologue?.nextElementSibling?.getBoundingClientRect().top ?? 0;
        story?.paint();
        layers.forEach((el, i) => {
          const pos = positions[i];
          const distance = Math.min(1, Math.max(-1, (pos.top + pos.height / 2 - h / 2) / h));
          const offset = less.matches ? 0 : distance * Number(el.dataset.float);
          el.style.setProperty("--float", offset.toFixed(2) + "px");
        });
        const top = scrollY;
        if (header) {
          header.classList.toggle(
            "light-header",
            !!prologue && boundary < Math.min(200, innerWidth * 0.19),
          );
          if (top < 48 || last - top > 2 || less.matches) header.classList.remove("tucked");
          else if (top > last + 3 && top > 120) header.classList.add("tucked");
          header.classList.toggle("scrolled", top > 30);
        }
        last = top;
      }
      if (!dot) return;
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
      if (event.pointerType !== "mouse" || !fine.matches || less.matches) return hide();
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
    less.addEventListener("change", layout);
    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      story?.release();
      window.removeEventListener("scroll", layout);
      window.removeEventListener("resize", layout);
      window.removeEventListener("pointermove", pointer);
      document.removeEventListener("pointerleave", hide);
      window.removeEventListener("blur", hide);
      window.removeEventListener("keydown", hide);
      less.removeEventListener("change", layout);
      header?.classList.remove("light-header", "tucked", "scrolled");
      hide();
    };
  }, [pathname]);

  return <span className="pointer" ref={cursor} aria-hidden="true" />;
}
