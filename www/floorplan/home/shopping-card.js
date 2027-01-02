// Shopping list as a small shop: shelves with pictures to pick from, what was bought lately, suggestions
// while typing, and the list itself sorted into shelves. Works on any `todo` list of Home Assistant.
import { BASE, TILE, HomeCard, escapeHtml, plural, roomColor } from './common.js';
import { paint } from '../paint.js';
import { keepPlace } from './stay.js';
import { CARD_VERSION } from '../version.js';
import { pigmentOf, SHOPPING_PIGMENT } from '../pigment.js';
import { SHELVES, PRODUCTS, SHEET, SHEET_COLS, RECENT_ICON, shelfOf, norm, recognise, parseItem, formatItem, parseInput, suggest, recent } from './products.js';

const STORE = 'home_shopping';
const LIST = 'home_shopping_list:'; // + the entity: the list as last seen, shown until Home Assistant answers
const DONE = 'completed';
const OPEN = 'needs_action';

// Items of the list with what this card has changed but Home Assistant has not confirmed yet laid over them.
export function merged(server, pending) {
  const out = server.filter((i) => !(pending.get(i.uid) || {}).removed).map((i) => ({ ...i, ...(pending.get(i.uid) || {}).patch }));
  for (const [key, p] of pending) if (p.created && !p.removed) out.push({ uid: key, ...p.patch });
  return out;
}

// What has come true: a change the list already shows is dropped; a new item, once it is on the list, hands over
// the changes made to it meanwhile. Returns the items those are still to be sent for.
export function settle(server, pending) {
  const unsent = [];
  for (const [key, p] of [...pending]) {
    if (p.created) {
      const at = p.sent && server.find((i) => i.summary === p.sent && !p.known.has(i.uid));
      if (!at) continue;
      pending.delete(key);
      clearTimeout(p.timer);
      if (p.removed || Object.entries(p.patch).some(([k, v]) => at[k] !== v)) {
        pending.set(at.uid, { patch: p.patch, removed: p.removed });
        unsent.push(at.uid);
      }
    } else if (!p.timer) {
      const at = server.find((i) => i.uid === key);
      if (!at || (!p.removed && Object.entries(p.patch).every(([k, v]) => at[k] === v))) pending.delete(key);
    }
  }
  return unsent;
}

