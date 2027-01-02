// Back to the same place after the phone's screen was off. Home Assistant takes the whole dashboard out of the page
// after five minutes in the background and puts it back scrolled to the top; iOS may even load the app anew.
const KEY = 'home_place';
const FRESH = 30 * 60000; // how long a place outlives the page itself
const HELD = 800;
const LIMIT = 5000;
let started = false;
let place = null;
let timer = 0;

// Is a remembered place the one being shown now?
export const samePlace = (p, path, now = Date.now(), age = Infinity) => !!p && p.path === path && p.y > 0 && now - p.t <= age;

const give = () => { clearInterval(timer); timer = 0; };

function goBack() {
  give();
  if (!place) return;
  const { y, path } = place;
  const since = Date.now();
  let held = since;
  // The cards come back one by one, so the page is long enough only after a while.
  timer = setInterval(() => {
    const now = Date.now();
    if (location.pathname !== path || now - since > LIMIT) { give(); return; }
    const page = document.scrollingElement;
    if (Math.abs(page.scrollTop - y) <= 2) { if (now - held > HELD) give(); return; }
    held = now;
    if (page.scrollHeight - page.clientHeight >= y - 2) page.scrollTo({ top: y, behavior: 'instant' });
  }, 60);
}

function leave() {
  give();
  place = { path: location.pathname, y: Math.round(document.scrollingElement.scrollTop), t: Date.now() };
  try { localStorage.setItem(KEY, JSON.stringify(place)); } catch { /* private window */ }
}

export function keepPlace() {
  if (started) return;
  started = true;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) leave();
    else if (samePlace(place, location.pathname)) goBack();
  });
  // Whoever touches the screen decides where it goes.
  for (const e of ['touchstart', 'wheel', 'keydown', 'mousedown']) window.addEventListener(e, give, { passive: true, capture: true });
  try { place = JSON.parse(localStorage.getItem(KEY)); } catch { /* nothing kept */ }
  if (samePlace(place, location.pathname, Date.now(), FRESH) && !document.scrollingElement.scrollTop) goBack();
}
