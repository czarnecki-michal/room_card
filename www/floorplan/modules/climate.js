// Climate module: thermostats / radiator valves (orange while heating) and air conditioners
// (e.g. Tuya: cool / heat / dry / fan, fan speed, swing; air blowing from the icon while it runs).
import { registerModule } from './registry.js';
import { escapeHtml } from '../plan-render.js';
import { paint, on } from '../paint.js';
import { waiting, setSoon } from '../live.js';
import { BASE_STYLE } from './popup-style.js';
import { heroHtml, HERO_STYLE } from './hero.js';

const MODE_NAMES = { off: 'Wył.', heat: 'Grzanie', auto: 'Auto', heat_cool: 'Auto', cool: 'Chłodzenie', dry: 'Osuszanie', fan_only: 'Wentylator' };
const FAN_NAMES = { auto: 'Auto', low: 'Niski', middle: 'Średni', medium: 'Średni', mid: 'Średni', high: 'Wysoki',
  strong: 'Mocny', turbo: 'Turbo', quiet: 'Cichy', mute: 'Cichy', silent: 'Cichy', sleep: 'Sen', focus: 'Skupiony', diffuse: 'Rozproszony' };
const SWING_NAMES = { off: 'Wył.', on: 'Wł.', vertical: 'Pion', horizontal: 'Poziom', both: 'Pion + poziom' };
const MODE_ICONS = { off: 'mdi:power', heat: 'mdi:fire', cool: 'mdi:snowflake', dry: 'mdi:water-percent', fan_only: 'mdi:fan',
  auto: 'mdi:thermostat-auto', heat_cool: 'mdi:sun-snowflake-variant' };
// What a running air conditioner is doing: its colour, icon and words.
const ACTIONS = {
  cooling: { color: '#38bdf8', icon: 'mdi:snowflake', text: '❄ Chłodzi', fx: 'snow' },
  heating: { color: 'rgb(255,120,60)', icon: 'mdi:fire', text: '🔥 Grzeje', fx: null },
  drying: { color: '#2dd4bf', icon: 'mdi:water-percent', text: '💧 Osusza', fx: 'drops' },
  fan: { color: '#a5b4fc', icon: 'mdi:fan', text: '🌀 Wentyluje', fx: 'air' },
};
const fanName = (m) => FAN_NAMES[String(m).toLowerCase()] || m;
const PRESET_NAMES = { eco: 'Eco', comfort: 'Komfort', away: 'Poza domem', home: 'W domu', sleep: 'Sen', boost: 'Boost', none: 'Brak' };

// An air conditioner: it can cool, dry or only blow air (a radiator valve only heats).
export function isAirConditioner(stateObj) {
  const modes = (stateObj && stateObj.attributes && stateObj.attributes.hvac_modes) || [];
  return modes.some((m) => m === 'cool' || m === 'dry' || m === 'fan_only');
}

// What an air conditioner does now. Tuya often has no hvac_action: then the mode tells it.
export function acAction(stateObj) {
  if (!stateObj || ['off', 'unavailable', 'unknown'].includes(stateObj.state)) return null;
  const act = stateObj.attributes.hvac_action;
  if (act === 'idle' || act === 'off') return null;
  if (act === 'cooling' || act === 'heating' || act === 'drying' || act === 'fan') return act;
  return { cool: 'cooling', heat: 'heating', dry: 'drying', fan_only: 'fan' }[stateObj.state]
    || (act === 'preheating' ? 'heating' : 'fan');
}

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
    ac: isAirConditioner(stateObj),
    action: isAirConditioner(stateObj) ? acAction(stateObj) : null,
    fanModes: a.fan_modes || [],
    fanMode: a.fan_mode || null,
    swingModes: a.swing_modes || [],
    swing: a.swing_mode || null,
    humidity: typeof a.current_humidity === 'number' ? a.current_humidity : null,
  };
}

export function stepTarget(info, target, dir) {
  const next = Math.round((target + dir * info.step) / info.step) * info.step;
  return Math.round(Math.min(info.max, Math.max(info.min, next)) * 10) / 10;
}

