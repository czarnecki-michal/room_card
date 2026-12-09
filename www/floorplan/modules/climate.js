// Climate module (thermostats / radiator valves): temperature on the badge, heat animation, popup.
import { registerModule } from './registry.js';
import { escapeHtml } from '../plan-render.js';
import { BASE_STYLE } from './popup-style.js';

const MODE_NAMES = { off: 'Wył.', heat: 'Grzanie', auto: 'Auto', heat_cool: 'Auto', cool: 'Chłodzenie', dry: 'Osuszanie', fan_only: 'Wentylator' };
const PRESET_NAMES = { eco: 'Eco', comfort: 'Komfort', away: 'Poza domem', home: 'W domu', sleep: 'Sen', boost: 'Boost', none: 'Brak' };

export function climateInfo(stateObj) {
  const a = (stateObj && stateObj.attributes) || {};
  return {
    current: typeof a.current_temperature === 'number' ? a.current_temperature : null,
    target: typeof a.temperature === 'number' ? a.temperature : null,
    heating: a.hvac_action === 'heating',
    mode: stateObj ? stateObj.state : 'unavailable',
    modes: a.hvac_modes || [],
    step: a.target_temp_step || 0.5,
    min: typeof a.min_temp === 'number' ? a.min_temp : 5,
    max: typeof a.max_temp === 'number' ? a.max_temp : 30,
    presets: a.preset_modes || [],
    preset: a.preset_mode || null,
  };
}

export function stepTarget(info, target, dir) {
  const next = Math.round((target + dir * info.step) / info.step) * info.step;
  return Math.round(Math.min(info.max, Math.max(info.min, next)) * 10) / 10;
}

const fmt = (t) => (t === null ? '–' : `${Math.round(t * 10) / 10}°`);

export const climateModule = {
  badge(stateObj, conf) {
    if (!stateObj) return { icon: 'mdi:help', active: false, pulse: false, unavailable: true };
    const info = climateInfo(stateObj);
    return {
      icon: conf.icon || 'mdi:radiator',
      active: info.heating,
      pulse: false,
      unavailable: stateObj.state === 'unavailable',
      anim: info.heating ? 'heat' : null,
      label: info.current === null ? null : fmt(info.current),
      color: info.heating ? 'rgb(255,120,60)' : null,
    };
  },
  tap(ctx) {
    const el = document.createElement('floorplan-climate-popup');
    el.conf = ctx.conf;
    el.hass = ctx.hass;
    ctx.card.openPopup(el, ctx.anchor);
  },
};

registerModule('climate', climateModule);

const STYLE = BASE_STYLE + `
  :host { --accent: rgb(255,120,60); }
  .temps { display:flex; align-items:center; justify-content:space-between; margin-top:14px; gap:10px; }
  .cur { font-size:.8rem; opacity:.7; }
  .cur b { display:block; font-size:1.4rem; font-weight:500; opacity:1; }
  .set { display:flex; align-items:center; gap:10px; }
  .set button { width:40px; height:40px; border-radius:50%; border:0; cursor:pointer; color:inherit; font-size:1.3rem;
                background: rgba(255,255,255,.08); }
  .set button:hover { background: rgba(255,255,255,.14); }
  :host([data-off]) .temps { opacity:.45; }
  .target { font-size:2rem; font-weight:300; min-width:3.2ch; text-align:center; }
  .heating { color: var(--accent); }
  .action { font-size:.8rem; margin-top:2px; }
`;

if (typeof HTMLElement !== 'undefined' && !customElements.get('floorplan-climate-popup')) {
  class FloorplanClimatePopup extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._pending = null;
    }

    set hass(hass) {
      this._hass = hass;
      this._render();
    }

    _call(service, data = {}) {
      Promise.resolve(this._hass.callService('climate', service, { entity_id: this.conf.entity, ...data })).catch((err) =>
        console.warn('floorplan-card: climate call failed', err));
    }

    _render() {
      const st = this._hass.states[this.conf.entity];
      const info = climateInfo(st);
      const shown = this._pending !== null ? this._pending : info.target;
      const key = JSON.stringify([info, shown]);
      if (key === this._key) return;
      this._key = key;
      this.toggleAttribute('data-off', info.mode === 'off');
      const name = this.conf.name || (st && st.attributes.friendly_name) || this.conf.entity;
      this.shadowRoot.innerHTML = `<style>${STYLE}</style>
        <div class="head"><h2>${escapeHtml(name)}
          <div class="sub action ${info.heating ? 'heating' : ''}">${info.heating ? '🔥 Grzeje' : info.mode === 'off' ? 'Wyłączony' : 'Nie grzeje'}</div></h2>
          <button class="power ${info.mode !== 'off' && info.mode !== 'unavailable' ? 'on' : ''}" aria-label="Włącz / wyłącz"></button></div>
        <div class="temps">
          <div class="cur">Teraz<b>${fmt(info.current)}</b></div>
          ${info.target === null ? '' : `<div class="set">
            <button class="minus" aria-label="Zmniejsz">−</button>
            <span class="target">${fmt(shown)}</span>
            <button class="plus" aria-label="Zwiększ">+</button></div>`}
        </div>
        ${info.modes.length ? `<div class="label">Tryb</div><div class="chips">${info.modes
          .map((m) => `<button data-mode="${escapeHtml(m)}" class="${m === info.mode ? 'on' : ''}">${escapeHtml(MODE_NAMES[m] || m)}</button>`)
          .join('')}</div>` : ''}
        ${info.presets.length ? `<div class="label">Preset</div><div class="chips">${info.presets
          .map((p) => `<button data-preset="${escapeHtml(p)}" class="${p === info.preset ? 'on' : ''}">${escapeHtml(PRESET_NAMES[p] || p)}</button>`)
          .join('')}</div>` : ''}`;
      const root = this.shadowRoot;
      const bump = (dir) => {
        const base = this._pending !== null ? this._pending : info.target;
        this._pending = stepTarget(info, base, dir);
        this._render();
        clearTimeout(this._timer);
        this._timer = setTimeout(() => {
          const t = this._pending;
          this._pending = null;
          this._call('set_temperature', { temperature: t });
        }, 700);
      };
      const minus = root.querySelector('.minus');
      if (minus) {
        minus.addEventListener('click', () => bump(-1));
        root.querySelector('.plus').addEventListener('click', () => bump(+1));
      }
      root.querySelector('.power').addEventListener('click', () =>
        this._call(info.mode === 'off' ? 'turn_on' : 'turn_off'));
      root.querySelectorAll('button[data-mode]').forEach((b) =>
        b.addEventListener('click', () => this._call('set_hvac_mode', { hvac_mode: b.dataset.mode })));
      root.querySelectorAll('button[data-preset]').forEach((b) =>
        b.addEventListener('click', () => this._call('set_preset_mode', { preset_mode: b.dataset.preset })));
    }
  }
  customElements.define('floorplan-climate-popup', FloorplanClimatePopup);
}
