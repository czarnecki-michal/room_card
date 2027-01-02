// Dock: a floating bar at the bottom of the screen that switches between the dashboard's main views.
import { TILE, escapeHtml, navigate } from './common.js';
import { keepPlace } from './stay.js';
import { DOCK_PIGMENT } from '../pigment.js';
import { startPages } from './pages.js';
import { followLook } from '../look.js';

// The view an item points at is open when the last part of the address is its path.
export function activeIndex(items, pathname) {
  const parts = String(pathname || '').replace(/\/+$/, '').split('/');
  const last = parts[parts.length - 1];
  return items.findIndex((it) => String(it.path || '').replace(/^\.?\/+|\/+$/g, '').split('/').pop() === last);
}

// Where a tap goes: a full address stays as it is; a bare view path replaces the last part of the
// current address, so the dock works on any dashboard (/lovelace/…, /dashboard-dom/…).
export function targetPath(path, pathname) {
  const p = String(path || '');
  if (p.startsWith('/')) return p;
  const base = String(pathname || '/').replace(/\/+$/, '').split('/').slice(0, -1).join('/');
  return `${base}/${p.replace(/^\.?\/+/, '')}`;
}

// Finds an element through open shadow roots (Home Assistant's own elements live several levels down).
export function deepQuery(root, selector, depth = 8) {
  if (!root || depth < 0) return null;
  // An element's own shadow root first (home-assistant keeps everything in it).
  if (root.shadowRoot) {
    const inside = deepQuery(root.shadowRoot, selector, depth - 1);
    if (inside) return inside;
  }
  const hit = root.querySelector && root.querySelector(selector);
  if (hit) return hit;
  const all = root.querySelectorAll ? root.querySelectorAll('*') : [];
  for (const el of all) {
    if (el.shadowRoot) {
      const found = deepQuery(el.shadowRoot, selector, depth - 1);
      if (found) return found;
    }
  }
  return null;
}

// Home Assistant's top bar with the view tabs: hidden while a dock with hide_header is on screen,
// shown again in edit mode (its toolbar saves the dashboard).
const HIDE_ID = 'home-dock-hide-header';
const HIDE_CSS = `:host { --header-height: 0px !important; }
  .header, .toolbar, app-header, ha-top-app-bar-fixed .mdc-top-app-bar { display: none !important; }
  #view, hui-view-container { padding-top: env(safe-area-inset-top, 0px) !important; }`;
let docksOnScreen = 0;
function huiRoot() {
  return deepQuery(document.querySelector('home-assistant') || document, 'hui-root');
}
export function setHeaderHidden(hide) {
  const root = huiRoot();
  const sr = root && root.shadowRoot;
  if (!sr) return false;
  const editing = !!(root.lovelace && root.lovelace.editMode);
  const want = hide && !editing;
  const style = sr.getElementById(HIDE_ID);
  if (want && !style) {
    const el = document.createElement('style');
    el.id = HIDE_ID;
    el.textContent = HIDE_CSS;
    sr.appendChild(el);
  } else if (!want && style) style.remove();
  return true;
}

