// The page always follows native scrolling. Only a stepped wheel moves
// the camera over several paints. Touch, focus, links, history, resize and
// large jumps go straight to the native position.
export function createCamera() {
  let stops: number[] = [];
  let span = 0;
  let previous: number | undefined;
  let last = -1;
  let wheelUntil = -1;
  let gliding = false;
  let destination = 0;

  function reset() {
    previous = undefined;
    gliding = false;
    wheelUntil = -1;
    last = -1;
  }
  function wheel(event: WheelEvent) {
    if (event.ctrlKey || event.metaKey || event.shiftKey ||
      Math.abs(event.deltaY) < Math.abs(event.deltaX)) return;
    // A high-resolution trackpad already supplies in-between samples.
    if (event.deltaMode === 0 && Math.abs(event.deltaY) < 40) return;
    step(performance.now());
  }
  function step(now: number) {
    wheelUntil = now + 100;
  }
  function measure(points: number[], length: number) {
    stops = points;
    span = length;
    reset();
  }
  function sample(y: number, now: number) {
    if (last === now && destination === y && previous !== undefined) return previous;
    const elapsed = now - last;
    const change = Math.abs(y - destination);
    last = now;
    destination = y;
    let value = y;
    if (previous !== undefined && span && change < span * .63 &&
        (now <= wheelUntil || (!change && gliding))) {
      // Do not let a delayed iris cover a page that has rejoined the
      // document. Every sticky interval ends at the real page boundary.
      const section = stops.findIndex((stop, i) => y <= stop &&
        (i === 0 || y >= stop - span));
      if (section >= 0) {
        const from = section ? stops[section] - span : 0;
        const to = stops[section];
        const dt = elapsed > 70 ? 16.7 : Math.min(36, Math.max(1, elapsed));
        const origin = Math.max(from, Math.min(to, previous));
        const gap = Math.min(span * .32, Math.max(-span * .32, origin - y));
        const remainder = gap * Math.exp(-dt / 48);
        if (Math.abs(remainder) > .4) value += remainder;
      }
    }
    gliding = value !== y;
    previous = value;
    return value;
  }
  function listen() {
    const interrupts = ["touchstart", "pointerdown", "keydown", "popstate", "hashchange", "blur"];
    window.addEventListener("wheel", wheel, { passive: true });
    for (const name of interrupts) window.addEventListener(name, reset, { passive: true });
    return () => {
      window.removeEventListener("wheel", wheel);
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
