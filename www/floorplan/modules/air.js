// Air devices: fans / air purifiers (fan.*, e.g. Klarta via Tuya) and humidifiers (humidifier.*,
// e.g. Smartmi via Xiaomi Miio). Popup with power, modes, speed or target humidity, plus the
// device's own sensors, switches and selects.
import { registerModule } from './registry.js';
import { escapeHtml } from '../plan-render.js';
import { holdRange, paint, on as listen } from '../paint.js';
import { waiting, setSoon } from '../live.js';
import { BASE_STYLE } from './popup-style.js';
import { deviceSiblings, findSensor, siblingsHtml, bindSiblings, SIBLING_STYLE } from './device.js';
import { heroHtml, HERO_STYLE, pmColor, pmLabel, humidityColor } from './hero.js';

export const FAN_SPEED = 1;
export const FAN_OSCILLATE = 2;
export const FAN_PRESET = 8;

const MODE_NAMES = {
  auto: 'Auto', sleep: 'Sen', silent: 'Cichy', night: 'Noc', manual: 'Ręczny', favorite: 'Ulubiony', turbo: 'Turbo',
  low: 'Niski', medium: 'Średni', mid: 'Średni', high: 'Wysoki', strong: 'Mocny', smart: 'Smart', normal: 'Normalny',
  baby: 'Dziecko', comfort: 'Komfort', eco: 'Eco', boost: 'Boost', away: 'Poza domem', home: 'W domu',
};
export const modeName = (m) => MODE_NAMES[String(m).toLowerCase()] || String(m).charAt(0).toUpperCase() + String(m).slice(1);

const isPurifier = (stateObj, conf) =>
  /oczyszcz|purif|klarta|air ?pur|filtr/i.test(`${conf.name || ''} ${conf.entity} ${(stateObj && stateObj.attributes.friendly_name) || ''}`);

export function fanInfo(stateObj) {
  const a = (stateObj && stateObj.attributes) || {};
  const f = a.supported_features || 0;
  return {
    on: !!stateObj && stateObj.state === 'on',
    percentage: typeof a.percentage === 'number' ? a.percentage : null,
    step: a.percentage_step || 1,
    speed: !!(f & FAN_SPEED),
    oscillating: !!a.oscillating,
    canOscillate: !!(f & FAN_OSCILLATE),
    presets: a.preset_modes || [],
    preset: a.preset_mode || null,
  };
}

export function humidifierInfo(stateObj) {
  const a = (stateObj && stateObj.attributes) || {};
  return {
    on: !!stateObj && stateObj.state === 'on',
    current: typeof a.current_humidity === 'number' ? a.current_humidity : null,
    target: typeof a.humidity === 'number' ? a.humidity : null,
    min: typeof a.min_humidity === 'number' ? a.min_humidity : 30,
    max: typeof a.max_humidity === 'number' ? a.max_humidity : 80,
    modes: a.available_modes || [],
    mode: a.mode || null,
    action: a.action || null,
  };
}

// Current humidity: the entity's own attribute, else the device's humidity sensor.
export function currentHumidity(hass, conf) {
  const info = humidifierInfo(hass && hass.states[conf.entity]);
  if (info.current !== null) return { value: info.current, sensor: null };
  const s = findSensor(deviceSiblings(hass, conf.entity, conf.related), 'humidity');
  return s && Number.isFinite(Number(s.value)) ? { value: Number(s.value), sensor: s.id } : { value: null, sensor: null };
}

export const fanModule = {
  badge(stateObj, conf, hass) {
    if (!stateObj) return { icon: 'mdi:help', active: false, pulse: false, unavailable: true };
    const purifier = isPurifier(stateObj, conf);
    const info = fanInfo(stateObj);
    const pm = purifier && hass ? findSensor(deviceSiblings(hass, conf.entity, conf.related), 'pm25') : null;
    return {
      icon: conf.icon || (purifier ? 'mdi:air-purifier' : 'mdi:fan'),
      active: info.on,
      pulse: false,
      unavailable: stateObj.state === 'unavailable',
      anim: info.on && !purifier ? 'spin' : null,
      label: pm && pm.value !== '' ? `${Math.round(Number(pm.value))} µg` : null,
    };
  },
  tap(ctx) {
    const el = document.createElement('floorplan-fan-popup');
    el.conf = ctx.conf;
    el.hass = ctx.hass;
    ctx.card.openPopup(el, ctx.anchor);
  },
};

