// A phone shows the home view screen by screen: first everything above the rooms, then one room per swipe.
// Turned on by the dock (`room_pages: true`). The cards stay where the dashboard has them: each room card is
// made as tall as the screen, pushed to the start of its own screen, and the page's scrolling snaps to it.
const rooms = new Set();
const leads = new Set(); // cards of the first screen that can take less room
let pager = null;

// Where a screen starts: at its card (less the `lead` above it), but not before the previous screen has ended:
// a whole `view` further, or more when the card before it (`prevHeight`) is taller than the screen.
export function nextStart({ prev, prevHeight = 0, top, view, lead, tail }) {
  return Math.max(top - lead, prev + Math.max(view, prevHeight ? prevHeight + lead + tail : 0));
}

// Phones held upright; anywhere else the whole dashboard is in view anyway.
export const pagesFit = (width, height) => width < 768 && height >= 480;

const parentOf = (el) => el.assignedSlot || el.parentElement || (el.getRootNode() && el.getRootNode().host) || null;
function scrollerOf(el) {
  for (let p = parentOf(el); p && p !== document.body && p !== document.documentElement; p = parentOf(p)) {
    if (/(auto|scroll)/.test(getComputedStyle(p).overflowY) && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return null; // the page itself
}

// The rooms in the order they are seen, and a way to get to one.
export const roomList = () => [...rooms].filter((el) => el.isConnected && el.getClientRects().length)
  .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left);
export function goToRoom(el) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!pager || !pager.go(el, calm)) el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' });
}

export function addRoom(el) { rooms.add(el); if (pager) pager.queue(); }
export function dropRoom(el) { rooms.delete(el); if (pager) pager.queue(); }

export function addLead(el) { leads.add(el); if (pager) pager.queue(); }
export function dropLead(el) { leads.delete(el); if (pager) pager.queue(); }

const LAYER_CSS = 'position:absolute; left:0; top:0; width:1px; height:0; pointer-events:none; visibility:hidden;';
export const MAX_FIT = 5;
// Tiles as large as the screen allows: from the roomiest step to the tightest, until the card is no taller than its screen.
export function fitRoom(el, view) {
  const min = parseFloat(getComputedStyle(el).minHeight) || 0;
  const key = `${el.offsetWidth}|${view}|${min}|${el.fitKey}`;
  // The height too: what arrives late (the temperature graph, icons, a typeface) makes a fitted card grow.
  if (el._fitted === key && el._fittedHeight === el.offsetHeight) return;
  for (let level = 0; level <= MAX_FIT; level++) {
    el.fit = level;
    if (el.offsetHeight <= min + 1) break;
  }
  el._fitted = key;
  el._fittedHeight = el.offsetHeight;
}

