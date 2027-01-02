// A phone shows the home view screen by screen: first everything above the rooms, then one room per swipe.
// Turned on by the dock (`room_pages: true`). The cards stay where the dashboard has them: each room card is
// made as tall as the screen, pushed to the start of its own screen, and the page's scrolling snaps to it.
const rooms = new Set();
let pager = null;

// Where a screen starts: at its card (less the `lead` above it), but not before the previous screen has ended:
// a whole `view` further, or more when the card before it (`prevHeight`) is taller than the screen.
export function nextStart({ prev, prevHeight = 0, top, view, lead, tail }) {
  return Math.max(top - lead, prev + Math.max(view, prevHeight ? prevHeight + lead + tail : 0));
}

// Phones held upright; anywhere else the whole dashboard is in view anyway.
export const pagesFit = (width, height) => width < 768 && height >= 560;

const parentOf = (el) => el.assignedSlot || el.parentElement || (el.getRootNode() && el.getRootNode().host) || null;
function scrollerOf(el) {
  for (let p = parentOf(el); p && p !== document.body && p !== document.documentElement; p = parentOf(p)) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return null; // the page itself
}

export function addRoom(el) { rooms.add(el); if (pager) pager.queue(); }
export function dropRoom(el) { rooms.delete(el); if (pager) pager.queue(); }

const LAYER_CSS = 'position:absolute; left:0; top:0; width:1px; height:0; pointer-events:none; visibility:hidden;';
const TAIL = 92; // the dock with its margins

