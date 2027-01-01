// Vacuum module (e.g. Roborock): animated badge while cleaning, popup with controls and room cleaning.
import { registerModule } from './registry.js';
import { escapeHtml } from '../plan-render.js';
import { paint, on } from '../paint.js';
import { waiting } from '../live.js';
import { BASE_STYLE } from './popup-style.js';
import { heroHtml, HERO_STYLE, batteryColor } from './hero.js';
import { deviceSiblings } from './device.js';

const STATUS = {
  cleaning: 'Sprząta', docked: 'W stacji', returning: 'Wraca do stacji', paused: 'Pauza',
  idle: 'Bezczynny', error: 'Błąd', unavailable: 'Niedostępny',
};

const FAN_SPEEDS = {
  off: 'Wył.', quiet: 'Cicha', silent: 'Cicha', gentle: 'Delikatna', balanced: 'Zrównoważona', standard: 'Standard',
  medium: 'Średnia', turbo: 'Turbo', strong: 'Mocna', max: 'Max', max_plus: 'Max+', 'max+': 'Max+', custom: 'Własna',
  smart_mode: 'Smart', auto: 'Auto', mopping: 'Mopowanie',
};
export const fanSpeedName = (f) => FAN_SPEEDS[String(f).toLowerCase()] || String(f).charAt(0).toUpperCase() + String(f).slice(1);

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

// --- Room (segment) cleaning, Roborock style -------------------------------------------

export const normName = (s) =>
  String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'l')
    .toLowerCase().replace(/\s+/g, ' ').trim();

// roborock.get_maps response → [{ segment, name, map }]. HA returns it keyed by entity id.
export function parseMaps(response, entity) {
  const r = (response && (response[entity] || response)) || {};
  const out = [];
  for (const m of r.maps || []) {
    for (const [seg, name] of Object.entries(m.rooms || {})) out.push({ segment: Number(seg), name, map: m.name || '' });
  }
  return out;
}

// Rooms the vacuum can clean: [{ segment, name, roomId }].
// conf.rooms ({ planRoomId: segmentId }) wins; other segments are matched to plan rooms by name.
export function vacuumRooms(planRooms, conf, segments = []) {
  const byId = new Map(planRooms.map((r) => [r.id, r]));
  const out = [];
  const seen = new Set();
  for (const [roomId, seg] of Object.entries(conf.rooms || {})) {
    const segment = Number(seg);
    if (!Number.isFinite(segment) || seen.has(segment)) continue;
    seen.add(segment);
    const room = byId.get(roomId);
    out.push({ segment, roomId: room ? roomId : null, name: room ? room.name : roomId });
  }
  const taken = new Set(out.map((r) => r.roomId));
  const rest = segments.filter((x) => !seen.has(x.segment) && seen.add(x.segment));
  const match = new Map();
  // Exact name first ("Łazienka" = "lazienka"), then prefix ("Salon" ~ "Salon z aneksem").
  const passes = [(a, b) => a === b, (a, b) => a.startsWith(b + ' ') || b.startsWith(a + ' ')];
  for (const same of passes) {
    for (const x of rest) {
      if (match.has(x.segment)) continue;
      const room = planRooms.find((r) => !taken.has(r.id) && r.name && same(normName(r.name), normName(x.name)));
      if (room) { taken.add(room.id); match.set(x.segment, room); }
    }
  }
  for (const x of rest) {
    const room = match.get(x.segment);
    out.push({ segment: x.segment, roomId: room ? room.id : null, name: room ? room.name : x.name });
  }
  const order = (r) => (r.roomId ? planRooms.findIndex((p) => p.id === r.roomId) : 1e6);
  return out.sort((a, b) => order(a) - order(b));
}

// Same command HA's Roborock integration sends for segment cleaning.
export function segmentCleanCall(entity, segments, repeat = 1) {
  const params = { segments: [...segments] };
  if (repeat > 1) params.repeat = repeat;
  return ['vacuum', 'send_command', { entity_id: entity, command: 'app_segment_clean', params: [params] }];
}

export async function fetchSegments(hass, entity, timeoutMs = 10000) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`brak odpowiedzi po ${Math.round(timeoutMs / 1000)} s`)), timeoutMs);
  });
  let res;
  try {
    res = await Promise.race([hass.callWS({
      type: 'call_service', domain: 'roborock', service: 'get_maps',
      target: { entity_id: entity }, return_response: true,
    }), timeout]);
  } finally {
    clearTimeout(timer);
  }
  return parseMaps(res && res.response, entity);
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
    el.card = ctx.card;
    el.hass = ctx.hass;
    if (ctx.card.openPopup(el, ctx.anchor)) el.load();
  },
};

registerModule('vacuum', vacuumModule);