const STYLE = `${BASE}
  input, button { font-family:inherit; }
  .wrap { container: shopping / inline-size; }
  .wrap[data-view="shop"] .listpage, .wrap[data-view="list"] .shop { display:none; }
  /* the shop: as tall as the screen, the shelves and the goods scroll on their own */
  .shop { display:flex; flex-direction:column; gap:10px; min-height:420px; height: calc(100vh - 104px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
    height: calc(100svh - 104px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)); }
  .bar { flex:none; display:flex; gap:8px; }
  .find { ${TILE} flex:1; min-width:0; display:flex; align-items:center; gap:10px; height:54px; box-sizing:border-box; padding:0 8px 0 16px; border-radius:18px; }
  .find:focus-within { box-shadow:inset 0 0 0 2px var(--h-accent); }
  .find input { flex:1; min-width:0; height:100%; border:0; outline:0; background:none; color:inherit; font-size:max(16px, 1em); font-weight:500; text-overflow:ellipsis; }
  .find input::placeholder { color: var(--h-muted); opacity:1; font-weight:400; }
  .find input::-webkit-search-cancel-button { display:none; }
  .find button { height:38px; border-radius:12px; padding:0 14px; font-size:.84em; font-weight:700; background: var(--h-accent); color: var(--h-on-accent); }
  .tolist { flex:none; display:flex; align-items:center; gap:8px; height:54px; padding:0 8px 0 14px; border-radius:18px; font-size:.9em; font-weight:700; background: var(--h-accent); color: var(--h-on-accent); transition: transform .12s; }
  .tolist:active { transform:scale(.96); }
  .tolist ha-icon { --mdc-icon-size:21px; }
  .tolist span { min-width:30px; height:38px; box-sizing:border-box; padding:0 8px; border-radius:12px; line-height:38px; text-align:center; background: rgba(0,0,0,.16); }
  .body { flex:1; min-height:0; display:flex; gap:10px; }
  .rail, .goods { overflow-y:auto; overscroll-behavior:contain; scrollbar-width:none; }
  .rail::-webkit-scrollbar, .goods::-webkit-scrollbar { display:none; }
  .rail { ${TILE} flex:none; width:84px; box-sizing:border-box; display:flex; flex-direction:column; gap:2px; padding:6px; border-radius:22px; }
  .rail button { position:relative; flex:none; min-height:66px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:4px; padding:6px 2px; border-radius:16px; font-size:.64em; line-height:1.1; font-weight:600; text-align:center; color: var(--h-muted); }
  .rail button > span:not(.pic) { max-width:100%; overflow-wrap:anywhere; }
  .rail .pic { --s:32px; }
  .rail button[aria-pressed="true"] { background: var(--tint); color:#101715; }
  .rail i { position:absolute; top:4px; right:8px; min-width:18px; height:18px; box-sizing:border-box; padding:0 4px; border-radius:9px; font-style:normal; font-size:1em; line-height:18px; font-weight:700; background: var(--h-accent); color: var(--h-on-accent); }
  .side { ${TILE} flex:1; min-width:0; box-sizing:border-box; display:flex; flex-direction:column; border-radius:22px; overflow:hidden; }
  .side h2 { flex:none; display:flex; align-items:baseline; justify-content:space-between; gap:8px; margin:0; padding:14px 16px 10px; font-size:1.1em; font-weight:650; letter-spacing:-.015em; }
  .side h2 span { flex:none; font-size:.68em; font-weight:500; letter-spacing:0; color: var(--h-muted); }
  .goods { flex:1; min-height:0; display:grid; grid-template-columns:repeat(auto-fill, minmax(78px, 1fr)); grid-auto-rows:max-content; gap:8px; padding:0 10px 12px; }
  .good { position:relative; height:112px; border-radius:18px; background: var(--home-tile, rgba(127,127,127,.1)); transition: background-color .15s, transform .12s; }
  .good:has(.add:active) { transform:scale(.95); }
  .good .add { width:100%; height:100%; box-sizing:border-box; display:flex; flex-direction:column; align-items:center; gap:5px; padding:14px 5px 6px; border-radius:18px; }
  .good .pic { --s:48px; }
  .good b { max-width:100%; font-size:.72em; line-height:1.15; font-weight:600; text-align:center; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; overflow-wrap:break-word; hyphens:auto; }
  .good .n { position:absolute; top:5px; right:5px; min-width:22px; height:22px; box-sizing:border-box; padding:0 5px; border-radius:11px; font-size:.7em; line-height:22px; font-weight:700; text-align:center; color: var(--h-muted); background: rgba(127,127,127,.18); }
  .good.in { background: var(--tint); color:#101715; }
  .good.in .n { background:#101715; color:#fff; }
  .good.first { box-shadow:inset 0 0 0 2px var(--h-accent); }
  .good .sub { position:absolute; top:0; left:0; width:38px; height:38px; display:flex; align-items:flex-start; justify-content:flex-start; padding:5px; }
  .good .sub ha-icon { --mdc-icon-size:14px; width:22px; height:22px; align-items:center; justify-content:center; border-radius:11px; background: rgba(16,23,21,.14); }
  /* the list: a page of its own */
  .top { display:flex; align-items:center; gap:12px; padding:2px 4px 0; }
  .top > div:not(.ring) { flex:1; min-width:0; }
  .back { flex:none; width:46px; height:46px; border-radius:16px; display:flex; align-items:center; justify-content:center; background: var(--ha-card-background, var(--card-background-color, rgba(127,127,127,.12))); }
  h1 { margin:0; font-size:1.6em; line-height:1.05; letter-spacing:-.03em; font-weight:700; }
  .top small { display:block; margin-top:4px; font-size:.82em; color: var(--h-muted); }
  .ring { flex:none; width:52px; height:52px; border-radius:50%; display:flex; align-items:center; justify-content:center; font-size:.76em; font-weight:700;
    background: radial-gradient(closest-side, var(--ring-in, var(--card-background-color, #fff)) 79%, transparent 80%), conic-gradient(var(--h-accent) calc(var(--p) * 1%), rgba(127,127,127,.22) 0); }
  .more { display:flex; align-items:center; justify-content:center; gap:8px; width:100%; height:52px; margin-top:0; border-radius:18px; font-size:.9em; font-weight:600; background: var(--home-tile, rgba(127,127,127,.12)); }
  /* a wide screen shows both */
  @container shopping (min-width: 860px) {
    .both { display:grid; grid-template-columns:minmax(0,1fr) 400px; gap:22px; align-items:start; }
    .both > .shop.shop { display:flex; } .both > .listpage.listpage { display:block; }
    .tolist, .back, .more { display:none !important; }
    .rail { width:104px; } .rail button { font-size:.7em; }
    .goods { grid-template-columns:repeat(auto-fill, minmax(96px, 1fr)); }
  }
  .pic { flex:none; display:block; width:var(--s); height:var(--s); font-size:calc(var(--s) * .8); line-height:var(--s); text-align:center; background-repeat:no-repeat; background-size:calc(var(--s) * ${SHEET_COLS}) auto; position:relative; }
  .pic .corner { width:54%; height:54%; font-size:.54em; line-height:1.3; background-size:${SHEET_COLS * 100}% auto; position:absolute; right:-10%; bottom:-6%; filter: drop-shadow(0 1px 1px rgba(0,0,0,.35)); }
  .list { columns:310px; column-gap:14px; margin-top:14px; }
  .group { ${TILE} break-inside:avoid; margin:0 0 14px; padding:14px 8px 8px; overflow:hidden; }
  .group h2 { display:flex; align-items:center; justify-content:space-between; margin:0; padding:0 8px 8px; font-size:.86em; font-weight:600; color: color-mix(in srgb, var(--c, currentColor) 45%, var(--h-text)); }
  .group h2 span { opacity:.8; font-weight:500; }
  .item { display:flex; align-items:center; gap:4px; min-height:60px; border-radius:16px; }
  .item .tick { flex:1; min-width:0; display:flex; align-items:center; gap:12px; padding:6px; text-align:left; align-self:stretch; border-radius:16px; }
  .item .plate { flex:none; width:48px; height:48px; border-radius:14px; display:flex; align-items:center; justify-content:center; background: var(--plate, rgba(127,127,127,.12)); }
  .item .pic { --s:36px; }
  .item b { min-width:0; font-size:.98em; font-weight:600; line-height:1.2; overflow-wrap:anywhere; }
  .qty { flex:none; display:flex; align-items:center; }
  .qty button { width:38px; height:44px; display:flex; align-items:center; justify-content:center; border-radius:12px; opacity:.85; }
  .qty button:hover { background: rgba(127,127,127,.16); }
  .qty span { min-width:20px; text-align:center; font-weight:700; font-size:.94em; }
  .where { flex:none; height:36px; padding:0 12px; border-radius:12px; font-size:.76em; font-weight:600; background: rgba(127,127,127,.18); }
  .pick { display:flex; flex-wrap:wrap; gap:6px; padding:2px 6px 10px; }
  .pick button { height:38px; display:flex; align-items:center; gap:6px; padding:0 12px 0 8px; border-radius:12px; font-size:.78em; font-weight:600; background: rgba(127,127,127,.16); }
  .pick .pic { --s:22px; }
  .basket h2 button { height:36px; padding:0 12px; margin:-8px -4px -8px 0; border-radius:12px; font-size:.92em; font-weight:600; background: rgba(127,127,127,.16); }
  .basket h2 button.sure { background: var(--h-accent); color: var(--h-on-accent); }
  .basket .item { min-height:48px; }
  .basket .plate { width:36px; height:36px; border-radius:11px; }
  .basket .pic { --s:26px; opacity:.55; }
  .basket b { text-decoration:line-through; font-weight:500; color: var(--h-muted); }
  .basket .tick > ha-icon { margin-left:auto; color: var(--h-accent); }
  .empty { ${TILE} margin-top:14px; padding:30px 20px; text-align:center; }
  .empty .pic { --s:76px; margin:0 auto 10px; }
  .empty b { display:block; font-size:1.1em; }
  .empty small { color: var(--h-muted); font-size:.84em; }
  .toast { position:fixed; z-index:6; left:50%; transform:translateX(-50%); bottom: calc(92px + env(safe-area-inset-bottom, 0px)); display:flex; align-items:center; gap:14px; max-width:calc(100vw - 32px); box-sizing:border-box;
    padding:8px 8px 8px 18px; min-height:52px; border-radius:18px; font-size:.88em; font-weight:500; background: var(--h-text); color: var(--card-background-color, #fff); box-shadow:0 8px 24px rgba(0,0,0,.3); }
  .toast button { height:36px; padding:0 14px; border-radius:12px; font-weight:700; background: rgba(127,127,127,.25); }
  button:focus-visible { outline:2px solid var(--h-accent); outline-offset:1px; }
` + SHOPPING_PIGMENT;

