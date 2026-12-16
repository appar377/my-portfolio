import { strict as assert } from "node:assert";

export async function waitForLanding(page) {
  // Require the chapter, text and the link and first two fields to agree for several
  // frames. Locator auto-scrolling during an unfinished flight can otherwise
  // move the page and only test Playwright's scroll instead of a real tap.
  const contacts = await page.evaluate(async () => {
    const chapter = document.querySelector("#contact");
    const notice = chapter.querySelector(".notice");
    const links = [...chapter.querySelectorAll(".contact-link, input[name=name], input[name=email]")];
    let settled = 0;
    const trace = [];
    const start = performance.now();
    while (performance.now() - start < 9500) {
      await new Promise((done) => requestAnimationFrame(done));
      const top = Math.round(chapter.getBoundingClientRect().top);
      const box = notice.getBoundingClientRect();
      const idle = document.querySelector(".passage").hidden;
      const targets = links.map((link) => {
        const r = link.getBoundingClientRect();
        const x = r.left + r.width / 2;
        const y = r.top + r.height / 2;
        return [x, y, link.contains(document.elementFromPoint(x, y))];
      });
      const ready = Math.abs(top) < 2 && box.top > 0 && box.bottom < innerHeight && idle &&
        targets.length === 3 && targets.every((p) => p[2]);
      const row = [Math.round(scrollY), top, Math.round(box.top), idle, ...targets.map((p) => p[2])];
      if (!trace.length || trace.at(-1).join() !== row.join()) trace.push(row);
      if (ready) {
        if (!settled) settled = performance.now();
        else if (performance.now() - settled > 420) return { targets, trace: trace.slice(-4) };
      } else settled = 0;
    }
    return { targets: null, trace: trace.slice(-9) };
  });
  assert.ok(contacts.targets, "Contact landing " + JSON.stringify(contacts.trace));
  return contacts;
}