const STYLE = BASE_STYLE + HERO_STYLE + `
  .bat { display:flex; align-items:center; gap:6px; font-size:.8rem; opacity:.8; }
  .bat .bar { width:28px; height:12px; border:1.5px solid currentColor; border-radius:3px; position:relative; }
  .bat .bar i { position:absolute; left:1px; top:1px; bottom:1px; background:#4ade80; border-radius:1px; }
  .bat .bar.low i { background:#f87171; }
  .hint { font-size:.75rem; opacity:.55; margin:-2px 0 8px; }
  .rooms-row { display:flex; gap:8px; margin-top:10px; align-items:center; }
  .rooms-row .go { flex:1; font:inherit; border:0; border-radius:12px; padding:10px; cursor:pointer;
                   background: var(--primary-color, #4fa3ff); color:var(--home-on-accent, #fff); font-size:.85rem; }
  .rooms-row .go:disabled { opacity:.35; cursor:default; }
  .chips button.rep { padding:6px 10px; }
  .msg { font-size:.8rem; opacity:.6; }
`;

if (typeof HTMLElement !== 'undefined' && !customElements.get('floorplan-vacuum-popup')) {
  class FloorplanVacuumPopup extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._segments = null; // null = loading
      this._sel = new Set();
      this._repeat = 1;
    }

    set hass(hass) {
      this._hass = hass;
      this._render();
    }

    async load() {
      if (this.card && this.card.setRoomPicker) {
        this.card.setRoomPicker((roomId) => {
          const r = this._rooms().find((x) => x.roomId === roomId);
          if (r) this._toggle(r.segment);
        });
      }
      try {
        this._segments = await fetchSegments(this._hass, this.conf.entity);
      } catch (err) {
        console.info('floorplan-card: roborock.get_maps unavailable', err);
        this._segments = [];
        this._segError = (err && (err.message || err.code)) || String(err);
      }
      this._key = null;
      this._render();
    }

    onPopupClose() {
      if (this.card && this.card.setRoomPicker) {
        this.card.setRoomPicker(null);
        this.card.highlightRooms([]);
      }
    }

    _rooms() {
      return vacuumRooms((this.card && this.card.planRooms) || [], this.conf, this._segments || []);
    }

    _toggle(segment) {
      if (this._sel.has(segment)) this._sel.delete(segment);
      else this._sel.add(segment);
      this._key = null;
      this._render();
    }

    _call(service, data = {}) {
      Promise.resolve(this._hass.callService('vacuum', service, { entity_id: this.conf.entity, ...data })).catch((err) =>
        console.warn('floorplan-card: vacuum call failed', err));
    }

    _roomsHtml() {
      const rooms = this._rooms();
      if (this._segments === null && !rooms.length) return '<div class="label">Sprzątaj pokoje</div><div class="msg">Ładowanie pokoi…</div>';
      if (!rooms.length) {
        const why = this._segError
          ? `Nie udało się pobrać pokoi z odkurzacza (roborock.get_maps: ${escapeHtml(this._segError)}).`
          : 'Odkurzacz nie zwrócił żadnych pokoi – czy mapa w aplikacji Roborock ma podzielone pokoje?';
        return `<div class="label">Sprzątaj pokoje</div><div class="msg rooms-msg">${why}
          Możesz przypisać pokoje ręcznie w edytorze karty: wiersz odkurzacza → „Pokoje do sprzątania”.</div>`;
      }
      const n = this._sel.size;
      return `<div class="label">Sprzątaj pokoje</div>
        <div class="hint">Kliknij pokoje tutaj albo na planie.</div>
        <div class="chips rooms">${rooms
          .map((r) => `<button data-seg="${r.segment}" class="${this._sel.has(r.segment) ? 'on' : ''}">${escapeHtml(r.name)}</button>`)
          .join('')}</div>
        <div class="rooms-row">
          <div class="chips"><button class="rep ${this._repeat > 1 ? 'on' : ''}" title="Dwa przejścia">2×</button></div>
          <button class="go" ${n && (this._hass.states[this.conf.entity] || {}).state !== 'unavailable' ? '' : 'disabled'}>${n ? `Sprzątaj zaznaczone (${n})` : 'Zaznacz pokoje'}</button>
        </div>`;
    }

    _render() {
      const st = this._hass.states[this.conf.entity];
      const info = vacuumInfo(st);
      const wait = waiting(this.conf.entity, 'state');
      const off = !st || st.state === 'unavailable';
      const sib = deviceSiblings(this._hass, this.conf.entity, this.conf.related);
      const pick = (re) => sib.sensors.find((x) => re.test(x.id) && x.value !== '' && !/unknown|unavailable/.test(x.value)) || null;
      const area = pick(/cleaning_area$/);
      const time = pick(/cleaning_time$/);
      const key = JSON.stringify([info, wait, off, area && area.value, time && time.value]);
      if (key === this._key) return;
      const rooms = this._rooms();
      if (this.card && this.card.highlightRooms) {
        this.card.highlightRooms(rooms.filter((r) => this._sel.has(r.segment) && r.roomId).map((r) => r.roomId));
      }
      this._key = key;
      const name = this.conf.name || (st && st.attributes.friendly_name) || this.conf.entity;
      const b = (svc, icon, label, primary = false) =>
        `<button data-svc="${svc}" ${off ? 'disabled' : ''} class="${primary ? 'primary' : ''}"><ha-icon icon="${icon}"></ha-icon>${label}</button>`;
      // Hero: the battery as a ring, a comet circling it while the robot cleans.
      const fmt = (s) => `${Math.round(Number(s.value) * 10) / 10 || s.value}${s.unit ? ` ${s.unit}` : ''}`;
      const ring = {
        value: (info.battery ?? 0) / 100, big: info.battery === null ? '–' : String(info.battery), unit: info.battery === null ? '' : '%',
        caption: 'bateria', color: batteryColor(info.battery), live: info.cleaning, sweep: info.cleaning,
        icon: info.cleaning ? 'mdi:robot-vacuum-variant' : 'mdi:robot-vacuum',
      };
      const facts = [
        { icon: info.docked ? 'mdi:home-lightning-bolt-outline' : 'mdi:information-outline', name: 'Stan', value: info.status },
        info.fanSpeed ? { icon: 'mdi:fan', name: 'Moc', value: fanSpeedName(info.fanSpeed) } : null,
        area ? { icon: 'mdi:texture-box', name: 'Powierzchnia', value: fmt(area) } : null,
        time ? { icon: 'mdi:timer-outline', name: 'Czas', value: fmt(time) } : null,
      ];
      paint(this.shadowRoot, `<style>${STYLE}</style>
        <div class="head"><h2>${escapeHtml(name)}<div class="sub status">${escapeHtml(info.status)}${wait ? ' · wysłano…' : ''}</div></h2></div>
        ${heroHtml(ring, facts)}
        <div class="label">Sterowanie</div>
        <div class="btns">
          ${info.cleaning ? b('pause', 'mdi:pause', 'Pauza', true) : b('start', 'mdi:play', 'Start', true)}
          ${b('stop', 'mdi:stop', 'Stop')}
          ${b('return_to_base', 'mdi:home-import-outline', 'Do stacji')}
          ${b('locate', 'mdi:map-marker-radius', this._located ? 'Wysłano' : 'Zlokalizuj')}
        </div>
        ${info.fanSpeeds.length ? `<div class="label">Moc ssania</div><div class="chips">${info.fanSpeeds
          .map((f) => `<button data-fan="${escapeHtml(f)}" class="${f === info.fanSpeed ? 'on' : ''}">${escapeHtml(fanSpeedName(f))}</button>`)
          .join('')}</div>` : ''}
        ${this._roomsHtml()}`);
      this.shadowRoot.querySelectorAll('button[data-svc]').forEach((btn) =>
        on(btn, 'click', () => {
          this._call(btn.dataset.svc);
          if (btn.dataset.svc !== 'locate') return;
          // The robot only beeps: say that the command went out.
          const show = (v) => { this._located = v; this._key = null; this._render(); };
          show(true);
          clearTimeout(this._locTimer);
          this._locTimer = setTimeout(() => show(false), 3000);
        }));
      this.shadowRoot.querySelectorAll('button[data-seg]').forEach((btn) =>
        on(btn, 'click', () => this._toggle(Number(btn.dataset.seg))));
      const rep = this.shadowRoot.querySelector('.rep');
      if (rep) on(rep, 'click', () => { this._repeat = this._repeat > 1 ? 1 : 2; this._key = null; this._render(); });
      const go = this.shadowRoot.querySelector('.go');
      if (go) on(go, 'click', () => {
        const segs = rooms.filter((r) => this._sel.has(r.segment)).map((r) => r.segment);
        const [d, svc, data] = segmentCleanCall(this.conf.entity, segs, this._repeat);
        Promise.resolve(this._hass.callService(d, svc, data)).catch((err) => console.warn('floorplan-card: segment clean failed', err));
        this._sel.clear();
        this._key = null;
        this._render();
      });
      this.shadowRoot.querySelectorAll('button[data-fan]').forEach((btn) =>
        on(btn, 'click', () => this._call('set_fan_speed', { fan_speed: btn.dataset.fan })));
    }
  }
  customElements.define('floorplan-vacuum-popup', FloorplanVacuumPopup);
}
