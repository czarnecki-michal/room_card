// Rooms at a glance: one row per room with what is on, the temperature, a lights button and,
// where the room has one, a vacuum button that cleans just this room.
import { on, paint } from '../paint.js';
import {
  BASE, HomeCard, escapeHtml, colorOf, isActive, ids, nameOf, plural, navigate, moreInfo, domainOf, bindPress,
} from './common.js';
import { fetchSegments, segmentCleanCall, normName } from '../modules/vacuum.js';

const num = (hass, id, digits = 1) => {
  const st = id && hass.states[id];
  const v = st ? Number(st.state) : NaN;
  return Number.isFinite(v) ? v.toFixed(digits).replace('.', ',') : null;
};

const VACUUM_WORDS = { cleaning: 'sprząta', returning: 'wraca do stacji', paused: 'wstrzymany', error: 'błąd' };

// Humidity worth a word: only outside the comfortable range (`humidity_range`, default 35–60 %).
export function humidityNote(hass, room) {
  const st = room.humidity && hass.states[room.humidity];
  const v = st ? Number(st.state) : NaN;
  if (!Number.isFinite(v)) return null;
  const [lo, hi] = Array.isArray(room.humidity_range) ? room.humidity_range.map(Number) : [35, 60];
  const pct = `${Math.round(v)}%`;
  if (v < lo) return { text: `${pct} · sucho`, level: 'low' };
  if (v > hi) return { text: `${pct} · wilgotno`, level: 'high' };
  return room.humidity_always ? { text: `${pct} wilg.`, level: 'ok' } : null;
}

// Everything a room row shows.
export function roomInfo(hass, room) {
  const lights = ids(room.lights).filter((id) => hass.states[id]);
  const on = lights.filter((id) => hass.states[id].state === 'on');
  const parts = [];
  if (on.length) parts.push(`${on.length} ${plural(on.length, 'światło', 'światła', 'świateł')}`);
  for (const id of ids(room.media)) {
    const st = hass.states[id];
    if (st && st.state === 'playing') parts.push(`${nameOf(hass, id)} gra`);
  }
  for (const conf of room.devices || []) {
    const id = typeof conf === 'string' ? conf : conf.entity;
    const st = hass.states[id];
    if (!st || !isActive(st)) continue;
    const name = nameOf(hass, conf);
    if (domainOf(id) === 'climate') {
      if (st.attributes.hvac_action === 'heating') parts.push(`${name} grzeje`);
      else if (st.attributes.hvac_action === 'cooling' || st.state === 'cool') parts.push(`${name} chłodzi`);
    } else parts.push(`${name} ${{ vacuum: 'sprząta', fan: 'działa', humidifier: 'działa', media_player: 'włączony' }[domainOf(id)] || 'wł.'}`);
  }
  const vac = room.vacuum && hass.states[room.vacuum];
  const vacuum = vac ? {
    entity: room.vacuum,
    state: vac.state,
    busy: ['cleaning', 'returning'].includes(vac.state),
    battery: typeof vac.attributes.battery_level === 'number' ? vac.attributes.battery_level : null,
  } : null;
  if (vacuum && VACUUM_WORDS[vac.state]) parts.push(`Odkurzacz ${VACUUM_WORDS[vac.state]}`);
  const temp = num(hass, room.temperature);
  const hum = num(hass, room.humidity, 0);
  return {
    lights, on, vacuum,
    active: parts.length > 0,
    summary: parts.length ? parts.join(' · ') : lights.length ? 'Cisza, światła zgaszone' : 'Cisza',
    temp: temp != null ? `${temp}°` : '',
    hum: hum != null ? `${hum}%` : '',
    humNote: humidityNote(hass, room),
  };
}

// The Roborock segment of `room`: from the config, else matched by name to the vacuum's rooms.
export function roomSegment(room, segments) {
  if (room.vacuum_segment != null) return Number(room.vacuum_segment);
  const want = normName(room.vacuum_room || room.name);
  const hit = segments.find((s) => normName(s.name) === want)
    || segments.find((s) => normName(s.name).startsWith(want + ' ') || want.startsWith(normName(s.name) + ' '));
  return hit ? hit.segment : null;
}

// The vacuum does not know the room: say so instead of cleaning the whole home.
export function unknownRoom(room, segments) {
  const known = (segments || []).map((s) => s.name).filter(Boolean);
  return `nie znam pokoju „${room.vacuum_room || room.name}”${known.length ? ` (na mapie: ${known.join(', ')})` : ', mapa jest niedostępna'}. Wpisz \`vacuum_segment\` albo \`vacuum_room\`.`;
}