export const humidifierModule = {
  badge(stateObj, conf, hass) {
    if (!stateObj) return { icon: 'mdi:help', active: false, pulse: false, unavailable: true };
    const cur = hass ? currentHumidity(hass, conf).value : humidifierInfo(stateObj).current;
    return {
      icon: conf.icon || 'mdi:air-humidifier',
      active: stateObj.state === 'on',
      pulse: false,
      unavailable: stateObj.state === 'unavailable',
      label: cur === null ? null : `${Math.round(cur)}%`,
    };
  },
  tap(ctx) {
    const el = document.createElement('floorplan-humidifier-popup');
    el.conf = ctx.conf;
    el.hass = ctx.hass;
    ctx.card.openPopup(el, ctx.anchor);
  },
};

registerModule('fan', fanModule);
registerModule('humidifier', humidifierModule);

const STYLE = BASE_STYLE + SIBLING_STYLE + HERO_STYLE + `
  .speed { display:flex; align-items:center; gap:10px; }
  .speed input { flex:1; accent-color: var(--primary-color, #4fa3ff); margin:0; }
  .speed .pct { width:38px; text-align:right; font-size:.8rem; opacity:.7; }
  .temps { display:flex; align-items:center; justify-content:space-between; margin-top:14px; gap:10px; }
  .cur { font-size:.8rem; opacity:.7; }
  .cur b { display:block; font-size:1.4rem; font-weight:500; opacity:1; }
  .set { display:flex; align-items:center; gap:10px; }
  .set button { width:40px; height:40px; border-radius:50%; border:0; cursor:pointer; color:inherit; font-size:1.3rem;
                background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 8%, transparent); }
  .target { font-size:2rem; font-weight:300; min-width:3.4ch; text-align:center; }
  :host([data-off]) .temps, :host([data-off]) .speed { opacity:.45; }
`;

const AirPopup = typeof HTMLElement === 'undefined' ? null : class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  _call(domain, service, data = {}) {
    Promise.resolve(this._hass.callService(domain, service, data)).catch((err) =>
      console.warn(`floorplan-card: ${domain}.${service} failed`, err));
  }

  // Unplugged or out of range: nothing here would work.
  _lock(st) {
    const gone = !st || st.state === 'unavailable';
    this.shadowRoot.querySelectorAll('button, input').forEach((b) => { b.disabled = gone; });
  }

  _head(name, sub, on) {
    return `<div class="head"><h2>${escapeHtml(name)}<div class="sub">${escapeHtml(sub)}</div></h2>
      <button class="power main ${on ? 'on' : ''} ${waiting(this.conf.entity, 'state') ? 'wait' : ''}" aria-label="Włącz / wyłącz"></button></div>`;
  }

  _bindCommon(domain, on) {
    const root = this.shadowRoot;
    listen(root.querySelector('.power.main'), 'click', () =>
      this._call(domain, on ? 'turn_off' : 'turn_on', { entity_id: this.conf.entity }));
    bindSiblings(root, (d, s, data) => this._call(d, s, data));
  }
};

