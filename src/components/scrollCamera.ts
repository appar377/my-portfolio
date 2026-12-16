// One camera is shared by the film, the glass and the next page. Native
// scroll positions still belong to the browser (including focus/history).
export function createCamera() {
  let stops: number[] = [];
  let span = 0;
  let position: number | undefined;
  let velocity = 0;
  let last = -1;
  let inputUntil = -1;
  let target = 0;
  let response = 38;

  function reset() {
    position = undefined;
    velocity = 0;
    inputUntil = -1;
    last = -1;
  }
  function step(now: number, continuous = false) {
    inputUntil = now + (continuous ? 180 : 125);
    // Keep the shorter response for a trackpad or a finger. Coarser wheels
    // need more intermediate frames, including their first and last frames.
    response = continuous ? 24 : 42;
  }
  function wheel(event: WheelEvent) {
    if (event.ctrlKey || event.metaKey || event.shiftKey ||
      Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
    step(performance.now(), event.deltaMode === 0 && Math.abs(event.deltaY) < 40);
  }
  function touch() {
    step(performance.now(), true);
  }
  function measure(points: number[], length: number) {
    // ResizeObserver can fire repeatedly during font loading or while the
    // mobile toolbar recedes. Preserve velocity if the pins did not move.
    if (length === span && points.length === stops.length &&
        points.every((p, i) => Math.abs(p - stops[i]) < 1)) return;
    stops = points;
    span = length;
    reset();
  }
  function sample(y: number, now: number) {
    if (last === now && target === y && position !== undefined) return position;
    const elapsed = now - last;
    const from = position;
    const change = y - target;
    const following = from !== undefined && from !== target;
    last = now;
    target = y;

    // Keep damping across the end of a pin. In particular, a wheel notch
    // can span both sides of the release. Do not quantise it to the stop.
    // Smooth the hand-off for a full gesture, even when the scroll moves
    // through a long reading area or coasts after the last touch event.
    // Direct jumps and explicit keyboard/history actions remain immediate.
    const continuing = following && (elapsed < 70 || change === 0);
    const jumped = span > 0 && Math.abs(change) >= span * .63;
    if (jumped) inputUntil = -1;
    if (from === undefined || !span || !stops.length || jumped ||
        (now > inputUntil && !continuing)) {
      velocity = 0;
      position = y;
      return y;
    }

    // Exact critically damped response. A reversal cancels outward momentum,
    // while a pause lets the same trajectory decay to subpixel precision.
    const dt = elapsed > 70 && !following ? 1000 / 60 : Math.min(34, Math.max(0, elapsed));
    const gap = from - y;
    if (velocity * gap >= 0 || change * velocity < 0) velocity = 0;
    const decay = Math.exp(-dt / response);
    const slope = velocity + gap / response;
    const error = (gap + slope * dt) * decay;
    velocity = (velocity - slope * dt / response) * decay;
    if (error * gap <= 0 || Math.abs(error) < .075) {
      position = y;
      velocity = 0;
    } else {
      position = y + error;
    }
    return position;
  }
  function listen() {
    const interrupts = ["keydown", "popstate", "hashchange", "blur", "click"];
    window.addEventListener("wheel", wheel, { passive: true });
    window.addEventListener("touchmove", touch, { passive: true });
    for (const name of interrupts) window.addEventListener(name, reset, { passive: true });
    return () => {
      window.removeEventListener("wheel", wheel);
      window.removeEventListener("touchmove", touch);
      for (const name of interrupts) window.removeEventListener(name, reset);
      reset();
      stops = [];
      span = 0;
    };
  }
  return { listen, sample, measure, step, reset };
}

// Both animations sample a single camera at the browser's frame timestamp.
// Keep it local to the mounted home page, including across client navigation.
const cameras = new WeakMap<HTMLElement, ReturnType<typeof createCamera>>();
export function cameraFor(film: HTMLElement) {
  let camera = cameras.get(film);
  if (!camera) {
    camera = createCamera();
    cameras.set(film, camera);
  }
  return camera;
}
