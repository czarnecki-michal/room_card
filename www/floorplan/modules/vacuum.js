// Vacuum module (e.g. Roborock): animated badge while cleaning, popup with controls.
import { registerModule } from './registry.js';
import { escapeHtml } from '../plan-render.js';
import { BASE_STYLE } from './popup-style.js';

const STATUS = {
  cleaning: 'Sprząta', docked: 'W stacji', returning: 'Wraca do stacji', paused: 'Pauza',
  idle: 'Bezczynny', error: 'Błąd', unavailable: 'Niedostępny',
};

export function vacuumInfo(stateObj) {
  const a = (stateObj && stateObj.attributes) || {};
  const state = stateObj ? stateObj.state : 'unavailable';
  return {
    status: STATUS[state] || state,
    battery: typeof a.battery_level === 'number' ? a.battery_level : null,
    cleaning: state === 'cleaning',
    docked: state === 'docked',
    fanSpeed: a.fan_speed || null,
    fanSpeeds: a.fan_speed_list || [],
  };
}

export const vacuumModule = {
  badge(stateObj, conf) {
    if (!stateObj) return { icon: 'mdi:help', active: false, pulse: false, unavailable: true };
    const info = vacuumInfo(stateObj);
    return {
      icon: conf.icon || 'mdi:robot-vacuum',
      active: info.cleaning || stateObj.state === 'returning',
      pulse: false,
      unavailable: stateObj.state === 'unavailable',
      anim: info.cleaning ? 'clean' : null,
      label: info.battery === null ? null : `${info.battery}%`,
    };
  },
  tap(ctx) {
    const el = document.createElement('floorplan-vacuum-popup');
    el.conf = ctx.conf;
    el.hass = ctx.hass;
    ctx.card.openPopup(el, ctx.anchor);
  },
};

registerModule('vacuum', vacuumModule);

const STYLE = BASE_STYLE + `
  .bat { display:flex; align-items:center; gap:6px; font-size:.8rem; opacity:.8; }
  .bat .bar { width:28px; height:12px; border:1.5px solid currentColor; border-radius:3px; position:relative; }
  .bat .bar i { position:absolute; left:1px; top:1px; bottom:1px; background:#4ade80; border-radius:1px; }
  .bat .bar.low i { background:#f87171; }
`;

if (typeof HTMLElement !== 'undefined' && !customElements.get('floorplan-vacuum-popup')) {
  class FloorplanVacuumPopup extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
    }

    set hass(hass) {
      this._hass = hass;
      this._render();
    }

    _call(service, data = {}) {
      Promise.resolve(this._hass.callService('vacuum', service, { entity_id: this.conf.entity, ...data })).catch((err) =>
        console.warn('floorplan-card: vacuum call failed', err));
    }

    _render() {
      const st = this._hass.states[this.conf.entity];
      const info = vacuumInfo(st);
      const key = JSON.stringify(info);
      if (key === this._key) return;
      this._key = key;
      const name = this.conf.name || (st && st.attributes.friendly_name) || this.conf.entity;
      const b = (svc, icon, label, primary = false) =>
        `<button data-svc="${svc}" class="${primary ? 'primary' : ''}"><ha-icon icon="${icon}"></ha-icon>${label}</button>`;
      this.shadowRoot.innerHTML = `<style>${STYLE}</style>
        <div class="head"><h2>${escapeHtml(name)}<div class="sub status">${escapeHtml(info.status)}</div></h2>
          ${info.battery === null ? '' : `<span class="bat"><span class="bar ${info.battery < 20 ? 'low' : ''}"><i style="width:${Math.max(2, info.battery * 0.24)}px"></i></span>${info.battery}%</span>`}
        </div>
        <div class="label">Sterowanie</div>
        <div class="btns">
          ${info.cleaning ? b('pause', 'mdi:pause', 'Pauza', true) : b('start', 'mdi:play', 'Start', true)}
          ${b('stop', 'mdi:stop', 'Stop')}
          ${b('return_to_base', 'mdi:home-import-outline', 'Do stacji')}
          ${b('locate', 'mdi:map-marker-radius', 'Zlokalizuj')}
        </div>
        ${info.fanSpeeds.length ? `<div class="label">Moc ssania</div><div class="chips">${info.fanSpeeds
          .map((f) => `<button data-fan="${escapeHtml(f)}" class="${f === info.fanSpeed ? 'on' : ''}">${escapeHtml(f)}</button>`)
          .join('')}</div>` : ''}`;
      this.shadowRoot.querySelectorAll('button[data-svc]').forEach((btn) =>
        btn.addEventListener('click', () => this._call(btn.dataset.svc)));
      this.shadowRoot.querySelectorAll('button[data-fan]').forEach((btn) =>
        btn.addEventListener('click', () => this._call('set_fan_speed', { fan_speed: btn.dataset.fan })));
    }
  }
  customElements.define('floorplan-vacuum-popup', FloorplanVacuumPopup);
}
