// Light module: badge in the light's color, popup with power, brightness, white temperature and colors.
import { registerModule } from './registry.js';
import { escapeHtml } from '../plan-render.js';

const WARM = [255, 196, 107];
const COLOR_MODES = ['hs', 'rgb', 'rgbw', 'rgbww', 'xy'];
const DIM_MODES = ['brightness', 'color_temp', 'white', ...COLOR_MODES];

export const PRESETS = [
  [255, 147, 41], [255, 214, 170], [255, 255, 255], [255, 64, 64],
  [255, 140, 0], [255, 230, 60], [80, 220, 100], [0, 200, 255], [60, 90, 255], [190, 80, 255], [255, 70, 180],
];

export function kelvinToRgb(kelvin) {
  const t = kelvin / 100;
  const clamp = (v) => Math.round(Math.min(255, Math.max(0, v)));
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  return [clamp(r), clamp(g), clamp(b)];
}

export function lightCaps(stateObj) {
  const a = (stateObj && stateObj.attributes) || {};
  const modes = a.supported_color_modes || [];
  return {
    brightness: modes.some((m) => DIM_MODES.includes(m)),
    colorTemp: modes.includes('color_temp'),
    color: modes.some((m) => COLOR_MODES.includes(m)),
    minK: a.min_color_temp_kelvin || 2000,
    maxK: a.max_color_temp_kelvin || 6500,
  };
}

function lightRgb(a) {
  if (Array.isArray(a.rgb_color)) return a.rgb_color;
  if (a.color_temp_kelvin) return kelvinToRgb(a.color_temp_kelvin);
  return WARM;
}

const css = ([r, g, b]) => `rgb(${r},${g},${b})`;

export function lightGlow(stateObj) {
  const a = (stateObj && stateObj.attributes) || {};
  const on = !!stateObj && stateObj.state === 'on';
  const brightness = typeof a.brightness === 'number' ? a.brightness : 255;
  return {
    on,
    color: css(lightRgb(a)),
    opacity: on ? Math.round((0.12 + (0.28 * brightness) / 255) * 1000) / 1000 : 0,
  };
}

// Power button for several lights: anything on → turn all off, otherwise turn all on.
export function powerAction(states, entities) {
  return entities.some((id) => states[id] && states[id].state === 'on') ? 'turn_off' : 'turn_on';
}

export const lightModule = {
  glow: lightGlow,
  badge(stateObj, conf) {
    if (!stateObj) return { icon: 'mdi:help', active: false, pulse: false, unavailable: true };
    const on = stateObj.state === 'on';
    return {
      icon: conf.icon || stateObj.attributes.icon || 'mdi:lightbulb',
      active: on,
      pulse: false,
      unavailable: stateObj.state === 'unavailable',
      color: on ? lightGlow(stateObj).color : null,
    };
  },
  // Tap: on / off. Hold: the popup with brightness and colours (a plain on/off light has none:
  // then the Home Assistant dialog).
  tap(ctx) {
    if (ctx.card.setOptimistic && ctx.stateObj) ctx.card.setOptimistic(ctx.conf.entity, ctx.stateObj.state === 'on' ? 'off' : 'on');
    ctx.hass.callService('homeassistant', 'toggle', { entity_id: ctx.conf.entity });
  },
  hold(ctx) {
    if (!lightCaps(ctx.stateObj).brightness) return false;
    const el = document.createElement('floorplan-light-popup');
    el.card = ctx.card;
    el.conf = ctx.conf;
    el.hass = ctx.hass;
    ctx.card.openPopup(el, ctx.anchor);
  },
};

registerModule('light', lightModule);