if (typeof HTMLElement !== 'undefined' && !customElements.get('floorplan-fan-popup')) {
  customElements.define('floorplan-fan-popup', class extends AirPopup {
    _render() {
      const st = this._hass.states[this.conf.entity];
      const info = fanInfo(st);
      const sib = deviceSiblings(this._hass, this.conf.entity, this.conf.related);
      const key = JSON.stringify([info, sib, st && st.state, waiting(this.conf.entity)]);
      if (key === this._key) return;
      this._key = key;
      this.toggleAttribute('data-off', !info.on);
      const name = this.conf.name || (st && st.attributes.friendly_name) || this.conf.entity;
      const gone = !st || st.state === 'unavailable';
      const sub = gone ? 'Niedostępny' : !info.on ? 'Wyłączony'
        : [info.preset && modeName(info.preset), info.percentage !== null && info.speed ? `${info.percentage}%` : null].filter(Boolean).join(' · ') || 'Włączony';
      // Hero: a purifier shows its PM2.5 (air rising through it while on), a fan its speed.
      const purifier = isPurifier(st, this.conf);
      const pm = purifier ? findSensor(sib, 'pm25') : null;
      const pmV = pm && Number.isFinite(Number(pm.value)) ? Number(pm.value) : null;
      const filter = sib.sensors.find((x) => /filter|filtr/i.test(`${x.id} ${x.name}`) && x.unit === '%') || null;
      const ring = purifier
        ? { value: pmV === null ? 0 : Math.min(1, pmV / 75), big: pmV === null ? '–' : String(Math.round(pmV)), unit: 'µg',
          caption: pmV === null ? 'PM2.5' : `PM2.5 · ${pmLabel(pmV)}`, color: pmColor(pmV), live: info.on, fx: info.on ? 'air' : null, icon: 'mdi:air-purifier' }
        : { value: (info.percentage || 0) / 100, big: info.on ? String(info.percentage ?? '') : 'wył.', unit: info.on && info.percentage !== null ? '%' : '',
          caption: 'prędkość', color: '#38bdf8', live: info.on, fx: info.on ? 'air' : null, icon: 'mdi:fan' };
      const facts = [
        { icon: 'mdi:power', name: 'Stan', value: gone ? 'niedostępny' : info.on ? 'pracuje' : 'wyłączony' },
        info.preset ? { icon: 'mdi:tune-variant', name: 'Tryb', value: modeName(info.preset) } : null,
        purifier && info.percentage !== null && info.speed ? { icon: 'mdi:fan', name: 'Prędkość', value: `${info.percentage}%` } : null,
        filter ? { icon: 'mdi:air-filter', name: 'Filtr', value: `${Math.round(Number(filter.value))}%`, warn: Number(filter.value) < 10 } : null,
      ];
      paint(this.shadowRoot, `<style>${STYLE}</style>
        ${this._head(name, sub, info.on)}
        ${heroHtml(ring, facts)}
        ${info.presets.length ? `<div class="label">Tryb</div><div class="chips">${info.presets
          .map((p) => `<button data-preset="${escapeHtml(p)}" class="${info.on && p === info.preset ? 'on' : ''}">${escapeHtml(modeName(p))}</button>`)
          .join('')}</div>` : ''}
        ${info.speed ? `<div class="label">Prędkość</div><div class="speed">
          <input type="range" class="pct-in" min="0" max="100" step="${info.step}" value="${info.percentage || 0}" aria-label="Prędkość">
          <span class="pct">${info.percentage || 0}%</span></div>` : ''}
        ${info.canOscillate ? `<div class="label">Ruch</div><div class="opts"><div class="opt"><span>Oscylacja</span>
          <button class="power osc ${info.oscillating ? 'on' : ''}" aria-label="Oscylacja"></button></div></div>` : ''}
        ${siblingsHtml(sib, { skipSensors: [pm && pm.id, filter && filter.id].filter(Boolean) })}`);
      this._bindCommon('fan', info.on);
      const root = this.shadowRoot;
      root.querySelectorAll('button[data-preset]').forEach((b) =>
        listen(b, 'click', () => this._call('fan', 'set_preset_mode', { entity_id: this.conf.entity, preset_mode: b.dataset.preset })));
      const range = root.querySelector('.pct-in');
      if (range) {
        holdRange(range, () => { this._key = null; this._render(); });
        listen(range, 'input', () => (root.querySelector('.pct').textContent = `${range.value}%`));
        listen(range, 'change', () => {
          this._key = null;
          this._call('fan', 'set_percentage', { entity_id: this.conf.entity, percentage: Number(range.value) });
        });
      }
      const osc = root.querySelector('.osc');
      if (osc) listen(osc, 'click', () => this._call('fan', 'oscillate', { entity_id: this.conf.entity, oscillating: !info.oscillating }));
      this._lock(st);
    }
  });
}