const STYLE = `
  :host { display:block; }
  /* room at the end of the view so the bar never covers the last card */
  .spacer { height: calc(84px + env(safe-area-inset-bottom, 0px)); }
  nav { ${TILE} position:fixed; z-index:5; left:50%; transform:translateX(-50%); bottom: calc(14px + env(safe-area-inset-bottom, 0px) + var(--lift, 0px));
        display:flex; gap:4px; padding:6px; border-radius:24px; max-width: calc(100vw - 24px); box-sizing:border-box;
        background: var(--home-dock-background, color-mix(in srgb, var(--card-background-color, #1c2030) 96%, transparent)); }
  button { font:inherit; color: var(--secondary-text-color, #8b93ad); background:none; border:0; cursor:pointer;
           display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; min-width:64px; height:52px; padding:0 10px;
           border-radius:18px; transition: background .15s, color .15s; -webkit-tap-highlight-color: transparent; }
  button:hover { color: var(--primary-text-color, #fff); background: rgba(127,127,127,.1); }
  button.on { color: var(--home-accent-text, var(--primary-color, #7f8fff)); background: color-mix(in srgb, var(--home-accent, var(--primary-color, #7f8fff)) 18%, transparent); }
  ha-icon { --mdc-icon-size:22px; display:inline-flex; }
  span { font-size:11px; font-weight:600; letter-spacing:.01em; white-space:nowrap; }
  /* phone: the buttons share the width, however many there are */
  @media (max-width: 480px) { nav { left:12px; right:12px; max-width:none; transform:none; gap:2px; } nav button { flex:1 1 0; min-width:0; padding:0 2px; } nav span { max-width:100%; overflow:hidden; text-overflow:ellipsis; } }
  /* a phone on its side: icons only, so the low screen is left to the cards */
  @media (orientation: landscape) and (max-height: 480px) {
    .spacer { height:60px; }
    nav { bottom: calc(8px + env(safe-area-inset-bottom, 0px) / 2 + var(--lift, 0px)); padding:4px; border-radius:20px; }
    nav button { height:40px; min-width:54px; border-radius:16px; }
    nav button span { display:none; }
    .menu { bottom: calc(62px + env(safe-area-inset-bottom, 0px) / 2) !important; max-height: calc(100vh - 80px); overflow-y:auto; }
    .menu button { flex:none; }
  }
  .menu { ${TILE} position:fixed; z-index:6; right: max(12px, calc(50vw - 260px)); bottom: calc(86px + env(safe-area-inset-bottom, 0px));
          min-width:200px; padding:6px; border-radius:18px; display:none; flex-direction:column; gap:2px;
          background: var(--home-dock-background, color-mix(in srgb, var(--card-background-color, #1c2030) 94%, transparent)); }
  .menu.open { display:flex; }
  .menu button { flex-direction:row; justify-content:flex-start; gap:12px; height:44px; min-width:0; padding:0 14px; border-radius:12px; }
  .menu button span { font-size:14px; font-weight:500; }
  .menu hr { border:0; border-top:1px solid var(--divider-color, rgba(127,127,127,.2)); margin:4px 6px; }
` + DOCK_PIGMENT;