const STYLE = `
  :host { display:block; color: var(--primary-text-color, #e6e9ee); }
  .head { display:flex; align-items:center; gap:12px; margin-right:36px; }
  .head h2 { flex:1; margin:0; font-size:1rem; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .head .sub { font-size:.8rem; opacity:.65; }
  .power { width:52px; height:30px; border-radius:15px; border:0; cursor:pointer; position:relative; flex:none;
           background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 15%, transparent); transition: background .2s; }
  .power::after { content:''; position:absolute; top:3px; left:3px; width:24px; height:24px; border-radius:50%;
                  background:#fff; transition: transform .2s; }
  .power.on { background: var(--light-color, #ffc46b); }
  .power.on::after { transform: translateX(22px); }
  .row { margin-top:14px; }
  .label { display:flex; justify-content:space-between; font-size:.75rem; text-transform:uppercase; letter-spacing:.08em;
           opacity:.6; margin-bottom:6px; }
  input[type=range] { -webkit-appearance:none; appearance:none; width:100%; height:28px; border-radius:14px; margin:0;
                      background: var(--track); cursor:pointer; outline:none; }
  input[type=range]::-webkit-slider-thumb { -webkit-appearance:none; width:24px; height:24px; border-radius:50%;
                      background:#fff; border:2px solid rgba(0,0,0,.25); box-shadow:0 1px 4px rgba(0,0,0,.4); }
  input[type=range]::-moz-range-thumb { width:22px; height:22px; border-radius:50%; background:#fff; border:2px solid rgba(0,0,0,.25); }
  .bri { --track: linear-gradient(90deg, #2a2f36, var(--light-color, #ffc46b)); }
  .temp { --track: linear-gradient(90deg, rgb(255,160,60), rgb(255,240,225), rgb(200,220,255)); }
  .swatches { display:flex; flex-wrap:wrap; gap:8px; }
  .sw { width:30px; height:30px; border-radius:50%; border:2px solid color-mix(in srgb, var(--primary-text-color, #e6e9ee) 15%, transparent); cursor:pointer; padding:0; }
  .sw:hover { transform: scale(1.1); }
  .custom { position:relative; overflow:hidden;
            background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red); }
  .custom input { position:absolute; inset:0; opacity:0; cursor:pointer; width:100%; height:100%; border:0; padding:0; }
  .off-note { margin-top:12px; font-size:.82rem; opacity:.6; }
`;