// The first screen: its cards tighten together until the last one ends above the dock (`limit`, from the page's start).
// Something opened by hand (speakers, the radar) is let to grow past it.
export const LEAD_FIT = 4;
export function fitLeads(list, zero, limit) {
  if (!list.length || list.some((el) => el.fitPause)) return;
  const end = () => Math.round(Math.max(...list.map((el) => el.getBoundingClientRect().bottom)) - zero);
  const key = () => `${limit}|${list.length}|${list[0].offsetWidth}|${end()}|${list.map((el) => el.offsetHeight)}`;
  if (fitLeads.last === key()) return;
  for (let level = 0; level <= LEAD_FIT; level++) {
    list.forEach((el) => { if (level) el.setAttribute('fit', level); else el.removeAttribute('fit'); });
    if (end() <= limit) break;
  }
  fitLeads.last = key();
}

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
    for (const el of rooms) { el.removeAttribute('page'); el.fit = 0; el._fitted = null; el.style.removeProperty('margin-top'); }
    leads.forEach((el) => { el.removeAttribute('fit'); el.removeAttribute('page'); });
    fitLeads.last = null;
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
    list.forEach((el) => fitRoom(el, vh));
    const first = list[0].getBoundingClientRect().top;
    const before = [...leads].filter((el) => el.isConnected && el.getClientRects().length && el.getBoundingClientRect().top < first);
    before.forEach((el) => el.setAttribute('page', ''));
    fitLeads(before, layer.getBoundingClientRect().top, vh - 84 - bottomInset(list[0]));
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
    // Something opened by hand (the radar) makes the first screen longer than the phone: then it scrolls freely.
    const free = before.some((el) => el.fitPause) && starts[1] > vh + 12;
    snapEl().style.scrollSnapType = free ? 'none' : 'y mandatory';
    mark();
  };
  const bottomInset = (el) => parseFloat(getComputedStyle(el).scrollMarginBottom) || 0;

  const queue = () => { if (!frame) frame = requestAnimationFrame(layout); };
  const sizes = new ResizeObserver(queue);
  sizes.observe(document.body);
  const watch = () => [...rooms, ...leads].forEach((el) => sizes.observe(el));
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
    // A tall screen scrolls inside first; almost at its end counts, but never what is still wholly out of sight.
    const near = Math.min(60, Math.max(12, (end - starts[i]) / 2));
    from = { y, i, top: y <= starts[i] + near, bottom: y >= end - near };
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
    go(el, calm) {
      const i = list.indexOf(el);
      if (i < 0) return false;
      (scroller || window).scrollTo({ top: starts[i + 1], behavior: calm ? 'auto' : 'smooth' });
      return true;
    },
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
  /* tighter steps, set by fitRoom */
  :host([page][fit]) .graph:not(:empty) { flex-basis:26px; min-height:26px; }
  :host([page][fit]) .cam:not(.on) { aspect-ratio:auto; height:58px; }
  :host([page][fit]) .cam .play { flex-direction:row; justify-content:flex-start; gap:12px; padding:0 12px; }
  :host([page][fit]) .cam .play i { width:38px; height:38px; }
  :host([page][fit]) .cam .play i ha-icon { --mdc-icon-size:22px; }
  :host([page][fit]) .cam .play small { margin:0 0 0 auto; }
  :host([page][fit="2"]) .chip:not(.confirm):not(.vac) small, :host([page][fit="3"]) .chip:not(.confirm):not(.vac.on) small,
  :host([page][fit="4"]) .chip:not(.confirm):not(.vac.on) small { display:none; }
  :host([page][fit="2"]) .chip, :host([page][fit="3"]) .chip, :host([page][fit="4"]) .chip { height:40px; }
  :host([page][fit="3"]) .card, :host([page][fit="4"]) .card { gap:6px; padding-bottom:10px; }
  :host([page][fit="3"]) .chip, :host([page][fit="4"]) .chip { padding:0 10px 0 8px; }
  :host([page][fit="4"]) .head { padding-top:12px; }
  :host([page][fit="4"]) .head .dot, :host([page][fit="4"]) .graph { display:none; }
`;
// … and the same steps for the cards inside it.
export const FIT_LIGHTS = `
  :host([compact][fit]) .tile { display:grid; grid-template-columns:auto minmax(0,1fr) auto; align-items:center; gap:0 8px; padding:12px 12px 13px; min-height:58px; box-sizing:border-box; }
  :host([compact][fit]) .top { display:contents; }
  :host([compact][fit]) .tile .ic { grid-area:1 / 1; }
  :host([compact][fit]) .name { grid-area:1 / 2; margin:0; }
  :host([compact][fit]) .pct { grid-area:1 / 3; }
  :host([compact][fit]) .bar { grid-area:2 / 1 / 3 / 4; margin-top:9px; }
  :host([compact][fit]) .sub { display:none; }
  :host([compact][fit="3"]) .tile, :host([compact][fit="4"]) .tile { padding:8px 10px 9px; min-height:46px; }
  :host([compact][fit="3"]) .bar, :host([compact][fit="4"]) .bar { margin-top:6px; }
  :host([compact][fit="3"]) .grid, :host([compact][fit="4"]) .grid { gap:6px; }
