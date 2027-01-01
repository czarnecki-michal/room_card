// Shared look and helpers of the home-* cards (header, weather, rooms, lights, device).
import { escapeHtml } from '../plan-render.js';
import { live, waiting, setSoon } from '../live.js';
import { followLook } from '../look.js';
import { BASE_PIGMENT } from '../pigment.js';
import '../press.js';

export { escapeHtml, waiting, setSoon };

// Glass tiles that follow the theme: --ha-card-background, its border and shadow.
export const TILE = `
  background: var(--ha-card-background, var(--card-background-color, #fff));
  border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, rgba(0,0,0,.06)));
  box-shadow: var(--ha-card-box-shadow, 0 6px 20px rgba(0,0,0,.06));
  border-radius: var(--ha-card-border-radius, 24px);
  -webkit-backdrop-filter: blur(18px) saturate(1.4); backdrop-filter: blur(18px) saturate(1.4);
`;

export const BASE = `
  :host { display:block; min-width:0; font-size: var(--home-font-size, 17px); --h-accent: var(--home-accent, var(--primary-color, #5b6cf0)); --h-accent-2: var(--home-accent-2, #8a9bff); --h-on-accent: var(--home-on-accent, var(--card-background-color, #fff)); --h-accent-text: var(--home-accent-text, #3a4bc4);
          --h-text: var(--primary-text-color, #2b2420); 
          /* small texts: the theme's secondary colour pulled towards the main one, readable on the tinted tiles too */
          --h-muted: color-mix(in srgb, var(--secondary-text-color, #8a7f76) 70%, var(--primary-text-color, #2b2420));
          --h-warn-text: color-mix(in srgb, #d98a2b 55%, var(--primary-text-color, #2b2420)); --h-bad-text: color-mix(in srgb, #e05555 70%, var(--primary-text-color, #2b2420));
          color: var(--h-text); }
  button { font:inherit; color:inherit; background:none; border:0; padding:0; cursor:pointer; }
  button, [role="button"] { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
  /* Sent, the device has not confirmed yet. */
  .wait { animation: wait 1.1s ease-in-out .5s infinite alternate; }
  @keyframes wait { to { opacity:.45; } }
  ha-icon { display:inline-flex; --mdc-icon-size:20px; }
  .muted { color: var(--h-muted); }
  /* Round icons are quiet by default; only what is on gets the warm accent. */
  .dot { width:34px; height:34px; border-radius:50%; flex:none; display:flex; align-items:center; justify-content:center;
         color: var(--h-text); background: var(--dot, rgba(127,127,127,.12)); transition: background .2s, color .2s; }
  .dot.on { color: var(--h-accent-text, var(--h-accent)); background: var(--dot-on, color-mix(in srgb, var(--h-accent) 20%, transparent)); }
  .dot ha-icon { --mdc-icon-size:19px; }
  .card { ${TILE} padding:18px; }
  .card-head { display:flex; align-items:baseline; justify-content:space-between; gap:10px; margin-bottom:12px; }
  .card-head h2 { margin:0; font-size:1.05em; font-weight:600; letter-spacing:-.01em; }
  .card-head span { font-size:.75em; color: var(--h-muted); }
  @media (prefers-reduced-motion: reduce) { * { animation:none !important; transition:none !important; } }
` + BASE_PIGMENT;

// Colours of the round icons, by name (config `color`) or by domain.
export const COLORS = {
  orange: 'linear-gradient(135deg,#ffb547,#f59e0b)', amber: 'linear-gradient(135deg,#ffcf6b,#f5a524)',
  red: 'linear-gradient(135deg,#ff8a7a,#ef4444)', pink: 'linear-gradient(135deg,#f9a8d4,#ec4899)',
  purple: 'linear-gradient(135deg,#c4b5fd,#8b5cf6)', indigo: 'linear-gradient(135deg,#a5b4fc,#6366f1)',
  blue: 'linear-gradient(135deg,#7cc4ff,#3b82f6)', cyan: 'linear-gradient(135deg,#7ee8f2,#06b6d4)',
  teal: 'linear-gradient(135deg,#6ee7c8,#14b8a6)', green: 'linear-gradient(135deg,#86efac,#22c55e)',
  brown: 'linear-gradient(135deg,#d6a77a,#a16207)', grey: 'linear-gradient(135deg,#cfc8c1,#a8a29e)',
};
// Solid colours for rooms (a soft tint of it marks the room's card).
export const ROOM_COLORS = { orange: '#f5a524', amber: '#f59e0b', red: '#ef4444', pink: '#ec4899', purple: '#8b5cf6', indigo: '#6366f1',
  blue: '#3b82f6', cyan: '#06b6d4', teal: '#14b8a6', green: '#22c55e', brown: '#a16207', grey: '#a8a29e' };
export const roomColor = (name) => (name ? ROOM_COLORS[name] || name : null);

const DOMAIN_COLOR = { light: 'orange', switch: 'orange', media_player: 'indigo', climate: 'red', vacuum: 'green', fan: 'cyan',
  humidifier: 'blue', sensor: 'blue', binary_sensor: 'blue', lock: 'green', cover: 'purple', camera: 'grey', script: 'purple' };

export function colorOf(name, entity) {
  if (name && COLORS[name]) return COLORS[name];
  if (name) return name; // any CSS colour
  return COLORS[DOMAIN_COLOR[String(entity || '').split('.')[0]] || 'grey'];
}