if (typeof HTMLElement !== 'undefined' && !customElements.get('floorplan-light-popup')) {
  class FloorplanLightPopup extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._busy = new Set();
    }

    set hass(hass) {
      this._hass = hass;
      if (!this.shadowRoot.firstChild) this._renderShell();
      this._update();
    }

    get _ids() {
      return this.entities && this.entities.length ? this.entities : [this.conf.entity];
    }

    // State shown in the popup: the first light that is on, else the first one.
    get _stateObj() {
      if (!this._hass) return undefined;
      const states = this._ids.map((id) => this._hass.states[id]).filter(Boolean);
      return states.find((s) => s.state === 'on') || states[0];
    }

    _call(service, data = {}) {
      const ids = this._ids;
      return Promise.resolve(
        this._hass.callService('light', service, { entity_id: ids.length === 1 ? ids[0] : ids, ...data }),
      ).catch((err) => console.warn('floorplan-card: light call failed', err));
    }

    _renderShell() {
      const st = this._stateObj;
      const all = this._ids.map((id) => lightCaps(this._hass.states[id]));
      const caps = {
        brightness: all.some((c) => c.brightness),
        colorTemp: all.some((c) => c.colorTemp),
        color: all.some((c) => c.color),
        minK: Math.min(...all.map((c) => c.minK)),
        maxK: Math.max(...all.map((c) => c.maxK)),
      };
      const multi = this._ids.length > 1;
      const name = multi
        ? `Zaznaczone światła (${this._ids.length})`
        : this.conf.name || (st && st.attributes.friendly_name) || this.conf.entity;
      this.shadowRoot.innerHTML = `<style>${STYLE}</style>
        <div class="head"><h2>${escapeHtml(name)}<div class="sub"></div></h2><button class="power" aria-label="Włącz / wyłącz"></button></div>
        ${caps.brightness ? `<div class="row"><div class="label"><span>Jasność</span><span class="bri-val"></span></div>
          <input class="bri" type="range" min="1" max="100" step="1" aria-label="Jasność"></div>` : ''}
        ${caps.colorTemp ? `<div class="row"><div class="label"><span>Barwa bieli</span><span class="temp-val"></span></div>
          <input class="temp" type="range" min="${caps.minK}" max="${caps.maxK}" step="50" aria-label="Barwa bieli"></div>` : ''}
        ${caps.color ? `<div class="row"><div class="label"><span>Kolor</span></div><div class="swatches">
          ${PRESETS.map((c) => `<button class="sw" data-rgb="${c.join(',')}" style="background:${css(c)}" title="${css(c)}"></button>`).join('')}
          <label class="sw custom" title="Własny kolor"><input type="color" aria-label="Własny kolor"></label></div></div>` : ''}`;
      const $ = (s) => this.shadowRoot.querySelector(s);
      $('.power').addEventListener('click', () => {
        const action = powerAction(this._hass.states, this._ids);
        // Flip the switch (and the plan) at once; Home Assistant confirms a moment later.
        this._pending = { on: action === 'turn_on', until: Date.now() + 5000 };
        if (this.card && this.card.setOptimistic) this.card.setOptimistic(this._ids, action === 'turn_on' ? 'on' : 'off');
        this._update();
        this._call(action);
      });
      const slider = (sel, toData) => {
        const el = $(sel);
        if (!el) return;
        el.addEventListener('pointerdown', () => this._busy.add(sel));
        el.addEventListener('input', () => this._preview(sel, Number(el.value)));
        el.addEventListener('change', () => {
          this._busy.delete(sel);
          this._call('turn_on', toData(Number(el.value)));
        });
      };
      slider('.bri', (v) => ({ brightness_pct: v }));
      slider('.temp', (v) => ({ color_temp_kelvin: v }));
      this.shadowRoot.querySelectorAll('.sw[data-rgb]').forEach((b) =>
        b.addEventListener('click', () => this._call('turn_on', { rgb_color: b.dataset.rgb.split(',').map(Number) })));
      const picker = $('.custom input');
      if (picker) {
        picker.addEventListener('change', () => {
          const h = picker.value;
          const rgb = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
          this._call('turn_on', { rgb_color: rgb });
        });
      }
    }

    _preview(sel, v) {
      if (sel === '.bri') this.shadowRoot.querySelector('.bri-val').textContent = `${v}%`;
      if (sel === '.temp') this.shadowRoot.querySelector('.temp-val').textContent = `${v} K`;
    }

    _update() {
      const st = this._stateObj;
      if (!st) return;
      const a = st.attributes;
      let on = this._ids.some((id) => this._hass.states[id] && this._hass.states[id].state === 'on');
      const p = this._pending;
      if (p && (Date.now() > p.until || p.on === on)) this._pending = null;
      else if (p) on = p.on;
      const glow = lightGlow(st);
      this.style.setProperty('--light-color', glow.color);
      const root = this.shadowRoot;
      root.querySelector('.power').classList.toggle('on', on);
      const pct = on && typeof a.brightness === 'number' ? Math.max(1, Math.round((a.brightness / 255) * 100)) : 0;
      const onCount = this._ids.filter((id) => this._hass.states[id] && this._hass.states[id].state === 'on').length;
      root.querySelector('.sub').textContent = this._ids.length > 1
        ? `Włączone: ${onCount} z ${this._ids.length}`
        : on ? (pct ? `Włączone · ${pct}%` : 'Włączone') : 'Wyłączone';
      const bri = root.querySelector('.bri');
      if (bri && !this._busy.has('.bri') && root.activeElement !== bri) {
        bri.value = String(pct || 1);
        this._preview('.bri', pct);
      }
      const temp = root.querySelector('.temp');
      if (temp && a.color_temp_kelvin && !this._busy.has('.temp') && root.activeElement !== temp) {
        temp.value = String(a.color_temp_kelvin);
        this._preview('.temp', a.color_temp_kelvin);
      }
    }
  }
  customElements.define('floorplan-light-popup', FloorplanLightPopup);
}