// The pictures come next to the plugin; without them the system's own emoji stand in.
let sheet = null; // null: not asked, false: none, else its address
const waitingForSheet = new Set();
function loadSheet() {
  if (sheet !== null) return;
  sheet = false;
  const base = /\/www\/floorplan\//.test(import.meta.url) ? '../../../dist/' : './';
  const img = new Image();
  // The version in the address: phones keep the file for weeks, and an old sheet has its pictures in other places.
  const src = new URL(`${base}shop-icons.webp?v=${CARD_VERSION}`, import.meta.url).href;
  img.onload = () => {
    if (img.naturalWidth * rows !== img.naturalHeight * SHEET_COLS) return; // not the sheet this card was made for
    sheet = src;
    waitingForSheet.forEach((el) => el._hass && el.update());
  };
  img.src = src;
}
const rows = Math.ceil(SHEET.length / SHEET_COLS);
function picture(icon) {
  const [main, extra] = icon.split('+');
  const i = SHEET.indexOf(main);
  // The corner picture measures itself by the big one.
  const corner = extra ? picture(extra).replace('class="pic"', 'class="pic corner"') : '';
  if (!sheet || i < 0) return `<span class="pic" aria-hidden="true">${main}${corner}</span>`;
  return `<span class="pic" aria-hidden="true" style="background-image:url('${escapeHtml(sheet)}');background-position:${((i % SHEET_COLS) / (SHEET_COLS - 1)) * 100}% ${rows > 1 ? (Math.floor(i / SHEET_COLS) / (rows - 1)) * 100 : 0}%">${corner}</span>`;
}