export const domainOf = (id) => String(id || '').split('.')[0];

const IDLE = ['off', 'idle', 'standby', 'unavailable', 'unknown', 'docked', 'none', 'closed', 'locked', 'not_home', 'inactive',
  'ready', 'finished', 'paused', ''];

// Whether an entity "does something" now: worth a chip in the header or a word in a room summary.
export function isActive(stateObj, now = Date.now()) {
  if (!stateObj) return false;
  const s = String(stateObj.state);
  if (stateObj.attributes.device_class === 'timestamp') {
    const t = Date.parse(s);
    return Number.isFinite(t) && t > now;
  }
  if (domainOf(stateObj.entity_id) === 'climate') return s !== 'off' && s !== 'unavailable';
  return !IDLE.includes(s.toLowerCase());
}

// "1 h 23 min" until `iso`, or '' when it is past.
export function timeLeft(iso, now = Date.now()) {
  const ms = Date.parse(iso) - now;
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const min = Math.round(ms / 60000);
  const h = Math.floor(min / 60);
  return h ? `${h} h ${min % 60} min` : `${min} min`;
}

export const clock = (date) => date.toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });

// 1 światło, 2–4 światła, 5+ świateł (and 12–14 świateł).
export function plural(n, one, few, many) {
  const t = n % 100;
  if (n === 1) return one;
  if (t % 10 >= 2 && t % 10 <= 4 && (t < 12 || t > 14)) return few;
  return many;
}

export function greeting(hour) {
  if (hour >= 5 && hour < 12) return 'Dzień dobry';
  if (hour >= 12 && hour < 18) return 'Miłego popołudnia';
  if (hour >= 18 && hour < 23) return 'Dobry wieczór';
  return 'Dobranoc';
}

export const nameOf = (hass, conf) => {
  const id = typeof conf === 'string' ? conf : conf.entity;
  const st = hass.states[id];
  return (typeof conf === 'object' && conf.name) || (st && st.attributes.friendly_name) || id;
};

export function brightnessPct(stateObj) {
  if (!stateObj || stateObj.state !== 'on') return 0;
  const b = stateObj.attributes.brightness;
  return typeof b === 'number' ? Math.max(1, Math.round((b / 255) * 100)) : 100;
}

export function dimmable(stateObj) {
  const modes = (stateObj && stateObj.attributes.supported_color_modes) || [];
  return modes.some((m) => m !== 'onoff');
}

// The light's own colour when it is a colour light, else the warm accent.
export function lightColor(stateObj) {
  const a = (stateObj && stateObj.attributes) || {};
  if (stateObj && stateObj.state === 'on' && Array.isArray(a.rgb_color) && ['hs', 'rgb', 'rgbw', 'rgbww', 'xy'].includes(a.color_mode)) {
    const [r, g, b] = a.rgb_color;
    return `rgb(${r},${g},${b})`;
  }
  return null;
}

// Entity ids from a list of strings / { entity } objects.
export const ids = (list = []) => (list || []).map((e) => (typeof e === 'string' ? e : e && e.entity)).filter(Boolean);

export function stateText(hass, stateObj) {
  if (!stateObj) return 'niedostępny';
  if (typeof hass.formatEntityState === 'function') return hass.formatEntityState(stateObj);
  const unit = stateObj.attributes.unit_of_measurement;
  return unit ? `${stateObj.state} ${unit}` : stateObj.state;
}

export function moreInfo(el, entityId) {
  el.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId }, bubbles: true, composed: true }));
}

export function navigate(path) {
  if (!path) return;
  history.pushState(null, '', path);
  window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
}

// Tap = `onTap`, press and hold = `onHold` (more-info by default).
export function bindPress(el, onTap, onHold) {
  let timer = null;
  let held = false;
  el.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    held = false;
    timer = setTimeout(() => { held = true; onHold && onHold(); }, 500);
  });
  const cancel = () => clearTimeout(timer);
  el.addEventListener('pointerup', cancel);
  el.addEventListener('pointerleave', cancel);
  el.addEventListener('pointercancel', cancel);
  el.addEventListener('contextmenu', (e) => { if (onHold) e.preventDefault(); });
  el.addEventListener('click', (e) => {
    if (held) { e.preventDefault(); e.stopPropagation(); held = false; return; }
    onTap(e);
  });
}

// A card element with the common boilerplate: config, hass, render on first hass, update after.
export class HomeCard extends (typeof HTMLElement !== 'undefined' ? HTMLElement : class {}) {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  setConfig(config) {
    this.validate(config || {});
    this._config = config || {};
    this.shadowRoot.innerHTML = '';
    if (this._hass) this.render();
  }

  validate() {}

  set hass(hass) {
    const old = this._hass;
    this._hass = live(hass, this);
    followLook(this, hass);
    if (!this._config) return;
    if (!this.shadowRoot.firstChild) this.render();
    else if (!old || this.changed(old, this._hass)) this.update();
  }

  get hass() {
    return this._hass;
  }

  // Entities this card shows; it redraws only when one of them changes.
  watched() {
    return null;
  }

  changed(old, hass) {
    const list = this.watched();
    if (!list) return true;
    return list.some((id) => old.states[id] !== hass.states[id]);
  }

  call(domain, service, data = {}, target) {
    return this._hass.callService(domain, service, data, target);
  }
}