const STYLE = BASE + `
  .list { display:flex; flex-direction:column; gap:2px; margin: 0 -8px; }
  .room { display:flex; align-items:center; gap:12px; padding:8px; border-radius:16px; cursor:pointer; transition: background .15s; }
  .room:hover { background: var(--home-tile, rgba(127,127,127,.07)); }
  .room .dot { border-radius: 12px; width:38px; height:38px; }
  /* Active rooms: a soft tint, not a full colour block. */
  .room .dot.on { background: color-mix(in srgb, var(--h-accent) 16%, transparent); color: var(--h-accent-text, color-mix(in srgb, var(--h-accent) 85%, #000)); box-shadow:none; }
  .meta { flex:1; min-width:0; }
  .meta b { display:block; font-size:.9em; font-weight:600; }
  .meta small { display:block; font-size:.74em; color: var(--h-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .clim { text-align:right; font-size:.82em; font-weight:600; font-variant-numeric: tabular-nums; }
  .clim small { display:block; font-weight:400; font-size:.7em; color: var(--h-muted); }
  .btn { height:34px; min-width:34px; border-radius:17px; display:flex; align-items:center; justify-content:center; gap:6px; flex:none;
         background: rgba(127,127,127,.1); color: var(--h-muted); transition: background .15s, color .15s, padding .15s; font-size:.74em; font-weight:600; }
  .btn:hover { background: rgba(127,127,127,.18); }
  .btn ha-icon { --mdc-icon-size:18px; }
  .btn.on { background: color-mix(in srgb, var(--h-accent) 20%, transparent); color: var(--h-accent-text, var(--h-accent)); }
  .btn .n { font-variant-numeric: tabular-nums; }
  .btn.lights.on { padding: 0 10px 0 8px; }
  .btn.confirm { padding: 0 12px 0 10px; background: var(--h-accent); color: var(--home-on-accent, #fff); }
  .btn.busy { opacity:.6; pointer-events:none; }
  .btn.vac.on ha-icon { animation: wiggle 1.6s ease-in-out infinite; }
  @keyframes wiggle { 0%,100% { transform: rotate(-8deg); } 50% { transform: rotate(8deg); } }
  .err { font-size:.72em; color:#dc2626; padding: 2px 8px 6px 58px; }
`;

