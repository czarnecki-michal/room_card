// A tap is felt at once: what you touch gives way under the finger, and the Home Assistant app
// answers with a short vibration. One listener for all our cards and popups.
const OURS = /^(home-|floorplan-|media-hub-)/;
const PRESSABLE = 'button, [role="button"], [role="tab"], a, .badge, .chip, .tile, .clim';

export function pressTarget(path) {
  let found = null;
  for (const n of path) {
    if (!n || !n.matches) continue;
    if (!found) {
      if (n.matches('input, .bar, .twin-canvas')) return null; // sliders and the map follow the finger themselves
      if (n.matches(PRESSABLE) && !n.disabled) found = n;
    }
    if (found && (OURS.test(n.localName) || n.classList.contains('fp-popup-host'))) return found;
  }
  return null;
}

if (typeof document !== 'undefined' && !window.__homePress) {
  window.__homePress = true;
  let held = null;
  const still = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const release = () => {
    if (!held) return;
    const { el, from, down } = held;
    held = null;
    down.cancel();
    el.animate([from, { scale: 1, opacity: getComputedStyle(el).opacity }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' });
  };
  document.addEventListener('pointerdown', (e) => {
    release();
    const el = pressTarget(e.composedPath());
    if (!el || !el.animate) return;
    const big = el.offsetWidth > 90;
    const from = { scale: still() ? 1 : big ? 0.96 : 0.88, opacity: Number(getComputedStyle(el).opacity) * 0.7 };
    held = { el, from, down: el.animate([from, from], { duration: 60000, fill: 'forwards' }) };
  }, { capture: true, passive: true });
  for (const t of ['pointerup', 'pointercancel']) document.addEventListener(t, release, { capture: true, passive: true });
  document.addEventListener('click', (e) => {
    if (!e.isTrusted || !pressTarget(e.composedPath())) return;
    window.dispatchEvent(new CustomEvent('haptic', { detail: 'light', bubbles: true, composed: true }));
  }, true);
}
