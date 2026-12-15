"use client";

import { useEffect, useState } from "react";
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

  function toggle() {
    const footer = document.querySelector("footer");
    const before = footer?.getBoundingClientRect().top;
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
    if (footer && before !== undefined) {
      const delta = footer.getBoundingClientRect().top - before;
      if (delta) window.scrollBy({ top: delta, behavior: "instant" });
    }
  }

  return (
    <button type="button" className="motion-setting" aria-pressed={enabled} onClick={toggle}>
      <span aria-hidden="true" />
      {locale === "ja" ? "動きを減らす" : "Reduce motion"}
    </button>
  );
}
