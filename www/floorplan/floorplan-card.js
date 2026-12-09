// floorplan-card: interactive apartment plan for Home Assistant.
// Install: copy this folder to /config/www/floorplan and add
// /local/floorplan/floorplan-card.js as a "JavaScript module" dashboard resource.
import { renderPlanSvg, viewBox, toPercent, escapeHtml } from './plan-render.js';
import { moduleFor } from './modules/registry.js';
import { placePopover } from './popover.js';
import { miniPlayerRows } from './mini-player.js';
import './modules/speaker.js';
import { lightGlow, lightModule } from './modules/light.js';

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
  .badge.active.colored { background: var(--on-color); color:#1b2027; box-shadow: 0 0 14px var(--on-color), 0 2px 8px rgba(0,0,0,.45); }
  .glow { transition: opacity .6s ease; pointer-events:none; mix-blend-mode: screen; }
  .badge.unavailable { opacity:.45; filter:grayscale(1); }
  .badge.pulse::after { content:''; position:absolute; inset:-1px; border-radius:50%;
                        border:2px solid var(--primary-color, #4fa3ff); animation: fp-pulse 1.8s ease-out infinite; }
  @keyframes fp-pulse { from { transform:scale(1); opacity:.9; } to { transform:scale(1.9); opacity:0; } }
  .empty { padding:24px 16px; text-align:center; color: var(--secondary-text-color, #9aa4b1); }
  .mini { display:flex; flex-direction:column; gap:6px; padding:8px; }
  .mini:empty { display:none; }
  .mini .row { display:flex; align-items:center; gap:10px; padding:6px 8px 6px 6px; border-radius:14px;
               background: rgba(255,255,255,.05); }
  .mini .info { flex:1; min-width:0; display:flex; align-items:center; gap:10px; background:none; border:0;
                color: var(--primary-text-color, #e6e9ee); font:inherit; text-align:left; cursor:pointer; padding:0; }
  .mini .art { width:40px; height:40px; border-radius:8px; flex:none; background:#2b333e center/cover no-repeat;
               display:flex; align-items:center; justify-content:center; color:#7d8794; --mdc-icon-size:20px; }
  .mini .row.playing .art { box-shadow: 0 0 0 2px var(--primary-color, #4fa3ff); }
  .mini .txt { min-width:0; }
  .mini .t { font-size:.9rem; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .mini .s { font-size:.75rem; opacity:.65; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .mini button.pp, .mini button.nx { width:36px; height:36px; border-radius:50%; border:0; cursor:pointer; flex:none;
               display:flex; align-items:center; justify-content:center; color: var(--primary-text-color, #e6e9ee);
               background: rgba(255,255,255,.08); }
  .mini button.pp { background: var(--primary-color, #4fa3ff); color:#fff; }
  .error { padding:16px; color: var(--error-color, #ff6b6b); }
  .debug { position:absolute; left:8px; bottom:8px; padding:4px 10px; border-radius:8px; font:12px monospace;
           background:rgba(0,0,0,.7); color:#ffd166; pointer-events:none; }
`;

const POPUP_STYLE = `
  .fp-pop { position:fixed; z-index:9999; left:0; top:0; animation: fp-pop .14s ease-out; }
  .fp-dialog { position:relative; box-sizing:border-box; width:min(340px, calc(100vw - 16px));
               max-height:min(70vh, 480px); overflow:auto; padding:14px; border-radius:18px;
               background: var(--card-background-color, #1f252d); border:1px solid rgba(255,255,255,.08);
               box-shadow: 0 12px 40px rgba(0,0,0,.55); overscroll-behavior: contain; }
  .fp-arrow { position:absolute; width:14px; height:14px; background: var(--card-background-color, #1f252d);
              border:1px solid rgba(255,255,255,.08); transform: rotate(45deg); }
  .fp-pop.top .fp-arrow { bottom:-7px; left: calc(var(--arrow) - 7px); border-top:0; border-left:0; }
  .fp-pop.bottom .fp-arrow { top:-7px; left: calc(var(--arrow) - 7px); border-bottom:0; border-right:0; }
  .fp-pop.right .fp-arrow { left:-7px; top: calc(var(--arrow) - 7px); border-top:0; border-right:0; }
  .fp-pop.left .fp-arrow { right:-7px; top: calc(var(--arrow) - 7px); border-bottom:0; border-left:0; }
  .fp-pop.top .fp-arrow, .fp-pop.bottom .fp-arrow, .fp-pop.left .fp-arrow, .fp-pop.right .fp-arrow { z-index:1; }
  .fp-close { position:absolute; top:8px; right:8px; width:30px; height:30px; border-radius:50%; border:0; z-index:2;
              background:rgba(255,255,255,.06); color: var(--primary-text-color, #e6e9ee); cursor:pointer;
              display:flex; align-items:center; justify-content:center; --mdc-icon-size:18px; }
  .fp-pop.sheet { left:0 !important; right:0; top:auto !important; bottom:0; animation: fp-sheet .2s ease-out; }
  .fp-pop.sheet .fp-dialog { width:100vw; max-height:60vh; border-radius:20px 20px 0 0; padding:16px 16px 20px; }
  .fp-pop.sheet .fp-arrow { display:none; }
  .fp-pop.sheet .fp-dialog::before { content:''; display:block; width:40px; height:4px; border-radius:2px;
              background:rgba(255,255,255,.2); margin:-6px auto 10px; }
  @keyframes fp-pop { from { opacity:0; transform: scale(.96); } }
  @keyframes fp-sheet { from { transform: translateY(100%); } }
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
    this.shadowRoot.innerHTML = `<style>${CARD_STYLE}</style><ha-card><div class="stage"></div><div class="mini"></div></ha-card>`;
    this._miniKey = null;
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
    const glows = this._config.entities
      .filter((c) => moduleFor(c) === lightModule)
      .map((c) => ({ id: c.entity, x: c.x, y: c.y }));
    stage.innerHTML = renderPlanSvg(this._plan, { glows });
    this._glows = [...stage.querySelectorAll('circle.glow')].map((circle) => {
      const grad = stage.querySelector(circle.getAttribute('fill').replace(/^url\((.*)\)$/, '$1'));
      return { circle, stops: grad ? [...grad.querySelectorAll('stop')] : [], entity: circle.dataset.entity };
    });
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

  _updateMini() {
    const host = this.shadowRoot.querySelector('.mini');
    if (!host || !this._hass) return;
    if (this._config.mini_player === false) {
      host.innerHTML = '';
      return;
    }
    const rows = miniPlayerRows(this._hass, this._config.entities);
    const key = JSON.stringify(rows);
    if (key === this._miniKey) return;
    this._miniKey = key;
    host.innerHTML = rows
      .map((r) => `<div class="row ${r.playing ? 'playing' : ''}" data-entity="${escapeHtml(r.entity)}">
          <button class="info" title="Otwórz">
            <span class="art" ${r.picture ? `style="background-image:url(&quot;${escapeHtml(r.picture)}&quot;)"` : ''}>${r.picture ? '' : '<ha-icon icon="mdi:music"></ha-icon>'}</span>
            <span class="txt"><div class="t">${escapeHtml(r.title)}${r.artist ? ` – ${escapeHtml(r.artist)}` : ''}</div>
              <div class="s">🔊 ${escapeHtml(r.speakers.join(', '))}</div></span>
          </button>
          <button class="pp" title="${r.playing ? 'Pauza' : 'Odtwórz'}"><ha-icon icon="${r.playing ? 'mdi:pause' : 'mdi:play'}"></ha-icon></button>
          <button class="nx" title="Następny"><ha-icon icon="mdi:skip-next"></ha-icon></button>
        </div>`)
      .join('');
    host.querySelectorAll('.row').forEach((row) => {
      const id = row.dataset.entity;
      const call = (service) => this._hass.callService('media_player', service, { entity_id: id });
      row.querySelector('.pp').addEventListener('click', () => call('media_play_pause'));
      row.querySelector('.nx').addEventListener('click', () => call('media_next_track'));
      row.querySelector('.info').addEventListener('click', () => {
        const badge = this._badges.get(id);
        if (badge) badge.btn.click();
      });
    });
  }

  _updateGlows() {
    for (const g of this._glows || []) {
      const glow = lightGlow(this._hass.states[g.entity]);
      g.circle.setAttribute('opacity', String(glow.opacity));
      g.stops.forEach((stop) => stop.setAttribute('stop-color', glow.color));
    }
  }

  _updateBadges() {
    if (!this._hass) return;
    this._updateMini();
    this._updateGlows();
    for (const { btn, conf } of this._badges.values()) {
      const stateObj = this._hass.states[conf.entity];
      const b = moduleFor(conf).badge(stateObj, conf);
      const icon = btn.firstChild;
      if (icon.getAttribute('icon') !== b.icon) icon.setAttribute('icon', b.icon);
      btn.classList.toggle('active', !!b.active);
      btn.classList.toggle('pulse', !!b.pulse);
      btn.classList.toggle('unavailable', !!b.unavailable);
      btn.classList.toggle('colored', !!(b.active && b.color));
      if (b.color) btn.style.setProperty('--on-color', b.color);
      else btn.style.removeProperty('--on-color');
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
      moduleFor(conf).tap({ hass: this._hass, conf, stateObj, card: this, anchor: btn });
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

  // Opens `content` in a small popover next to `anchor` (bottom sheet on narrow screens).
  // Returns false when the popover for this anchor was already open (it is closed instead).
  openPopup(content, anchor = null) {
    if (this._popup && anchor && this._popup.anchor === anchor) {
      this.closePopup();
      return false;
    }
    this.closePopup();
    const host = document.createElement('div');
    host.className = 'fp-popup-host';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${POPUP_STYLE}</style>
      <div class="fp-pop" role="dialog"><div class="fp-arrow"></div><div class="fp-dialog">
        <button class="fp-close" aria-label="Zamknij"><ha-icon icon="mdi:close"></ha-icon></button>
      </div></div>`;
    const pop = root.querySelector('.fp-pop');
    const dialog = root.querySelector('.fp-dialog');
    dialog.appendChild(content);
    root.querySelector('.fp-close').addEventListener('click', () => this.closePopup());
    const onKey = (e) => {
      if (e.key === 'Escape') this.closePopup();
    };
    const onDown = (e) => {
      const path = e.composedPath();
      if (path.includes(host) || (anchor && path.includes(anchor))) return;
      this.closePopup();
    };
    const place = () => {
      const sheet = window.innerWidth < 600 || !anchor;
      pop.classList.toggle('sheet', sheet);
      if (sheet) return;
      const p = placePopover(
        anchor.getBoundingClientRect(),
        { width: dialog.offsetWidth, height: dialog.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
      );
      pop.classList.remove('top', 'bottom', 'left', 'right');
      pop.classList.add(p.side);
      pop.style.left = `${p.left}px`;
      pop.style.top = `${p.top}px`;
      pop.style.setProperty('--arrow', `${p.arrow}px`);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null;
    document.body.appendChild(host);
    place();
    if (ro) ro.observe(dialog);
    this._popup = { host, content, anchor, onKey, onDown, place, ro };
    return true;
  }

  closePopup() {
    const p = this._popup;
    if (!p) return;
    document.removeEventListener('keydown', p.onKey);
    document.removeEventListener('pointerdown', p.onDown, true);
    window.removeEventListener('resize', p.place);
    window.removeEventListener('scroll', p.place, true);
    if (p.ro) p.ro.disconnect();
    p.host.remove();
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