if (typeof HTMLElement !== 'undefined' && !customElements.get('floorplan-humidifier-popup')) {
  customElements.define('floorplan-humidifier-popup', class extends AirPopup {
    _render() {
      const st = this._hass.states[this.conf.entity];
      const info = humidifierInfo(st);
      const cur = currentHumidity(this._hass, this.conf);
      const sib = deviceSiblings(this._hass, this.conf.entity, this.conf.related);
      const shown = info.target;
      const key = JSON.stringify([info, cur, sib, shown, st && st.state, waiting(this.conf.entity)]);
      if (key === this._key) return;
      this._key = key;
      this.toggleAttribute('data-off', !info.on);
      const name = this.conf.name || (st && st.attributes.friendly_name) || this.conf.entity;
      const act = { humidifying: 'Nawilża', drying: 'Osusza', idle: 'Czeka', off: 'Wyłączony' };
      const gone = !st || st.state === 'unavailable';
      const sub = gone ? 'Niedostępny' : !info.on ? 'Wyłączony'
        : [info.mode && modeName(info.mode), info.action && act[info.action]].filter(Boolean).join(' · ') || 'Włączony';
      const water = sib.sensors.find((x) => /water|woda|tank|zbiornik/i.test(`${x.id} ${x.name}`) && x.unit === '%') || null;
      const waterV = water && Number.isFinite(Number(water.value)) ? Number(water.value) : null;
      const ring = {
        value: cur.value === null ? 0 : cur.value / 100, big: cur.value === null ? '–' : String(Math.round(cur.value)), unit: '%',
        caption: 'wilgotność', color: humidityColor(cur.value), live: info.on, fx: info.on && info.action !== 'idle' ? 'drops' : null,
        water: waterV === null ? null : waterV / 100, icon: 'mdi:water-percent',
      };
      const facts = [
        { icon: 'mdi:power', name: 'Stan', value: gone ? 'niedostępny' : !info.on ? 'wyłączony' : (info.action && act[info.action]) || 'włączony' },
        shown === null ? null : { icon: 'mdi:target', name: 'Cel', value: `${shown}%` },
        info.mode ? { icon: 'mdi:tune-variant', name: 'Tryb', value: modeName(info.mode) } : null,
        waterV === null ? null : { icon: 'mdi:cup-water', name: 'Woda', value: `${Math.round(waterV)}%`, warn: waterV < 15 },
      ];
      paint(this.shadowRoot, `<style>${STYLE}</style>
        ${this._head(name, sub, info.on)}
        ${heroHtml(ring, facts)}
        <div class="temps">
          <div class="cur">Ustaw wilgotność</div>
          ${shown === null ? '' : `<div class="set">
            <button class="minus" aria-label="Mniej">−</button><span class="target">${shown}%</span>
            <button class="plus" aria-label="Więcej">+</button></div>`}
        </div>
        ${info.modes.length ? `<div class="label">Tryb</div><div class="chips">${info.modes
          .map((m) => `<button data-mode="${escapeHtml(m)}" class="${m === info.mode ? 'on' : ''}">${escapeHtml(modeName(m))}</button>`)
          .join('')}</div>` : ''}
        ${siblingsHtml(sib, { skipSensors: [cur.sensor, water && water.id].filter(Boolean) })}`);
      this._bindCommon('humidifier', info.on);
      const root = this.shadowRoot;
      const bump = (dir) => {
        const now = humidifierInfo(this._hass.states[this.conf.entity]);
        setSoon(this._hass, this, this.conf.entity, 'humidity', Math.max(now.min, Math.min(now.max, now.target + dir * 5)),
          (humidity) => this._call('humidifier', 'set_humidity', { entity_id: this.conf.entity, humidity }));
      };
      const minus = root.querySelector('.minus');
      if (minus) {
        listen(minus, 'click', () => bump(-1));
        listen(root.querySelector('.plus'), 'click', () => bump(1));
      }
      root.querySelectorAll('button[data-mode]').forEach((b) =>
        listen(b, 'click', () => this._call('humidifier', 'set_mode', { entity_id: this.conf.entity, mode: b.dataset.mode })));
      this._lock(st);
    }
  });
}
