// Browsers without container units (iOS < 16, Chrome < 105): the board's
// tiles, the top letters and the loading boxes are sized from their
// container's width or height (cqw / cqh / cqmin), and without them the
// whole size value was dropped, so the tiles collapsed to a few pixels.
// There, each of those containers gets its size in px as a custom property,
// and the CSS reads it first: `var(--wl-w, 100cqw)`. Modern browsers never
// run this, so they keep the container units.
const CONTAINERS: { selector: string; vars: (r: DOMRectReadOnly) => Record<string, number> }[] = [
  // Board list: its width (phones, desktop, FIESTA) and height (phones)
  { selector: ".wordlist", vars: (r) => ({ "--wl-w": r.width, "--wl-h": r.height }) },
  // One word's row (phones outside the keyboard layout)
  { selector: ".word", vars: (r) => ({ "--word-w": r.width }) },
  // The top letters' row
  { selector: ".selectedWord", vars: (r) => ({ "--sw-w": r.width }) },
  // LEXIDLE's tries on the phone (FIESTA)
  { selector: ".fiesta-lex__mine", vars: (r) => ({ "--lm-h": r.height }) },
  // Loading screen's boxes
  { selector: ".loading__container", vars: (r) => ({ "--lc-min": Math.min(r.width, r.height) }) },
  // FIESTA's CORRECTA board on the TV
  { selector: ".fiesta-correcta__board", vars: (r) => ({ "--fcb-w": r.width }) },
];

export function installContainerUnitsFallback() {
  if (typeof window === "undefined" || typeof ResizeObserver === "undefined") return;
  if (typeof CSS !== "undefined" && CSS.supports?.("width", "1cqw")) return;

  const selector = CONTAINERS.map((c) => c.selector).join(",");
  const pending = new Map<HTMLElement, DOMRectReadOnly>();
  let frame = 0;
  // Written on the next frame, not inside the observer: a size change it
  // causes would otherwise loop ("ResizeObserver loop" errors)
  const flush = () => {
    frame = 0;
    for (const [el, rect] of pending) {
      for (const c of CONTAINERS) {
        if (!el.matches(c.selector)) continue;
        for (const [name, px] of Object.entries(c.vars(rect))) {
          const value = `${Math.round(px * 10) / 10}px`;
          if (el.style.getPropertyValue(name) !== value) el.style.setProperty(name, value);
        }
      }
    }
    pending.clear();
  };
  const resize = new ResizeObserver((entries) => {
    for (const e of entries) pending.set(e.target as HTMLElement, e.contentRect);
    if (!frame) frame = requestAnimationFrame(flush);
  });
  const watched = new WeakSet<Element>();
  const watch = (root: ParentNode) => {
    root.querySelectorAll(selector).forEach((el) => {
      if (watched.has(el)) return;
      watched.add(el);
      resize.observe(el);
    });
  };
  const add = (node: Node) => {
    if (!(node instanceof HTMLElement)) return;
    if (node.matches(selector) && !watched.has(node)) {
      watched.add(node);
      resize.observe(node);
    }
    watch(node);
  };
  // Gone from the page: no longer observed (a game makes and drops many rows)
  const drop = (node: Node) => {
    if (!(node instanceof HTMLElement)) return;
    const els = node.matches(selector) ? [node] : [];
    node.querySelectorAll(selector).forEach((el) => els.push(el as HTMLElement));
    for (const el of els) {
      if (el.isConnected) continue;
      resize.unobserve(el);
      watched.delete(el);
      pending.delete(el);
    }
  };
  watch(document);
  new MutationObserver((records) => {
    for (const r of records) {
      r.removedNodes.forEach(drop);
      r.addedNodes.forEach(add);
    }
  }).observe(document.body, { childList: true, subtree: true });
}
