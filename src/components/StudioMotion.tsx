"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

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
    function paint() {
      raf = 0;
      if (needLayout) {
        needLayout = false;
        const h = innerHeight;
        const positions = layers.map((el) => el.getBoundingClientRect());
        const boundary = prologue?.getBoundingClientRect().bottom ?? 0;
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