if (typeof HTMLElement !== 'undefined' && !customElements.get('home-dock-card')) {
  class HomeDockCard extends HTMLElement {
    static getStubConfig() {
      return { items: [{ name: 'Dom', icon: 'mdi:home-variant-outline', path: 'home' }] };
    }

    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._onLocation = () => this._mark();
      this._onTurn = () => {
        (this._turns || []).forEach(clearTimeout);
        this._turns = [0, 350, 1000].map((ms) => setTimeout(() => this._settle(), ms));
      };
    }

    setConfig(config) {
      if (!config || !Array.isArray(config.items) || !config.items.length) throw new Error('Podaj pozycje docka w `items`');
      this._config = config;
      this._render();
      if (this.isConnected) this._pages();
    }

    // After a phone is turned, Safari may keep a fixed bar where the old screen ended: it is laid out anew and, if its
    // end is still out of sight, lifted by as much. (A keyboard hides far more than a dock; that is left alone.)
    _settle() {
      const nav = this.shadowRoot.querySelector('nav');
      if (!nav || !this.isConnected) return;
      nav.style.display = 'none';
      void nav.offsetHeight;
      nav.style.display = '';
      const page = document.scrollingElement;
      if (page && page.scrollLeft) page.scrollLeft = 0;
      const vv = window.visualViewport;
      if (!vv || Math.abs(vv.scale - 1) > 0.01) return;
      const lift = parseFloat(nav.style.getPropertyValue('--lift')) || 0;
      const over = Math.round(nav.getBoundingClientRect().bottom + lift - (vv.offsetTop + vv.height) + 8);
      if (over > 8 && over < 150) nav.style.setProperty('--lift', `${over}px`);
      else nav.style.removeProperty('--lift');
    }

    // `room_pages: true`: on a phone every room is a screen of its own.
    _pages() {
      if (this._stopPages) this._stopPages();
      this._stopPages = this._config && this._config.room_pages ? startPages(() => {
        const root = huiRoot();
        return !!(root && root.lovelace && root.lovelace.editMode);
      }) : null;
    }

    set hass(hass) {
      followLook(this, hass);
      this._hass = hass;
    }

    getCardSize() {
      return 1;
    }

    getGridOptions() {
      return { columns: 'full', rows: 'auto' };
    }

    connectedCallback() {
      window.addEventListener('location-changed', this._onLocation);
      window.addEventListener('popstate', this._onLocation);
      keepPlace();
      window.addEventListener('resize', this._onTurn);
      window.addEventListener('orientationchange', this._onTurn);
      if (this._onOutside) document.addEventListener('click', this._onOutside);
      this._mark();
      docksOnScreen += 1;
      this._pages();
      // Full-height cards (the 3D plan) leave this much for the dock.
      document.documentElement.style.setProperty('--home-dock-space', '84px');
      if (this._config && this._config.hide_header) {
        // HA builds its tree lazily and toggles edit mode: check now and then (cheap).
        setHeaderHidden(true);
        clearInterval(this._hideTimer);
        this._hideTimer = setInterval(() => setHeaderHidden(true), 1000);
      }
    }

    disconnectedCallback() {
      window.removeEventListener('location-changed', this._onLocation);
      window.removeEventListener('popstate', this._onLocation);
      window.removeEventListener('resize', this._onTurn);
      window.removeEventListener('orientationchange', this._onTurn);
      (this._turns || []).forEach(clearTimeout);
      if (this._onOutside) document.removeEventListener('click', this._onOutside);
      clearInterval(this._hideTimer);
      if (this._stopPages) this._stopPages();
      this._stopPages = null;
      docksOnScreen = Math.max(0, docksOnScreen - 1);
      // Another view's dock usually takes over at once; with none left, the top bar comes back.
      setTimeout(() => { if (docksOnScreen) return; setHeaderHidden(false); document.documentElement.style.removeProperty('--home-dock-space'); }, 400);
    }

    _render() {
      const c = this._config;
      const items = c.items;
      const more = c.more || [];
      const hasMenu = more.length || c.hide_header;
      const btn = (it, i, attr = 'data-i') => `<button ${attr}="${i}" title="${escapeHtml(it.name || '')}">
          <ha-icon icon="${escapeHtml(it.icon || 'mdi:circle-outline')}"></ha-icon>${it.name ? `<span>${escapeHtml(it.name)}</span>` : ''}</button>`;
      this.shadowRoot.innerHTML = `<style>${STYLE}</style><div class="spacer"></div>
        <nav aria-label="Widoki">${items.map((it, i) => btn(it, i)).join('')}
          ${hasMenu ? `<button class="more" aria-haspopup="menu" aria-expanded="false" title="Więcej"><ha-icon icon="mdi:dots-horizontal"></ha-icon><span>${escapeHtml(c.more_label || 'Więcej')}</span></button>` : ''}</nav>
        ${hasMenu ? `<div class="menu" role="menu">${more.map((it, i) => btn(it, i, 'data-m')).join('')}
          ${more.length ? '<hr>' : ''}
          <button data-act="edit"><ha-icon icon="mdi:pencil-outline"></ha-icon><span>Edytuj dashboard</span></button>
          <button data-act="sidebar"><ha-icon icon="mdi:menu"></ha-icon><span>Menu Home Assistant</span></button></div>` : ''}`;
      const go = (it) => { if (it.navigation_path || it.path) navigate(targetPath(it.navigation_path || it.path, location.pathname)); };
      const menu = this.shadowRoot.querySelector('.menu');
      const moreBtn = this.shadowRoot.querySelector('.more');
      const close = () => { if (menu) { menu.classList.remove('open'); moreBtn.setAttribute('aria-expanded', 'false'); } };
      this.shadowRoot.querySelectorAll('nav button[data-i]').forEach((b) => b.addEventListener('click', () => {
        close();
        go(items[Number(b.dataset.i)]);
        this._mark();
      }));
      if (menu) {
        moreBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          const open = !menu.classList.contains('open');
          menu.classList.toggle('open', open);
          moreBtn.setAttribute('aria-expanded', String(open));
        });
        menu.querySelectorAll('button[data-m]').forEach((b) => b.addEventListener('click', () => { close(); go(more[Number(b.dataset.m)]); this._mark(); }));
        menu.querySelector('[data-act="edit"]').addEventListener('click', () => {
          close();
          const root = huiRoot();
          if (root && root.lovelace && root.lovelace.setEditMode) {
            root.lovelace.setEditMode(true);
            setHeaderHidden(false);
          }
        });
        menu.querySelector('[data-act="sidebar"]').addEventListener('click', () => {
          close();
          this.dispatchEvent(new CustomEvent('hass-toggle-menu', { bubbles: true, composed: true }));
        });
        if (this._onOutside) document.removeEventListener('click', this._onOutside);
        this._onOutside = close;
        if (this.isConnected) document.addEventListener('click', close);
      }
      this._mark();
    }

    _mark() {
      if (!this._config) return;
      const i = activeIndex(this._config.items, location.pathname);
      const inMore = activeIndex(this._config.more || [], location.pathname) >= 0;
      const moreBtn = this.shadowRoot.querySelector('.more');
      if (moreBtn) moreBtn.classList.toggle('on', inMore);
      this.shadowRoot.querySelectorAll('nav button[data-i]').forEach((b) => {
        const on = Number(b.dataset.i) === i;
        b.classList.toggle('on', on);
        if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      });
    }
  }
  customElements.define('home-dock-card', HomeDockCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'home-dock-card', name: 'Home – dock', description: 'Pływający pasek na dole ekranu do przełączania widoków' });
}