// What is on its way to the device.
function climateWait(id, info) {
  if (waiting(id, 'state')) return info.mode === 'off' ? 'Wyłączam…' : 'Włączam…';
  return waiting(id) ? 'Ustawiam…' : '';
}

const fmt = (t) => (t === null ? '–' : `${Math.round(t * 10) / 10}°`);

export const climateModule = {
  badge(stateObj, conf) {
    if (!stateObj) return { icon: 'mdi:help', active: false, pulse: false, unavailable: true };
    const info = climateInfo(stateObj);
    if (info.ac) {
      const act = info.action && ACTIONS[info.action];
      return {
        icon: conf.icon || 'mdi:air-conditioner',
        active: !!act,
        pulse: false,
        unavailable: stateObj.state === 'unavailable',
        flat: true,
        color: act ? act.color : null,
        anim: act ? 'ac' : null,
      };
    }
    return {
      icon: conf.icon || 'mdi:radiator',
      active: info.heating,
      pulse: false,
      unavailable: stateObj.state === 'unavailable',
      flat: true,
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

const STYLE = BASE_STYLE + HERO_STYLE + `
  :host { --accent: #d2551f; }
  .temps { display:flex; align-items:center; justify-content:space-between; margin-top:14px; gap:10px; }
  .cur { font-size:.8rem; opacity:.7; }
  .cur b { display:block; font-size:1.4rem; font-weight:500; opacity:1; }
  .set { display:flex; align-items:center; gap:10px; }
  .set button { width:40px; height:40px; border-radius:50%; border:0; cursor:pointer; color:inherit; font-size:1.3rem;
                background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 8%, transparent); }
  .set button:hover { background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 14%, transparent); }
  :host([data-off]) .temps { opacity:.45; }
  .target { font-size:2rem; font-weight:300; min-width:3.2ch; text-align:center; }
  .heating { color: color-mix(in srgb, var(--accent) 75%, var(--primary-text-color, #e6e9ee)); }
  .head .action { font-size:.8rem; margin-top:2px; opacity:1; }
  .action.ac { color: color-mix(in srgb, var(--accent) 55%, var(--primary-text-color, #e6e9ee)); }
  .chips button ha-icon { --mdc-icon-size:16px; margin-right:4px; vertical-align:-3px; }
  .ac .set { justify-content:center; width:100%; margin-top:6px; }
`;

if (typeof HTMLElement !== 'undefined' && !customElements.get('floorplan-climate-popup')) {
  class FloorplanClimatePopup extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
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
      const shown = info.target;
      const wait = waiting(this.conf.entity);
      const key = JSON.stringify([info, wait]);
      if (key === this._key) return;
      this._key = key;
      this.toggleAttribute('data-off', info.mode === 'off');
      const name = this.conf.name || (st && st.attributes.friendly_name) || this.conf.entity;
      if (info.ac) this._renderAc(st, info, shown, name);
      else paint(this.shadowRoot, `<style>${STYLE}</style>
        <div class="head"><h2>${escapeHtml(name)}
          <div class="sub action ${info.heating ? 'heating' : ''}">${climateWait(this.conf.entity, info) || (info.mode === 'unavailable' ? 'Niedostępny' : info.heating ? '🔥 Grzeje' : info.mode === 'off' ? 'Wyłączony' : 'Nie grzeje')}</div></h2>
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
          .join('')}</div>` : ''}`);
      const root = this.shadowRoot;
      const bump = (dir) => {
        // Counted from what is on screen now (an earlier tap may not have reached the device yet).
        const now = climateInfo(this._hass.states[this.conf.entity]);
        setSoon(this._hass, this, this.conf.entity, 'temperature', stepTarget(now, now.target, dir),
          (temperature) => this._call('set_temperature', { temperature }));
      };
      const minus = root.querySelector('.minus');
      if (minus) {
        on(minus, 'click', () => bump(-1));
        on(root.querySelector('.plus'), 'click', () => bump(+1));
      }
      on(root.querySelector('.power'), 'click', () =>
        this._call(info.mode === 'off' ? 'turn_on' : 'turn_off'));
      root.querySelectorAll('button[data-mode]').forEach((b) =>
        on(b, 'click', () => this._call('set_hvac_mode', { hvac_mode: b.dataset.mode })));
      root.querySelectorAll('button[data-preset]').forEach((b) =>
        on(b, 'click', () => this._call('set_preset_mode', { preset_mode: b.dataset.preset })));
      root.querySelectorAll('button[data-fan]').forEach((b) =>
        on(b, 'click', () => this._call('set_fan_mode', { fan_mode: b.dataset.fan })));
      root.querySelectorAll('button[data-swing]').forEach((b) =>
        on(b, 'click', () => this._call('set_swing_mode', { swing_mode: b.dataset.swing })));
      root.querySelectorAll('button').forEach((b) => { b.disabled = info.mode === 'unavailable'; });
    }

    // Air conditioner: the room temperature in a ring (snow falling while it cools), target −/+,
    // modes with icons, fan speed and swing.
    _renderAc(st, info, shown, name) {
      const act = info.action ? ACTIONS[info.action] : null;
      const on = info.mode !== 'off' && info.mode !== 'unavailable';
      this.style.setProperty('--accent', act ? act.color : '#38bdf8');
      const sub = climateWait(this.conf.entity, info) || (!st || info.mode === 'unavailable' ? 'Niedostępna' : !on ? 'Wyłączona' : act ? act.text : 'Czeka');
      const span = info.max - info.min || 1;
      const ring = {
        value: info.current === null ? 0 : (info.current - info.min) / span,
        big: info.current === null ? '–' : String(Math.round(info.current * 10) / 10).replace('.', ','),
        unit: '°', caption: 'w pokoju', color: act ? act.color : '#64748b', live: !!act,
        fx: act ? act.fx : null, icon: act ? act.icon : MODE_ICONS[info.mode] || 'mdi:air-conditioner',
      };
      const facts = [
        { icon: MODE_ICONS[info.mode] || 'mdi:tune-variant', name: 'Tryb', value: on ? MODE_NAMES[info.mode] || info.mode : 'wył.' },
        info.fanMode ? { icon: 'mdi:fan', name: 'Nawiew', value: fanName(info.fanMode) } : null,
        info.swing && info.swingModes.length ? { icon: 'mdi:arrow-oscillating', name: 'Swing', value: SWING_NAMES[info.swing] || info.swing } : null,
        info.humidity !== null ? { icon: 'mdi:water-percent', name: 'Wilgotność', value: `${Math.round(info.humidity)}%` } : null,
      ];
      const chips = (list, attr, current, label, names, icons) => (list.length ? `<div class="label">${label}</div><div class="chips">${list
        .map((m) => `<button data-${attr}="${escapeHtml(m)}" class="${on && m === current ? 'on' : ''}">${icons && icons[m]
          ? `<ha-icon icon="${icons[m]}"></ha-icon>` : ''}${escapeHtml(names(m))}</button>`).join('')}</div>` : '');
      paint(this.shadowRoot, `<style>${STYLE}</style>
        <div class="head"><h2>${escapeHtml(name)}<div class="sub action ac">${escapeHtml(sub)}</div></h2>
          <button class="power ${on ? 'on' : ''}" aria-label="Włącz / wyłącz"></button></div>
        ${heroHtml(ring, facts)}
        ${info.target === null ? '' : `<div class="temps ac"><div class="set">
          <button class="minus" aria-label="Zmniejsz">−</button>
          <span class="target">${fmt(shown)}</span>
          <button class="plus" aria-label="Zwiększ">+</button></div></div>`}
        ${chips(info.modes.filter((m) => m !== 'off'), 'mode', info.mode, 'Tryb', (m) => MODE_NAMES[m] || m, MODE_ICONS)}
        ${chips(info.fanModes, 'fan', info.fanMode, 'Nawiew', fanName)}
        ${chips(info.swingModes, 'swing', info.swing, 'Swing', (m) => SWING_NAMES[m] || m)}
        ${chips(info.presets, 'preset', info.preset, 'Preset', (p) => PRESET_NAMES[p] || p)}`);
    }
  }
  customElements.define('floorplan-climate-popup', FloorplanClimatePopup);
}