if (typeof HTMLElement !== 'undefined' && !customElements.get('home-rooms-card')) {
  class HomeRoomsCard extends HomeCard {
    static getStubConfig() {
      return { title: 'Pokoje', rooms: [{ name: 'Salon', icon: 'mdi:sofa', lights: [] }] };
    }

    validate(config) {
      if (!Array.isArray(config.rooms) || !config.rooms.length) throw new Error('Podaj pokoje w `rooms`');
    }

    getCardSize() {
      return 1 + this._config.rooms.length;
    }

    watched() {
      return this._config.rooms.flatMap((r) => [...ids(r.lights), ...ids(r.media), ...ids(r.devices), r.temperature, r.humidity, r.vacuum].filter(Boolean));
    }

    render() {
      this.shadowRoot.innerHTML = `<style>${STYLE}</style>
        <div class="card"><div class="card-head"><h2>${escapeHtml(this._config.title || 'Pokoje')}</h2><span class="n"></span></div>
        <div class="list"></div></div>`;
      this._confirm = null;
      this._error = null;
      this.update();
    }

    update() {
      const hass = this._hass;
      const rooms = this._config.rooms.map((r) => ({ r, info: roomInfo(hass, r) }));
      const active = rooms.filter((x) => x.info.active).length;
      this.shadowRoot.querySelector('.n').textContent = active ? `${active} ${plural(active, 'aktywny', 'aktywne', 'aktywnych')}` : '';
      const key = JSON.stringify([rooms.map((x) => x.info), this._confirm, this._error]);
      if (key === this._key) return;
      this._key = key;
      const list = this.shadowRoot.querySelector('.list');
      this._rooms = rooms;
      paint(list, rooms.map(({ r, info }, i) => {
        const v = info.vacuum;
        const confirm = this._confirm === i;
        return `
        <div class="room ${info.active ? 'active' : ''}" data-i="${i}" role="button" tabindex="0">
          <span class="dot ${info.active ? 'on' : ''}" style="${r.color && info.active ? `background:${escapeHtml(colorOf(r.color))};color:#fff` : ''}"><ha-icon icon="${escapeHtml(r.icon || 'mdi:door')}"></ha-icon></span>
          <span class="meta"><b>${escapeHtml(r.name)}</b><small>${escapeHtml(info.summary)}</small></span>
          ${info.temp ? `<span class="clim">${info.temp}${info.hum ? `<small>${info.hum}</small>` : ''}</span>` : ''}
          ${v ? `<button class="btn vac ${v.busy ? 'on' : ''} ${confirm ? 'confirm' : ''}" title="${v.busy ? 'Odeślij do stacji' : `Posprzątaj: ${escapeHtml(r.name)}`} (przytrzymaj: więcej)">
              <ha-icon icon="${v.busy ? 'mdi:home-import-outline' : 'mdi:robot-vacuum'}"></ha-icon>${confirm ? 'Sprzątać?' : ''}</button>` : ''}
          ${info.lights.length ? `<button class="btn lights ${info.on.length ? 'on' : ''}" title="${info.on.length ? 'Zgaś' : 'Zapal'} światła">
              <ha-icon icon="mdi:lightbulb${info.on.length ? '-on' : '-outline'}"></ha-icon>${info.on.length ? `<span class="n">${info.on.length}</span>` : ''}</button>` : ''}
        </div>${this._error && this._error.i === i ? `<div class="err">${escapeHtml(this._error.text)}</div>` : ''}`;
      }).join(''));
      list.querySelectorAll('.room').forEach((el) => {
        const i = Number(el.dataset.i);
        const { r, info } = rooms[i];
        on(el, 'click', () => {
          if (r.navigation_path) navigate(r.navigation_path);
          else if (r.temperature) moreInfo(this, r.temperature);
        });
        const btn = el.querySelector('.lights');
        if (btn) on(btn, 'click', (e) => {
          e.stopPropagation();
          const off = info.on.length > 0;
          this.call('light', off ? 'turn_off' : 'turn_on', {}, { entity_id: off ? info.on : info.lights });
        });
        const vac = el.querySelector('.vac');
        if (vac && !vac._bound) {
          vac._bound = true;
          vac.addEventListener('pointerdown', (e) => e.stopPropagation());
          const now = () => Number(vac.closest('.room').dataset.i); // rows move when a message comes between them
          bindPress(vac, (e) => { e.stopPropagation(); const n = now(); this._vacuumTap(n, this._rooms[n].r, this._rooms[n].info.vacuum, vac); }, () => moreInfo(this, this._rooms[now()].r.vacuum));
        }
      });
    }

    // First tap asks, second tap starts cleaning this room; while busy, a tap sends it home.
    async _vacuumTap(i, room, v, btn) {
      this._error = null;
      if (v.busy) {
        this._confirm = null;
        this.call('vacuum', 'return_to_base', {}, { entity_id: v.entity });
        return;
      }
      if (this._confirm !== i) {
        this._confirm = i;
        clearTimeout(this._confirmTimer);
        this._confirmTimer = setTimeout(() => { this._confirm = null; this.update(); }, 4000);
        this.update();
        return;
      }
      this._confirm = null;
      clearTimeout(this._confirmTimer);
      btn.classList.add('busy');
      try {
        let segment = room.vacuum_segment != null ? Number(room.vacuum_segment) : null;
        if (segment == null && room.vacuum_room !== false) {
          this._segments = this._segments || {};
          if (!(this._segments[v.entity] || []).length) this._segments[v.entity] = await fetchSegments(this._hass, v.entity).catch(() => []);
          segment = roomSegment(room, this._segments[v.entity]);
        }
        if (segment != null) {
          const [d, s, data] = segmentCleanCall(v.entity, [segment]);
          await this._hass.callService(d, s, data);
        } else if (room.vacuum_room === false) {
          await this._hass.callService('vacuum', 'start', {}, { entity_id: v.entity });
        } else throw new Error(unknownRoom(room, this._segments[v.entity]));
      } catch (err) {
        this._error = { i, text: `Odkurzacz: ${(err && err.message) || err}` };
      }
      btn.classList.remove('busy');
      this._key = null;
      this.update();
    }
  }
  customElements.define('home-rooms-card', HomeRoomsCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'home-rooms-card', name: 'Home – pokoje', description: 'Lista pokoi: co działa, temperatura, światła i odkurzacz jednym kliknięciem' });
}
