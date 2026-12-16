"use client";

import { useEffect, useState, type MouseEvent } from "react";
import type { Locale } from "@/i18n/routing";

const key = "abocado.reduceMotion";
let local: boolean | undefined;

// Only a display preference, scoped to the current tab. The system setting
// always takes precedence, including if storage is unavailable.
export function wantsLessMotion() {
  if (local === undefined) {
    try {
      local = sessionStorage.getItem(key) === "1";
    } catch {
      local = false;
    }
  }
  return local;
}

function apply(value: boolean) {
  document.documentElement.toggleAttribute("data-static", value);
  window.dispatchEvent(new Event("motionchange"));
}

export default function MotionSetting({ locale }: { locale: Locale }) {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    const sync = () => {
      const value = wantsLessMotion();
      setEnabled(value);
      if (document.documentElement.hasAttribute("data-static") !== value) apply(value);
    };
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) {
        local = undefined;
        sync();
      }
    };
    sync();
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  function toggle(event: MouseEvent<HTMLButtonElement>) {
    const button = event.currentTarget;
    const before = button.getBoundingClientRect().top;
    const value = !enabled;
    local = value;
    try {
      if (value) sessionStorage.setItem(key, "1");
      else sessionStorage.removeItem(key);
    } catch {
      // Keep the in-memory preference for this visit.
    }
    setEnabled(value);
    apply(value);
    // Leaving the pinned layout changes the document height. Keep focus
    // and the switch in the same visible place in both directions.
    const align = () => {
      if (!button.isConnected || local !== value) return;
      const box = button.getBoundingClientRect();
      const desired = Math.max(12, Math.min(before, innerHeight - box.height - 12));
      if (Math.abs(box.top - desired) > 1)
        window.scrollBy({ top: box.top - desired, behavior: "instant" });
    };
    align();
    // WebKit can shift the layout one more time. Never pull a user back
    // to the footer if they already scrolled or followed another link.
    const settledAt = window.scrollY;
    requestAnimationFrame(() => {
      if (Math.abs(window.scrollY - settledAt) < 2) align();
    });
  }

  return (
    <button type="button" className="motion-setting" aria-pressed={enabled} onClick={toggle}>
      <span aria-hidden="true" />
      {locale === "ja" ? "動きを減らす" : "Reduce motion"}
    </button>
  );
}
