// floorplan-card: interactive apartment plan for Home Assistant.
// Install: copy this folder to /config/www/floorplan and add
// /local/floorplan/floorplan-card.js as a "JavaScript module" dashboard resource.
import { renderPlanSvg, viewBox, toPercent, escapeHtml } from './plan-render.js';
import { moduleFor } from './modules/registry.js';
import './modules/speaker.js';

const HOLD_MS = 500;

const CARD_STYLE = `
  :host { display:block; }
  ha-card { overflow:hidden; background: var(--ha-card-background, #1b2027); border-radius: var(--ha-card-border-radius, 12px); }
  .stage { position:relative; width:100%; }
  svg.plan { display:block; width:100%; height:auto; background:#1b2027; }
  .room { fill:#232a33; stroke:#2c343f; stroke-width:2; transition: fill .4s ease; }
  .furniture { fill:rgba(255,255,255,.025); stroke:rgba(255,255,255,.12); stroke-width:1.5; }
  .wall { fill:none; stroke:#c9d1d9; stroke-linecap:square; }
  .window { stroke:#7fb2e5; stroke-width:6; stroke-linecap:butt; }
  .door { stroke:#1b2027; stroke-width:9; }
  .room-label { fill:rgba(255,255,255,.55); font: 500 26px system-ui, sans-serif; text-anchor:middle;
                dominant-baseline:middle; pointer-events:none; letter-spacing:.5px; }
  .badge { position:absolute; transform:translate(-50%,-50%); width:38px; height:38px; border-radius:50%;
           border:1px solid rgba(255,255,255,.14); background:rgba(32,39,48,.88); color:#aab4c0; padding:0;
           display:flex; align-items:center; justify-content:center; cursor:pointer;
           box-shadow:0 2px 8px rgba(0,0,0,.45); backdrop-filter: blur(4px); -webkit-tap-highlight-color: transparent;
           transition: background .2s ease, color .2s ease, transform .15s ease; touch-action: manipulation; }
  .badge:hover { transform:translate(-50%,-50%) scale(1.08); }
  .badge ha-icon { --mdc-icon-size:20px; pointer-events:none; }
  .badge.active { background: var(--primary-color, #4fa3ff); color:#fff; border-color: transparent; }
  .badge.unavailable { opacity:.45; filter:grayscale(1); }
  .badge.pulse::after { content:''; position:absolute; inset:-1px; border-radius:50%;
                        border:2px solid var(--primary-color, #4fa3ff); animation: fp-pulse 1.8s ease-out infinite; }
  @keyframes fp-pulse { from { transform:scale(1); opacity:.9; } to { transform:scale(1.9); opacity:0; } }
  .empty { padding:24px 16px; text-align:center; color: var(--secondary-text-color, #9aa4b1); }
  .error { padding:16px; color: var(--error-color, #ff6b6b); }
  .debug { position:absolute; left:8px; bottom:8px; padding:4px 10px; border-radius:8px; font:12px monospace;
           background:rgba(0,0,0,.7); color:#ffd166; pointer-events:none; }
`;

const POPUP_STYLE = `
  .fp-overlay { position:fixed; inset:0; z-index:9999; display:flex; align-items:center; justify-content:center;
                background:rgba(0,0,0,.55); backdrop-filter: blur(3px); animation: fp-fade .15s ease; }
  .fp-dialog { position:relative; width:min(560px, calc(100vw - 32px)); max-height:85vh; overflow:auto;
               box-sizing:border-box; padding:20px; border-radius:24px;
               background: var(--card-background-color, #1f252d); box-shadow: 0 20px 60px rgba(0,0,0,.5);
               animation: fp-rise .18s ease; }
  .fp-close { position:absolute; top:12px; right:12px; width:36px; height:36px; border-radius:50%; border:0;
              background:rgba(255,255,255,.06); color: var(--primary-text-color, #e6e9ee); cursor:pointer;
              display:flex; align-items:center; justify-content:center; }
  @media (max-width: 600px) {
    .fp-overlay { align-items:stretch; }
    .fp-dialog { width:100vw; max-height:none; height:100%; border-radius:0; }
  }
  @keyframes fp-fade { from { opacity:0; } }
  @keyframes fp-rise { from { transform: translateY(12px); opacity:0; } }
`;

class FloorplanCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._badges = new Map();
    this._popup = null;
  }

  static async getConfigElement() {
    await import('./floorplan-card-editor.js');
    return document.createElement('floorplan-card-editor');
  }

  static getStubConfig() {
    return { entities: [] };
  }

  setConfig(config) {
    if (!config) throw new Error('floorplan-card: brak konfiguracji');
    const entities = config.entities === undefined ? [] : config.entities;
    if (!Array.isArray(entities)) throw new Error('floorplan-card: "entities" musi być listą');
    entities.forEach((e, i) => {
      if (!e || !e.entity || typeof e.x !== 'number' || typeof e.y !== 'number') {
        throw new Error(`floorplan-card: encja #${i + 1} wymaga pól "entity", "x" i "y"`);
      }
    });
    const prev = this._config;
    this._config = { ...config, entities };
    this.maEntryId = config.ma_config_entry_id || null;
    const source = config.plan_data || config.plan || null;
    const prevSource = prev ? prev.plan_data || prev.plan || null : undefined;
    if (this._plan && source === prevSource) {
      this._render();
      return;
    }
    this._plan = null;
    this._load();
  }

  set hass(hass) {
    this._hass = hass;
    this._updateBadges();
    if (this._popup) this._popup.content.hass = hass;
  }

  get hass() {
    return this._hass;
  }

  getCardSize() {
    return 6;
  }

  async _load() {
    const config = this._config;
    this.shadowRoot.innerHTML = `<style>${CARD_STYLE}</style><ha-card><div class="stage"></div></ha-card>`;
    const card = this.shadowRoot.querySelector('ha-card');
    if (config.plan_data) {
      this._plan = config.plan_data;
      this._render();
      return;
    }
    if (!config.plan) {
      card.innerHTML = '<div class="empty">Wczytaj plan w edytorze karty (plik .sh3d z Sweet Home 3D).</div>';
      return;
    }
    const url = config.plan;
    let plan;
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      plan = await res.json();
    } catch (err) {
      if (this._config !== config) return;
      card.innerHTML = `<div class="error">Nie udało się wczytać planu: ${escapeHtml(url)} (${escapeHtml(err.message)})</div>`;
      return;
    }
    if (this._config.plan !== url || this._config.plan_data) return; // config changed meanwhile
    this._plan = plan;
    this._render();
  }

  _render() {
    const stage = this.shadowRoot.querySelector('.stage');
    stage.innerHTML = renderPlanSvg(this._plan);
    const vb = viewBox(this._plan);
    this._badges.clear();
    for (const conf of this._config.entities) {
      const btn = document.createElement('button');
      btn.className = 'badge';
      btn.dataset.entity = conf.entity;
      const { left, top } = toPercent(vb, conf.x, conf.y);
      btn.style.left = `${left}%`;
      btn.style.top = `${top}%`;
      btn.innerHTML = '<ha-icon></ha-icon>';
      this._bindTap(btn, conf);
      stage.appendChild(btn);
      this._badges.set(conf.entity, { btn, conf });
    }
    if (this._config.debug) this._bindDebug(stage);
    this._updateBadges();
  }

  _updateBadges() {
    if (!this._hass) return;
    for (const { btn, conf } of this._badges.values()) {
      const stateObj = this._hass.states[conf.entity];
      const b = moduleFor(conf).badge(stateObj, conf);
      const icon = btn.firstChild;
      if (icon.getAttribute('icon') !== b.icon) icon.setAttribute('icon', b.icon);
      btn.classList.toggle('active', !!b.active);
      btn.classList.toggle('pulse', !!b.pulse);
      btn.classList.toggle('unavailable', !!b.unavailable);
      const name = conf.name || (stateObj && stateObj.attributes.friendly_name) || conf.entity;
      btn.title = stateObj ? `${name}: ${stateObj.state}` : `${conf.entity}: nie znaleziono`;
    }
  }

  _bindTap(btn, conf) {
    let timer = null;
    let held = false;
    const cancel = () => clearTimeout(timer);
    btn.addEventListener('pointerdown', () => {
      held = false;
      timer = setTimeout(() => {
        held = true;
        this.fireMoreInfo(conf.entity);
      }, HOLD_MS);
    });
    btn.addEventListener('pointerup', cancel);
    btn.addEventListener('pointerleave', cancel);
    btn.addEventListener('pointercancel', cancel);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (held) return;
      if (!this._hass) return;
      const stateObj = this._hass.states[conf.entity];
      if (!stateObj) return this.fireMoreInfo(conf.entity);
      moduleFor(conf).tap({ hass: this._hass, conf, stateObj, card: this });
    });
  }

  _bindDebug(stage) {
    const svg = stage.querySelector('svg');
    const out = document.createElement('div');
    out.className = 'debug';
    out.textContent = 'debug: kliknij plan';
    stage.appendChild(out);
    svg.addEventListener('click', (e) => {
      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const p = pt.matrixTransform(svg.getScreenCTM().inverse());
      out.textContent = `x: ${Math.round(p.x)}, y: ${Math.round(p.y)}`;
      console.info('floorplan-card', out.textContent);
    });
  }

  fireMoreInfo(entityId) {
    this.dispatchEvent(
      new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId } }),
    );
  }

  openPopup(content) {
    this.closePopup();
    const host = document.createElement('div');
    host.className = 'fp-popup-host';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${POPUP_STYLE}</style>
      <div class="fp-overlay"><div class="fp-dialog" role="dialog" aria-modal="true">
        <button class="fp-close" aria-label="Zamknij"><ha-icon icon="mdi:close"></ha-icon></button>
      </div></div>`;
    root.querySelector('.fp-dialog').appendChild(content);
    root.querySelector('.fp-overlay').addEventListener('click', (e) => {
      if (e.target.classList.contains('fp-overlay')) this.closePopup();
    });
    root.querySelector('.fp-close').addEventListener('click', () => this.closePopup());
    const onKey = (e) => {
      if (e.key === 'Escape') this.closePopup();
    };
    document.addEventListener('keydown', onKey);
    document.body.appendChild(host);
    this._popup = { host, content, onKey };
  }

  closePopup() {
    if (!this._popup) return;
    document.removeEventListener('keydown', this._popup.onKey);
    this._popup.host.remove();
    this._popup = null;
  }

  disconnectedCallback() {
    this.closePopup();
  }
}

if (!customElements.get('floorplan-card')) {
  customElements.define('floorplan-card', FloorplanCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'floorplan-card',
    name: 'Floorplan Card',
    description: 'Interaktywny plan mieszkania z klikalnymi encjami (Music Assistant, światła, …)',
  });
}