// `paused()`: no pages now (the dashboard is being edited). Returns stop().
export function startPages(paused = () => false) {
  if (pager) pager.stop();
  let frame = 0;
  let scroller = null;
  let layer = null;
  let dots = null;
  let list = [];
  let starts = [];
  const snapEl = () => scroller || document.documentElement;
  const view = () => (scroller ? scroller.clientHeight : window.innerHeight);
  const scrolled = () => (scroller ? scroller.scrollTop : window.scrollY);

  const clear = () => {
    for (const el of rooms) { el.removeAttribute('page'); el.style.removeProperty('margin-top'); }
    if (layer) layer.remove();
    if (dots) dots.remove();
    if (list.length) snapEl().style.removeProperty('scroll-snap-type');
    layer = null;
    dots = null;
    list = [];
  };

  const mark = () => {
    if (!dots) return;
    const at = scrolled() + view() / 2;
    let on = 0;
    starts.forEach((s, i) => { if (s <= at) on = i; });
    [...dots.children].forEach((d, i) => { d.style.opacity = i === on ? '1' : '.32'; d.style.height = i === on ? '16px' : '6px'; });
  };

  const layout = () => {
    frame = 0;
    if (from || release != null) return; // not under a finger; the timer comes back to it
    const shown = [...rooms].filter((el) => el.isConnected && el.getClientRects().length);
    if (paused() || !shown.length || !pagesFit(window.innerWidth, window.innerHeight)) { clear(); return; }
    shown.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    if (!layer || !layer.isConnected || shown.length !== list.length || shown.some((el, i) => el !== list[i])) {
      clear();
      list = shown;
      scroller = scrollerOf(list[0]);
      if (scroller && getComputedStyle(scroller).position === 'static') scroller.style.position = 'relative';
      layer = document.createElement('div');
      layer.style.cssText = LAYER_CSS;
      // The snap points are marks of their own: a card deep inside Home Assistant's view may not reach the page's scrolling.
      layer.innerHTML = '<i></i>'.repeat(list.length + 1);
      (scroller || document.body).appendChild(layer);
      dots = document.createElement('div');
      dots.style.cssText = 'position:fixed; z-index:4; right:3px; top:50%; transform:translateY(-50%); display:flex; flex-direction:column; gap:6px; pointer-events:none;';
      dots.setAttribute('aria-hidden', 'true');
      const color = getComputedStyle(list[0]).getPropertyValue('--primary-text-color').trim() || '#888';
      dots.innerHTML = '<i></i>'.repeat(list.length + 1);
      for (const d of dots.children) d.style.cssText = `display:block; width:5px; border-radius:3px; background:${color}; transition: height .2s, opacity .2s;`;
      document.body.appendChild(dots);
      list.forEach((el) => el.setAttribute('page', ''));
    }
    const vh = view();
    // The notch: the same inset the cards use for their height.
    const probe = list[0];
    const inset = parseFloat(getComputedStyle(probe).scrollMarginTop) || 0;
    const lead = 12 + inset;
    const zero = layer.getBoundingClientRect().top;
    // Top to bottom: moving one card moves the ones below it, so each is measured after the last is placed.
    starts = [0];
    list.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const margin = parseFloat(el.style.marginTop) || 0;
      const own = r.top - zero - margin;
      starts.push(nextStart({ prev: starts[i], prevHeight: i ? list[i - 1].offsetHeight : 0, top: own, view: vh, lead, tail: TAIL + bottomInset(el) }));
      const want = Math.max(0, Math.round(starts[i + 1] + lead - own));
      if (Math.abs(want - margin) > 1) el.style.marginTop = `${want}px`;
    });
    [...layer.children].forEach((m, i) => {
      const next = starts[i + 1];
      const height = next != null ? next - starts[i] : Math.max(vh, list[i - 1].offsetHeight + lead + TAIL + bottomInset(list[i - 1]));
      m.style.cssText = `position:absolute; left:0; width:1px; top:${starts[i]}px; height:${height}px; scroll-snap-align:start; scroll-snap-stop:always;`;
    });
    snapEl().style.scrollSnapType = 'y mandatory';
    mark();
  };
  const bottomInset = (el) => parseFloat(getComputedStyle(el).scrollMarginBottom) || 0;

  const queue = () => { if (!frame) frame = requestAnimationFrame(layout); };
  const sizes = new ResizeObserver(queue);
  sizes.observe(document.body);
  const watch = () => rooms.forEach((el) => sizes.observe(el));
  watch();
  // Left alone, snapping goes to the nearest screen, so a light pull would fall back. Once the finger has moved
  // the page a little, the screen it is leaving stops holding it and the next one takes over.
  let from = null;
  let release = null;
  const hold = (i) => {
    if (!layer || release === i) return;
    if (release != null && layer.children[release]) layer.children[release].style.scrollSnapAlign = 'start';
    release = i;
    if (i != null) layer.children[i].style.scrollSnapAlign = 'none';
  };
  let back = 0;
  const onTouch = (e) => {
    clearTimeout(back);
    hold(null);
    if (!layer || e.touches.length !== 1) { from = null; return; }
    const y = scrolled();
    let i = 0;
    starts.forEach((s, n) => { if (s <= y + 2) i = n; });
    const end = (starts[i + 1] != null ? starts[i + 1] : Infinity) - view();
    from = { y, i, top: y <= starts[i] + 60, bottom: y >= end - 60 }; // a tall room scrolls inside first; almost at its end counts
  };
  const onLift = () => {
    from = null;
    clearTimeout(back);
    back = setTimeout(() => hold(null), 900);
  };
  const onScroll = () => {
    if (from) {
      const d = scrolled() - from.y;
      hold((d > 36 && from.bottom) || (d < -36 && from.top && from.i > 0) ? from.i : null);
    }
    mark();
  };
  window.addEventListener('touchstart', onTouch, { passive: true, capture: true });
  window.addEventListener('touchend', onLift, { passive: true, capture: true });
  window.addEventListener('touchcancel', onLift, { passive: true, capture: true });
  window.addEventListener('resize', queue);
  window.addEventListener('scroll', onScroll, { passive: true, capture: true });
  // Home Assistant fills a view bit by bit, and edit mode says nothing when it starts.
  const timer = setInterval(() => { watch(); queue(); }, 1000);
  queue();
  const me = {
    queue,
    stop() {
      cancelAnimationFrame(frame);
      clearInterval(timer);
      clearTimeout(back);
      window.removeEventListener('touchstart', onTouch, { capture: true });
      window.removeEventListener('touchend', onLift, { capture: true });
      window.removeEventListener('touchcancel', onLift, { capture: true });
      sizes.disconnect();
      window.removeEventListener('resize', queue);
      window.removeEventListener('scroll', onScroll, { capture: true });
      clear();
      if (pager === me) pager = null;
    },
  };
  pager = me;
  return me.stop;
}

// The room card when it is a screen of its own (attribute `page` on the host).
export const PAGE_STYLE = `
  :host([page]) { display:flex; flex-direction:column; box-sizing:border-box;
    scroll-margin-top: env(safe-area-inset-top, 0px); scroll-margin-bottom: env(safe-area-inset-bottom, 0px);
    min-height: calc(100vh - 104px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
    min-height: calc(100svh - 104px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)); }
  :host([page]) .card { flex:1; }
  /* the temperature takes the room that is left, the switches sit low, near the thumb */
  :host([page]) .graph:not(:empty) { flex:1 1 46px; min-height:46px; max-height:none; }
  :host([page]) .graph:empty { display:block; flex:1 1 0; }
  :host([page]) .graph svg { position:absolute; inset:auto 0 0; height:min(100%, 170px); }
`;