`;
// Thermostats are the first to shrink (step 1). Two side by side keep the name with „now → set"; a tap turns
// the tile into minus and plus for a while. One that has the whole width only loses its bar.
export const FIT_CLIMATE = `
  .short { display:none; }
  :host([compact][fit]) .bar { display:none; }
  :host([compact][fit]) .in { box-sizing:border-box; height:58px; padding:0 12px; align-content:center; }
  :host([compact][fit]) .dot::after { inset:-12px -6px; }
  :host([compact][fit="4"]) .in, :host([compact][fit="5"]) .in { height:48px; }
  :host([compact][fit="4"]) .grid, :host([compact][fit="5"]) .grid { gap:6px; }
  @container (max-width: 249px) {
    :host([compact][fit]) .in { padding:0 10px; }
    :host([compact][fit]) .row:not(.open) .step, :host([compact][fit]) .row.open .dot, :host([compact][fit]) .row.open .nm { display:none; }
    :host([compact][fit]) .full { display:none; }
    :host([compact][fit]) .short { display:inline; }
    :host([compact][fit]) .nm { align-self:stretch; }
  }
`;

// The cards of the first screen, step by step (see fitLeads): first what nobody misses, the weather's hours last.
const since = (n, css) => [1, 2, 3, 4].slice(n - 1).map((i) => css.replaceAll('@', `:host([fit="${i}"])`)).join('\n');
export const LEAD_WEATHER = since(1, `
  @ .card.today { padding:10px 14px 9px; }
  @ .card.today .hours { margin-top:4px; padding:5px 0 0; }`) + since(2, `
  @ .card.today .hour .p { display:none; }`) + since(3, `
  @ .card.today .temp { font-size:2.1em; }`) + since(4, `
  @ .card.today .hours { display:none; }`);
export const LEAD_SHORTCUTS = since(2, `
  @ button { height:46px; gap:1px; border-radius:15px; }
  @ button ha-icon { --mdc-icon-size:18px; }`);
export const LEAD_COMMUTE = since(1, `
  @ .box:not(.open) .say b, @ .box:not(.open) .say span { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  @ .box:not(.open) .say b { font-size:.88em; }
  @ .box:not(.open) .say span { font-size:.78em; }
  @ .box:not(.open) .top { padding-top:5px; padding-bottom:5px; }`);
export const LEAD_MEDIA = since(1, `
  @ .title { -webkit-line-clamp:1; font-size:1.1em; }
  @ .progress { margin-top:6px; }`) + since(2, `
  @ .hero { padding-top:8px; padding-bottom:0; }
  @ .browse { padding-bottom:8px; }
  @ .tabbar { margin-bottom:2px; }
  @ .meta { min-height:0; gap:1px; }`) + since(3, `
  @ .art { width:54px; height:54px; }
  @ .controls .play { height:40px; }
  @ .controls { margin-top:-2px; }
  @ .pane { min-height:0; }`) + `
  :host([data-keep]) ha-card { height:var(--keep); display:flex; flex-direction:column; }
  :host([data-keep]) .hero { flex:none; }
  :host([data-keep][data-speakers]) .deck, :host([data-keep][data-speakers]) .browse { display:none !important; }
  :host([data-keep][data-speakers]) .speakers { flex:1 1 0; min-height:0; overflow-y:auto; overscroll-behavior:contain; display:flex; flex-direction:column; padding:4px 6px; margin:6px 10px 10px; }
  :host([data-keep]) .speakers .how { order:1; }
  :host([data-keep]) .sp { flex:none; padding:3px 6px; }
  :host([data-keep]) .sp .nm { min-height:26px; }
  :host([data-keep]) .sp .vol, :host([data-keep]) .sp .vol input { height:25px; }
  :host([data-keep]) .browse { flex:1 1 0; min-height:0; overflow-y:auto; overscroll-behavior:contain; }
  :host([data-keep]) .results { max-height:none; overflow:visible; }
  :host([data-keep]) ha-card:has(.search input:not(:placeholder-shown)) .deck { display:none; }
`;