if (typeof HTMLElement !== 'undefined' && !customElements.get('home-shopping-card')) {
  class HomeShoppingCard extends HomeCard {
    static getStubConfig(hass) {
      return { entity: Object.keys((hass && hass.states) || {}).find((id) => id.startsWith('todo.')) || 'todo.lista_zakupow' };
    }

    constructor() {
      super();
      this._server = [];
      this._pending = new Map();
      this._memory = { items: {}, shelves: {} };
      this._tab = 'recent';
      this._text = '';
      this._view = 'shop';
      this._queue = Promise.resolve();
      this._flushNow = () => {
        if (!document.hidden) return;
        this._flushAll();
        const at = (s) => (this.shadowRoot.querySelector(s) || {}).scrollTop || 0;
        this._scrolled = { '.goods': at('.goods'), '.rail': at('.rail') };
      };
    }

    validate(config) {
      if (!String(config.entity || '').startsWith('todo.')) throw new Error('Podaj listę w polu `entity`, np. todo.lista_zakupow');
    }

    getCardSize() {
      return 12;
    }

    getGridOptions() {
      return { columns: 'full' };
    }

    watched() {
      return [this._config.entity];
    }

    // „zakupki#lista” opens the list at once (the alert about the shopping leads there); the plain address the shop.
    _follow() {
      const view = location.hash === '#lista' ? 'list' : 'shop';
      if (view !== this._view) { this._view = view; if (this._config && this._hass) this.update(); }
    }

    // The view is kept in the address, so it is still there when Home Assistant puts the card back or loads the page anew.
    _show(view) {
      this._view = view;
      const { pathname, search } = location;
      history.replaceState(history.state, '', `${pathname}${search}${view === 'list' ? '#lista' : ''}`);
      this.update();
    }

    connectedCallback() {
      keepPlace();
      // Taken out of the page and put back, the two columns forget how far they were scrolled.
      const scrolled = this._scrolled;
      if (scrolled) {
        requestAnimationFrame(() => {
          for (const [s, top] of Object.entries(scrolled)) { const el = this.shadowRoot.querySelector(s); if (el && !el.scrollTop) el.scrollTop = top; }
        });
      }
      this._onWay ||= () => this._follow();
      window.addEventListener('location-changed', this._onWay);
      window.addEventListener('popstate', this._onWay);
      this._follow();
      waitingForSheet.add(this);
      document.addEventListener('visibilitychange', this._flushNow);
      if (this._hass && this._config) this._subscribe();
    }

    disconnectedCallback() {
      window.removeEventListener('location-changed', this._onWay);
      window.removeEventListener('popstate', this._onWay);
      waitingForSheet.delete(this);
      document.removeEventListener('visibilitychange', this._flushNow);
      this._flushAll();
      this._unsubscribe();
    }

    render() {
      loadSheet();
      if (!this._bound) this._bind();
      this._loadMemory();
      if (!this._loaded) {
        try {
          const kept = JSON.parse(localStorage.getItem(LIST + this._config.entity));
          if (Array.isArray(kept)) { this._server = kept; this._loaded = true; }
        } catch { /* nothing kept */ }
      }
      this.update();
      if (this.isConnected) this._subscribe();
    }

    // --- the list

    _subscribe() {
      const id = this._config.entity;
      const conn = this._hass.connection;
      if (this._subscribed === id && this._conn === conn) return;
      this._unsubscribe();
      this._subscribed = id;
      this._conn = conn;
      const got = (msg) => {
        if (this._subscribed !== id) return;
        this._server = (msg && msg.items) || [];
        this._loaded = true;
        this._error = null;
        try { localStorage.setItem(LIST + id, JSON.stringify(this._server)); } catch { /* private window */ }
        settle(this._server, this._pending).forEach((uid) => this._flush(uid));
        this.update();
      };
      Promise.resolve(conn.subscribeMessage(got, { type: 'todo/item/subscribe', entity_id: id }))
        .then((stop) => { if (this._subscribed === id) this._stop = stop; else stop(); })
        .catch(() => { this._subscribed = null; this._error = 'Nie mogę wczytać listy zakupów'; this.update(); });
    }

    _unsubscribe() {
      if (this._stop) Promise.resolve(this._stop()).catch(() => {});
      this._stop = null;
      this._subscribed = null;
    }

    _items() {
      return merged(this._server, this._pending).map((i) => {
        const { name, qty } = parseItem(i.summary);
        const p = recognise(name);
        const own = this._memory.shelves[norm(name)];
        return { ...i, name, qty, key: norm(name), icon: p && (!own || own === p.shelf) ? p.icon : shelfOf(own).icon, shelf: own || (p ? p.shelf : 'inne') };
      });
    }

    // Shown at once, sent a moment later: three quick taps on a product are one „×3”.
    _change(uid, patch, { removed = false, created = false } = {}) {
      const old = this._pending.get(uid) || { created };
      clearTimeout(old.timer);
      const p = { ...old, removed, patch: { ...old.patch, ...patch }, timer: null };
      if (p.created && !p.sent && removed) this._pending.delete(uid); // it never left
      else {
        p.timer = setTimeout(() => this._flush(uid), 'status' in patch && !created ? 0 : 600);
        this._pending.set(uid, p);
      }
      this.update();
    }

    _flushAll() {
      for (const [uid, p] of this._pending) if (p.timer) { clearTimeout(p.timer); this._flush(uid); }
    }

    _flush(uid) {
      const p = this._pending.get(uid);
      if (!p) return;
      p.timer = null;
      if (p.created && p.sent) return; // on its way; settle() passes the rest on
      const target = { entity_id: this._config.entity };
      const was = this._server.find((i) => i.uid === uid);
      let send;
      if (p.created) {
        p.sent = p.patch.summary;
        p.known = new Set(this._server.map((i) => i.uid));
        send = () => this.call('todo', 'add_item', { item: p.sent }, target);
      } else if (p.removed) send = () => this.call('todo', 'remove_item', { item: [uid] }, target);
      else {
        // After an unconfirmed change the list is behind, so everything is said again.
        const data = { item: uid };
        if (p.patch.summary && (p.busy || !was || was.summary !== p.patch.summary)) data.rename = p.patch.summary;
        if (p.patch.status && (p.busy || !was || was.status !== p.patch.status)) data.status = p.patch.status;
        if (Object.keys(data).length < 2) { this._pending.delete(uid); this.update(); return; }
        send = () => this.call('todo', 'update_item', data, target);
      }
      p.busy = true;
      // One after another. The list itself confirms; if it stays silent, its own state is shown again.
      this._queue = this._queue.then(send).then(() => { setTimeout(() => this._give(p), 8000); }, (e) => {
        this._give(p);
        this._say(`Nie udało się zapisać${e && e.message ? `: ${e.message}` : ''}`);
      });
    }

    _give(p) {
      for (const [uid, now] of this._pending) if (now === p) this._pending.delete(uid);
      this.update();
    }

    add(name, qty = 1) {
      const key = norm(name);
      if (!key) return;
      const at = this._items().find((i) => i.key === key && i.status !== DONE) || this._items().find((i) => i.key === key);
      if (at && at.status !== DONE) this._change(at.uid, { summary: formatItem(at.name, Math.min(99, at.qty + qty)) });
      else if (at) this._change(at.uid, { summary: formatItem(at.name, qty), status: OPEN });
      else this._change(`new:${key}:${Date.now()}`, { summary: formatItem(name, qty), status: OPEN }, { created: true });
      if (!at || at.status === DONE) this._remember(name);
    }

    // --- memory of this home: what was bought, and on which shelf its own products stand

    async _loadMemory() {
      if (this._memoryAsked) return;
      this._memoryAsked = true;
      let local = null;
      try { local = JSON.parse(localStorage.getItem(STORE)); } catch { /* private window */ }
      let saved = null;
      try { saved = (await this._hass.callWS({ type: 'frontend/get_user_data', key: STORE })).value; } catch { /* older Home Assistant */ }
      // What was added while this was loading counts too.
      const take = (m, k) => (m && m[k]) || {};
      const items = { ...take(local, 'items') };
      for (const from of [take(saved, 'items'), this._memory.items]) for (const [k, v] of Object.entries(from)) if (!items[k] || v.t >= items[k].t) items[k] = v;
      this._order = null;
      this._memory = { items, shelves: { ...take(local, 'shelves'), ...take(saved, 'shelves'), ...this._memory.shelves } };
      this.update();
    }

    _remember(name) {
      const key = norm(name);
      const old = this._memory.items[key];
      this._memory.items[key] = { name, n: Math.min(999, ((old && old.n) || 0) + 1), t: Date.now() };
      const all = Object.entries(this._memory.items);
      if (all.length > 200) this._memory.items = Object.fromEntries(all.sort((a, b) => b[1].t - a[1].t).slice(0, 200));
      this._save();
    }

    _save() {
      clearTimeout(this._saving);
      this._saving = setTimeout(() => {
        try { localStorage.setItem(STORE, JSON.stringify(this._memory)); } catch { /* private window */ }
        Promise.resolve(this._hass.callWS({ type: 'frontend/set_user_data', key: STORE, value: this._memory })).catch(() => {});
      }, 800);
    }

    // Everything known to this home: remembered by this user, or ticked off on the shared list.
    _history() {
      const out = { ...this._memory.items };
      for (const i of this._server) {
        const { name } = parseItem(i.summary);
        const key = norm(name);
        if (key && !out[key]) out[key] = { name, n: 1, t: 0 };
      }
      return out;
    }

    // --- drawing

    _say(text, undo) {
      clearTimeout(this._toastTimer);
      this._toast = { text, undo };
      this._toastTimer = setTimeout(() => { this._toast = null; this.update(); }, 5000);
      this.update();
    }

    _goods(items) {
      const on = new Map(items.filter((i) => i.status !== DONE).map((i) => [i.key, i.qty]));
      const typed = this._text.trim();
      const history = this._history();
      let names;
      if (typed) {
        names = parseInput(typed).length > 1 ? [] : suggest(typed, history);
        const own = parseInput(typed)[0];
        if (own && !names.some((n) => norm(n) === norm(own.name))) names.push(own.name);
      } else names = this._tab === 'recent' ? this._recentOnes(history, on)
        : [...new Map([...PRODUCTS.filter((p) => p.shelf === this._tab).map((p) => p.name),
          ...Object.values(history).filter((h) => this._shelf(h.name) === this._tab && !recognise(h.name)).map((h) => h.name)].map((n) => [norm(n), n])).values()];
      this._shown = names;
      return names.map((n, i) => {
        const shelf = this._shelf(n);
        const p = recognise(n);
        const qty = on.get(norm(n));
        const [, tint] = pigmentOf(shelfOf(shelf).color);
        const label = escapeHtml(n);
        return `<div class="good ${qty ? 'in' : ''} ${typed && !i ? 'first' : ''}" style="--tint:${tint}"><button class="add" data-add="${i}" aria-label="${qty ? `${label}, na liście: ${qty}. Dodaj jeszcze` : `Dodaj: ${label}`}">
          ${picture(p ? p.icon : shelfOf(shelf).icon)}<b lang="pl">${label}</b><span class="n">${qty ? (qty > 1 ? qty : '✓') : '+'}</span></button>${qty ? `<button class="sub" data-sub="${i}" aria-label="${qty > 1 ? 'Mniej' : 'Zdejmij z listy'}: ${label}"><ha-icon icon="mdi:minus"></ha-icon></button>` : ''}</div>`;
      }).join('');
    }

    // What is not on the list yet comes first. Put in order when the shelf is opened, so nothing moves under the finger.
    _recentOnes(history, on) {
      if (!this._order || this._orderFor !== this._loaded) {
        const all = recent(history, Date.now(), 60);
        this._order = [...all.filter((n) => !on.has(norm(n))), ...all.filter((n) => on.has(norm(n)))].slice(0, 16);
        this._orderFor = this._loaded;
      }
      return this._order;
    }

    _shelf(name) {
      const p = recognise(name);
      return this._memory.shelves[norm(name)] || (p ? p.shelf : 'inne');
    }

    _item(i) {
      const open = i.status !== DONE;
      const uid = escapeHtml(i.uid);
      const label = escapeHtml(i.name);
      return `<div class="item"><button class="tick" data-tick="${uid}" aria-label="${open ? `Do koszyka: ${label}${i.qty > 1 ? `, ${i.qty}` : ''}` : `Wróć na listę: ${label}`}"><span class="plate">${picture(i.icon)}</span><b>${label}${!open && i.qty > 1 ? ` ×${i.qty}` : ''}</b>${open ? '' : '<ha-icon icon="mdi:check-circle"></ha-icon>'}</button>${
        open ? `${i.shelf === 'inne' ? `<button class="where" data-where="${uid}" aria-expanded="${this._where === i.uid}">Jaka półka?</button>` : ''}<div class="qty"><button data-less="${uid}" aria-label="${i.qty > 1 ? 'Mniej' : 'Usuń'}: ${label}"><ha-icon icon="${i.qty > 1 ? 'mdi:minus' : 'mdi:close'}"></ha-icon></button><span>${i.qty}</span><button data-more="${uid}" aria-label="Więcej: ${label}"><ha-icon icon="mdi:plus"></ha-icon></button></div>` : ''}</div>${
        open && this._where === i.uid && i.shelf === 'inne' ? `<div class="pick">${SHELVES.filter((s) => s.id !== 'inne').map((s) => `<button data-shelf="${s.id}">${picture(s.icon)}${escapeHtml(s.name)}</button>`).join('')}</div>` : ''}`;
    }

    update() {
      if (!this._config) return;
      if (this.isConnected && this._conn && this._hass.connection !== this._conn) this._subscribe();
      const items = this._items();
      const todo = items.filter((i) => i.status !== DONE);
      const done = items.filter((i) => i.status === DONE);
      const tabs = [{ id: 'recent', name: 'Ostatnie', short: 'Ostatnie', color: 'grey', icon: RECENT_ICON }, ...SHELVES.filter((s) => s.id !== 'inne')];
      const tab = tabs.find((t) => t.id === this._tab) || tabs[0];
      const groups = SHELVES.map((s) => ({ s, list: todo.filter((i) => i.shelf === s.id) })).filter((g) => g.list.length);
      const many = (n) => `${n} ${plural(n, 'produkt', 'produkty', 'produktów')}`;
      const sub = this._error || (!this._loaded ? 'Wczytuję…' : todo.length ? `${many(todo.length)} do kupienia` : done.length ? 'Wszystko w koszyku' : 'Lista jest pusta');
      const typed = this._text.trim();
      const goods = this._goods(items);
      paint(this.shadowRoot, `<style>${STYLE}</style><div class="wrap" data-view="${this._view}"><div class="both">
        <section class="shop">
          <div class="bar"><form class="find"><ha-icon icon="mdi:magnify"></ha-icon><input type="search" placeholder="Szukaj lub wpisz" aria-label="Dodaj do listy, np. 2 mleka, chleb" autocomplete="off" autocorrect="off" enterkeyhint="done"><button type="submit" ${typed ? '' : 'hidden style="display:none"'}>Dodaj</button></form>
            <button class="tolist" data-view="list" aria-label="Lista: ${many(todo.length)}"><ha-icon icon="mdi:format-list-checks"></ha-icon>Lista<span>${todo.length}</span></button></div>
          <div class="body"><nav class="rail" aria-label="Działy" ${typed ? 'style="display:none"' : ''}>${tabs.map((s) => {
            const n = s.id === 'recent' ? 0 : todo.filter((i) => i.shelf === s.id).length;
            return `<button data-tab="${s.id}" aria-pressed="${tab === s}" style="--tint:${pigmentOf(s.color)[1]}">${picture(s.icon)}<span>${escapeHtml(s.short)}</span>${n ? `<i aria-label="na liście: ${n}">${n}</i>` : ''}</button>`;
          }).join('')}</nav>
            <div class="side"><h2>${typed ? 'Wyniki' : escapeHtml(tab.name)}<span>${many(this._shown.length)}</span></h2><div class="goods">${goods}</div></div></div>
        </section>
        <section class="listpage">
          <div class="top"><button class="back" data-view="shop" aria-label="Wróć do sklepu"><ha-icon icon="mdi:arrow-left"></ha-icon></button><div><h1>${escapeHtml(this._config.name || 'Lista zakupów')}</h1><small role="status">${escapeHtml(sub)}</small></div>${
            items.length ? `<div class="ring" style="--p:${Math.round((done.length / items.length) * 100)}" aria-label="W koszyku ${done.length} z ${items.length}">${done.length}/${items.length}</div>` : ''}</div>
          <div class="list">${groups.map(({ s, list }) => {
            const [deep, tint] = pigmentOf(s.color);
            return `<section class="group" style="--deep:${deep};--tint:${tint};--c:${roomColor(s.color)}"><h2>${escapeHtml(s.name)}<span>${list.length}</span></h2>${list.map((i) => this._item(i)).join('')}</section>`;
          }).join('')}${done.length ? `<section class="group basket"><h2>W koszyku<button data-clear class="${this._sure ? 'sure' : ''}">${this._sure ? 'Na pewno wyczyścić?' : 'Wyczyść'}</button></h2>${done.map((i) => this._item(i)).join('')}</section>` : ''}</div>
          ${this._loaded && !items.length ? `<div class="empty">${picture('🛒')}<b>Nic nie trzeba kupować</b><small>Wróć do sklepu i dotknij produktu.</small></div>` : '<div hidden></div>'}
          <button class="more" data-view="shop"><ha-icon icon="mdi:plus"></ha-icon>Dodaj produkty</button>
        </section></div></div>
        ${this._toast ? `<div class="toast" role="status"><span>${escapeHtml(this._toast.text)}</span>${this._toast.undo ? '<button data-undo>Cofnij</button>' : ''}</div>` : ''}`);
    }

    _submit() {
      const input = this.shadowRoot.querySelector('.find input');
      const typed = this._text.trim();
      if (!typed) return;
      const list = parseInput(typed);
      // One unfinished word is completed with the first picture („mle” → Mleko); anything else goes in as typed.
      const first = this._shown[0];
      if (list.length === 1 && first && !norm(typed).includes(' ') && norm(first).startsWith(norm(list[0].name))) list[0].name = first;
      input.value = '';
      this._text = '';
      list.forEach((i) => this.add(i.name, i.qty));
      this.update();
    }

    _bind() {
      this._bound = true;
      const root = this.shadowRoot;
      const find = (uid) => this._items().find((i) => i.uid === uid);
      root.addEventListener('input', (e) => {
        if (!e.target.closest('.find')) return;
        this._text = e.target.value;
        this.update();
        root.querySelector('.goods').scrollTop = 0;
      });
      root.addEventListener('submit', (e) => { e.preventDefault(); this._submit(); });
      root.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this._text) { e.target.value = ''; this._text = ''; this.update(); }
        if (e.target.closest('.find')) e.stopPropagation(); // Home Assistant's own shortcuts (e, c, m…)
      });
      root.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b) return;
        const d = b.dataset;
        if (!('clear' in d)) this._sure = false;
        if (d.add) {
          const name = this._shown[Number(d.add)];
          const typed = this._text.trim();
          this.add(name, typed ? parseItem(typed).qty : 1);
          if (typed) { root.querySelector('.find input').value = ''; this._text = ''; }
        } else if (d.sub) {
          const key = norm(this._shown[Number(d.sub)]);
          const i = this._items().find((x) => x.key === key && x.status !== DONE);
          if (i && i.qty > 1) this._change(i.uid, { summary: formatItem(i.name, i.qty - 1) });
          else if (i) this._change(i.uid, {}, { removed: true });
        } else if (d.view) {
          this._show(d.view);
          this.scrollIntoView({ block: 'start' });
          window.scrollTo({ top: 0 });
        } else if (d.tab) {
          this._tab = d.tab;
          this._order = null;
          root.querySelector('.goods').scrollTop = 0;
        } else if (d.tick) {
          const i = find(d.tick);
          if (i) this._change(i.uid, { status: i.status === DONE ? OPEN : DONE });
        } else if (d.more) {
          const i = find(d.more);
          if (i) this._change(i.uid, { summary: formatItem(i.name, Math.min(99, i.qty + 1)) });
        } else if (d.less) {
          const i = find(d.less);
          if (i && i.qty > 1) this._change(i.uid, { summary: formatItem(i.name, i.qty - 1) });
          else if (i) { this._change(i.uid, {}, { removed: true }); this._say(`Usunięto: ${i.name}`, () => this.add(i.name)); }
        } else if (d.where) this._where = this._where === d.where ? null : d.where;
        else if (d.shelf) {
          const i = find(this._where);
          if (i) { this._memory.shelves[i.key] = d.shelf; this._save(); }
          this._where = null;
        } else if ('undo' in d && this._toast) {
          const { undo } = this._toast;
          this._toast = null;
          undo();
        } else if ('clear' in d) {
          if (!this._sure) {
            this._sure = true;
            clearTimeout(this._sureTimer);
            this._sureTimer = setTimeout(() => { this._sure = false; this.update(); }, 4000);
          } else {
            this._sure = false;
            // Only what is seen in the basket now; what is bought stays remembered.
            for (const i of this._items().filter((x) => x.status === DONE)) this._change(i.uid, {}, { removed: true });
          }
        }
        this.update();
      });
    }
  }
  customElements.define('home-shopping-card', HomeShoppingCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'home-shopping-card', name: 'Home – zakupy', description: 'Lista zakupów jak mały sklep: półki z obrazkami, ostatnio kupowane, podpowiedzi i podział na działy' });
}
