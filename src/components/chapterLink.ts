// A fragment created by a plain browser jump can have an empty history state.
// Use Next's patched History API so Back also restores the previous route tree.
import type { MouseEvent } from "react";
import { wantsLessMotion } from "./MotionSetting";

export function chapterLink(event: MouseEvent<HTMLAnchorElement>) {
  if (event.defaultPrevented || event.button !== 0 ||
      event.altKey || event.shiftKey || event.metaKey || event.ctrlKey) return;
  const hash = event.currentTarget.hash;
  const chapter = document.getElementById(hash.slice(1));
  if (!chapter) return;
  event.preventDefault();
  if (location.hash !== hash) {
    const oldURL = location.href;
    history.pushState(null, "", hash);
    window.dispatchEvent(new HashChangeEvent("hashchange", { oldURL, newURL: location.href }));
  }
  // Wait for the mobile menu to restore the scrolling container and focus.
  requestAnimationFrame(() => {
    if (!chapter.isConnected) return;
    chapter.focus({ preventScroll: true });
    const quiet = wantsLessMotion() || matchMedia("(prefers-reduced-motion: reduce)").matches;
    chapter.scrollIntoView({ block: "start", behavior: quiet ? "instant" : "smooth" });
  });
}
