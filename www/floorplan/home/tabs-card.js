// Tabs: one card with a switch on top (e.g. which TV) and the chosen card under it. The choice is kept.
import { escapeHtml } from './common.js';
import { TABS_PIGMENT } from '../pigment.js';
import { followLook } from '../look.js';

// The tab shown first: the one kept from last time, else `default`, else the first.
export function startTab(tabs, kept, def) {
  const ok = (i) => Number.isInteger(i) && i >= 0 && i < tabs.length;
  const k = Number(kept);
  if (kept != null && kept !== '' && ok(k)) return k;
  const d = tabs.findIndex((t) => t.name === def);
  return d >= 0 ? d : 0;
}

// A card from its config: Home Assistant's own helper when there is one, else the element directly.
async function makeCard(conf) {
  if (window.loadCardHelpers) {
    const helpers = await window.loadCardHelpers();
    return helpers.createCardElement(conf);
  }
  const tag = String(conf.type || '').startsWith('custom:') ? conf.type.slice(7) : `hui-${conf.type}-card`;
  await customElements.whenDefined(tag);
  const el = document.createElement(tag);
  el.setConfig(conf);
  return el;
}

const STYLE = `
  :host { display:block; }
  .switch { display:flex; gap:4px; padding:4px; margin: 0 auto 12px; width:max-content; max-width:100%; box-sizing:border-box; border-radius:999px;
            background: var(--ha-card-background, rgba(127,127,127,.12)); border: 1px solid var(--ha-card-border-color, rgba(127,127,127,.15));
            -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); overflow-x:auto; scrollbar-width:none; }
  .switch::-webkit-scrollbar { display:none; }
  button { font:inherit; font-size:14px; font-weight:600; color: var(--secondary-text-color, #8b93ad); background:none; border:0; cursor:pointer;
           display:flex; align-items:center; gap:6px; height:38px; padding:0 16px 0 12px; border-radius:999px; white-space:nowrap; flex:none;
           transition: background .15s, color .15s; }
  button:hover { color: var(--primary-text-color, #fff); }
  button.on { color: var(--home-accent-text, var(--primary-color, #7f8fff)); background: color-mix(in srgb, var(--home-accent, var(--primary-color, #7f8fff)) 18%, transparent); }
  ha-icon { --mdc-icon-size:20px; display:inline-flex; }
  .msg { color: var(--secondary-text-color); padding: 16px; text-align:center; }
` + TABS_PIGMENT;

if (typeof HTMLElement !== 'undefined' && !customElements.get('home-tabs-card')) {
  class HomeTabsCard extends HTMLElement {
    static getStubConfig() {
      return { tabs: [{ name: 'Salon', icon: 'mdi:television', card: { type: 'markdown', content: 'Pilot salonu' } }] };
    }

    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._cards = [];
    }

    setConfig(config) {
      if (!config || !Array.isArray(config.tabs) || !config.tabs.length) throw new Error('Podaj zakładki w `tabs`');
      if (config.tabs.some((t) => !t || !t.card)) throw new Error('Każda zakładka potrzebuje `card`');
      this._config = config;
      this._cards = [];
      const key = `home-tabs:${config.id || config.tabs.map((t) => t.name).join('|')}`;
      this._key = key;
      let kept = null;
      try { kept = localStorage.getItem(key); } catch (e) { /* private mode */ }
      this._tab = startTab(config.tabs, kept, config.default);
      this._render();
    }

    set hass(hass) {
      followLook(this, hass);
      this._hass = hass;
      for (const c of this._cards) if (c) c.hass = hass;
    }

    getCardSize() {
      return 8;
    }

    getGridOptions() {
      return { columns: 'full', rows: 'auto' };
    }

    _render() {
      const tabs = this._config.tabs;
      this.shadowRoot.innerHTML = `<style>${STYLE}</style>
        <div class="switch" role="tablist">${tabs.map((t, i) => `<button role="tab" data-i="${i}">
          ${t.icon ? `<ha-icon icon="${escapeHtml(t.icon)}"></ha-icon>` : ''}${escapeHtml(t.name || `Karta ${i + 1}`)}</button>`).join('')}</div>
        <div class="body"></div>`;
      this.shadowRoot.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => this._show(Number(b.dataset.i))));
      this._show(this._tab);
    }

    async _show(i) {
      this._tab = i;
      try { localStorage.setItem(this._key, String(i)); } catch (e) { /* private mode */ }
      this.shadowRoot.querySelectorAll('button').forEach((b) => {
        const on = Number(b.dataset.i) === i;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', String(on));
      });
      const body = this.shadowRoot.querySelector('.body');
      // Each card is made once and kept: switching back is instant and keeps its state.
      if (!this._cards[i]) {
        try {
          this._cards[i] = await makeCard(this._config.tabs[i].card);
        } catch (err) {
          const msg = document.createElement('div');
          msg.className = 'msg';
          msg.textContent = `Nie udało się utworzyć karty: ${(err && err.message) || err}`;
          this._cards[i] = msg;
        }
        if (this._hass) this._cards[i].hass = this._hass;
      }
      if (this._tab === i) body.replaceChildren(this._cards[i]);
    }
  }
  customElements.define('home-tabs-card', HomeTabsCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'home-tabs-card', name: 'Home – zakładki', description: 'Przełącznik na górze (np. wybór telewizora) i wybrana karta pod nim' });
}
