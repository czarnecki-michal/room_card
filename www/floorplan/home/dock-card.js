// Dock: a floating bar at the bottom of the screen that switches between the dashboard's main views.
import { TILE, escapeHtml, navigate } from './common.js';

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

const STYLE = `
  :host { display:block; }
  /* room at the end of the view so the bar never covers the last card */
  .spacer { height: calc(84px + env(safe-area-inset-bottom, 0px)); }
  nav { ${TILE} position:fixed; z-index:5; left:50%; transform:translateX(-50%); bottom: calc(14px + env(safe-area-inset-bottom, 0px));
        display:flex; gap:4px; padding:6px; border-radius:24px; max-width: calc(100vw - 24px); box-sizing:border-box;
        background: var(--home-dock-background, color-mix(in srgb, var(--card-background-color, #1c2030) 88%, transparent)); }
  button { font:inherit; color: var(--secondary-text-color, #8b93ad); background:none; border:0; cursor:pointer;
           display:flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; min-width:64px; height:52px; padding:0 10px;
           border-radius:18px; transition: background .15s, color .15s; -webkit-tap-highlight-color: transparent; }
  button:hover { color: var(--primary-text-color, #fff); background: rgba(127,127,127,.1); }
  button.on { color: var(--home-accent-text, var(--primary-color, #7f8fff)); background: color-mix(in srgb, var(--home-accent, var(--primary-color, #7f8fff)) 18%, transparent); }
  ha-icon { --mdc-icon-size:22px; display:inline-flex; }
  span { font-size:11px; font-weight:600; letter-spacing:.01em; white-space:nowrap; }
  @media (max-width: 380px) { button { min-width:54px; padding:0 6px; } }
`;

if (typeof HTMLElement !== 'undefined' && !customElements.get('home-dock-card')) {
  class HomeDockCard extends HTMLElement {
    static getStubConfig() {
      return { items: [{ name: 'Dom', icon: 'mdi:home-variant-outline', path: 'home' }] };
    }

    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._onLocation = () => this._mark();
    }

    setConfig(config) {
      if (!config || !Array.isArray(config.items) || !config.items.length) throw new Error('Podaj pozycje docka w `items`');
      this._config = config;
      this._render();
    }

    set hass(hass) {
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
      this._mark();
    }

    disconnectedCallback() {
      window.removeEventListener('location-changed', this._onLocation);
      window.removeEventListener('popstate', this._onLocation);
    }

    _render() {
      const items = this._config.items;
      this.shadowRoot.innerHTML = `<style>${STYLE}</style><div class="spacer"></div>
        <nav aria-label="Widoki">${items.map((it, i) => `<button data-i="${i}" title="${escapeHtml(it.name || '')}">
          <ha-icon icon="${escapeHtml(it.icon || 'mdi:circle-outline')}"></ha-icon>${it.name ? `<span>${escapeHtml(it.name)}</span>` : ''}</button>`).join('')}</nav>`;
      this.shadowRoot.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
        const it = items[Number(b.dataset.i)];
        if (it.navigation_path || it.path) navigate(targetPath(it.navigation_path || it.path, location.pathname));
        this._mark();
      }));
      this._mark();
    }

    _mark() {
      if (!this._config) return;
      const i = activeIndex(this._config.items, location.pathname);
      this.shadowRoot.querySelectorAll('button').forEach((b) => {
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
