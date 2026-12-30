// One room in one card: header with temperature, a 24 h graph, light tiles, thermostats,
// devices and a vacuum button that cleans just this room.
import {
  BASE, HomeCard, escapeHtml, ids, nameOf, moreInfo, bindPress, domainOf, stateText, isActive, roomColor,
} from './common.js';
import { roomInfo, roomSegment, unknownRoom } from './rooms-card.js';
import { fetchSegments, segmentCleanCall, vacuumInfo } from '../modules/vacuum.js';
import './lights-card.js';

// History API (minimal response) → [[ms, value], ...].
export function historyPoints(list) {
  return (list || []).map((p) => [Math.round((p.lu || p.last_updated_ts || Date.parse(p.last_updated) / 1000) * 1000), Number(p.s ?? p.state)])
    .filter(([t, v]) => Number.isFinite(t) && Number.isFinite(v));
}

// Value of the step series at time t (the last reading before it).
function valueAt(points, t) {
  let v = points[0][1];
  for (const [pt, pv] of points) { if (pt > t) break; v = pv; }
  return v;
}

// Readings → `buckets` evenly spaced averages between `from` and `to`: no sensor jitter, no gaps.
export function smoothSeries(points, from, to, buckets = 48, window = 1) {
  if (points.length < 2 || to <= from) return points;
  const step = (to - from) / buckets;
  const out = [];
  for (let i = 0; i < buckets; i++) {
    let sum = 0;
    for (let k = 0; k < 4; k++) sum += valueAt(points, from + step * (i + (k + 0.5) / 4));
    out.push([from + step * (i + 0.5), sum / 4]);
  }
  // A moving average over `window` buckets takes the last of the jitter out.
  const half = Math.floor(window / 2);
  const avg = half ? out.map(([t], i) => {
    const part = out.slice(Math.max(0, i - half), i + half + 1);
    return [t, part.reduce((a, p) => a + p[1], 0) / part.length];
  }) : out;
  return [[from, avg[0][1]], ...avg, [to, avg[avg.length - 1][1]]];
}

// A smooth curve through pixel points that never overshoots (monotone cubic, Fritsch–Carlson).
export function monotonePath(pts) {
  const n = pts.length;
  if (n < 2) return '';
  const f = (v) => v.toFixed(1);
  if (n === 2) return `M${f(pts[0][0])},${f(pts[0][1])} L${f(pts[1][0])},${f(pts[1][1])}`;
  const dx = []; const m = [];
  for (let i = 0; i < n - 1; i++) { dx.push(pts[i + 1][0] - pts[i][0]); m.push((pts[i + 1][1] - pts[i][1]) / (dx[i] || 1)); }
  const t = [m[0]];
  for (let i = 1; i < n - 1; i++) t.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2);
  t.push(m[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { t[i] = 0; t[i + 1] = 0; continue; }
    const a = t[i] / m[i]; const b = t[i + 1] / m[i]; const s = a * a + b * b;
    if (s > 9) { const k = 3 / Math.sqrt(s); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; }
  }
  let d = `M${f(pts[0][0])},${f(pts[0][1])}`;
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3;
    d += ` C${f(pts[i][0] + h)},${f(pts[i][1] + t[i] * h)} ${f(pts[i + 1][0] - h)},${f(pts[i + 1][1] - t[i + 1] * h)} ${f(pts[i + 1][0])},${f(pts[i + 1][1])}`;
  }
  return d;
}

// Points → a smooth SVG path in a w × h box (time on x from `from` to `to`).
export function sparkPath(points, w, h, from, to, pad = 3, buckets = 24, minSpan = 0) {
  if (points.length < 2) return '';
  const series = buckets ? smoothSeries(points, from, to, buckets, 3) : [...points, [to, points[points.length - 1][1]]];
  const vals = series.map((p) => p[1]);
  // `minSpan`: the least range the height stands for, so a wobble of 0.3° does not look like a jump.
  const [lo, hi] = [Math.min(...vals), Math.max(...vals)];
  const span = Math.max(hi - lo, minSpan) || 1;
  const min = hi - lo < span ? (lo + hi - span) / 2 : lo;
  const x = (t) => ((Math.max(from, t) - from) / (to - from)) * w;
  const y = (v) => h - pad - ((v - min) / span) * (h - pad * 2);
  return monotonePath(series.map(([t, v]) => [x(t), y(v)]));
}

export function climateRow(hass, conf) {
  const id = typeof conf === 'string' ? conf : conf.entity;
  const st = hass.states[id];
  if (!st) return null;
  const a = st.attributes;
  const action = { heating: 'grzeje', cooling: 'chłodzi', idle: 'czeka', off: 'wyłączony', drying: 'osusza', fan: 'nawiew' }[a.hvac_action]
    || (st.state === 'off' ? 'wyłączony' : stateText(hass, st));
  return {
    entity: id,
    name: nameOf(hass, conf),
    icon: (typeof conf === 'object' && conf.icon) || (st.state === 'cool' ? 'mdi:snowflake' : 'mdi:radiator'),
    current: a.current_temperature,
    target: a.temperature,
    step: a.target_temp_step || (a.temperature % 1 ? 0.5 : 0.5),
    min: a.min_temp ?? 5,
    max: a.max_temp ?? 35,
    off: st.state === 'off',
    active: ['heating', 'cooling', 'drying'].includes(a.hvac_action) || (!a.hvac_action && st.state !== 'off'),
    action,
  };
}

const fmt = (v) => (v == null ? '–' : String(Math.round(v * 10) / 10).replace('.', ','));

const STYLE = BASE + `
  .card { padding:16px; display:flex; flex-direction:column; gap:12px; position:relative; overflow:hidden; }
  /* The room's colour: a soft wash at the top and the tint of its icon. */
  .card::before { content:''; position:absolute; inset:0 0 auto 0; height:120px; pointer-events:none;
    background: linear-gradient(180deg, color-mix(in srgb, var(--room, transparent) 16%, transparent), transparent); }
  .card > * { position:relative; }
  .head .dot { background: color-mix(in srgb, var(--room, rgba(127,127,127,.5)) 20%, transparent); color: var(--room, var(--h-text)); }
  .head { display:flex; align-items:center; gap:12px; }
  .head .dot { border-radius:12px; width:40px; height:40px; }
  .row .dot.on, .chip .dot.on { background: color-mix(in srgb, var(--h-accent) 18%, transparent); color: var(--h-accent-text, color-mix(in srgb, var(--h-accent) 85%, #000)); box-shadow:none; }
  .title { flex:1; min-width:0; }
  .title b { display:block; font-size:1.02em; font-weight:600; letter-spacing:-.01em; }
  .title small { display:block; font-size:.74em; color: var(--h-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .clim { text-align:right; cursor:pointer; }
  .clim b { display:block; font-size:1.35em; font-weight:500; letter-spacing:-.03em; line-height:1; font-variant-numeric: tabular-nums; }
  .clim small { font-size:.72em; color: var(--h-muted); }
  .clim small[data-level="low"] { color:var(--h-warn-text); font-weight:600; }
  .clim small[data-level="high"] { color: color-mix(in srgb, #4c8fe0 60%, var(--h-text)); font-weight:600; }
  .graph { position:relative; height:46px; margin: -4px -2px 0; cursor:pointer; }
  .graph svg { width:100%; height:100%; display:block; overflow:visible; }
  .graph .t { fill:none; stroke: var(--h-accent); stroke-width:2; stroke-linejoin:round; vector-effect: non-scaling-stroke; }
  .graph .a { fill: url(#fade); stroke:none; }
  .graph .h { fill:none; stroke: var(--h-muted); stroke-width:1.2; stroke-dasharray: 3 3; opacity:.55; vector-effect: non-scaling-stroke; }
  .graph:empty { display:none; }
  .rows { display:flex; flex-direction:column; gap:6px; }
  /* two thermostats: side by side, the +/- under the name */
  .rows.two { display:grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .rows.two .row { flex-wrap:wrap; gap:8px; padding:10px; }
  .rows.two .row .nm { flex:1 1 0; }
  .rows.two .row .step { flex:1 0 100%; justify-content:space-between; }
  .rows.two .row .step span { min-width:0; }
  .chip.confirm { background: color-mix(in srgb, var(--h-accent) 22%, transparent); }
  .chip.confirm small { color: var(--h-accent-text, var(--h-accent)); font-weight:600; }
  .row { display:flex; align-items:center; gap:10px; padding:8px 8px 8px 10px; border-radius:16px; background: var(--home-tile, rgba(127,127,127,.07)); }
  .row .dot { width:30px; height:30px; }
  .row .dot ha-icon { --mdc-icon-size:17px; }
  .row .nm { flex:1; min-width:0; cursor:pointer; }
  .row[data-c] .dot { cursor:pointer; transition: transform .1s; }
  .row[data-c] .dot:active { transform: scale(.9); }
  .row .nm b { display:block; font-size:.82em; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .row .nm small { display:block; font-size:.7em; color: var(--h-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .step { display:flex; align-items:center; gap:2px; flex:none; }
  .step button { width:30px; height:30px; border-radius:50%; display:flex; align-items:center; justify-content:center; background: rgba(127,127,127,.1); }
  .step button { position:relative; }
  .step button::after { content:''; position:absolute; inset:-6px; } /* 42 px to touch */
  .step button:hover { background: rgba(127,127,127,.2); }
  .step button ha-icon { --mdc-icon-size:16px; }
  .step span { min-width:46px; text-align:center; font-size:.95em; font-weight:600; font-variant-numeric: tabular-nums; }
  .row.off .step span { color: var(--h-muted); }
  .act { height:30px; padding:0 12px; border-radius:15px; font-size:.74em; font-weight:600; flex:none; display:flex; align-items:center; gap:6px;
         background: rgba(127,127,127,.12); }
  .act ha-icon { --mdc-icon-size:16px; }
  .act:hover { background: rgba(127,127,127,.2); }
  .act.confirm { background: var(--h-accent); color:#fff; }
  .act.busy { opacity:.6; pointer-events:none; }
  .chips { display:flex; flex-wrap:wrap; gap:6px; }
  .chip { display:flex; align-items:center; gap:7px; height:34px; padding:0 12px 0 5px; border-radius:17px; background: var(--home-tile, rgba(127,127,127,.07));
          font-size:.76em; cursor:pointer; user-select:none; -webkit-user-select:none; max-width:100%; }
  .chip .dot { width:26px; height:26px; }
  .chip .dot ha-icon { --mdc-icon-size:15px; }
  .chip b { font-weight:600; white-space:nowrap; }
  .chip small { color: var(--h-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .err { font-size:.72em; color:#dc2626; }
  .vac.on .dot ha-icon { animation: wiggle 1.6s ease-in-out infinite; }
  @keyframes wiggle { 0%,100% { transform: rotate(-8deg); } 50% { transform: rotate(8deg); } }
`;

const TOGGLE = ['light', 'switch', 'fan', 'humidifier', 'input_boolean', 'climate', 'media_player', 'script', 'scene'];

if (typeof HTMLElement !== 'undefined' && !customElements.get('home-room-card')) {
  class HomeRoomCard extends HomeCard {
    static getStubConfig() {
      return { name: 'Salon', icon: 'mdi:sofa', lights: [] };
    }

    validate(config) {
      if (!config.name) throw new Error('Podaj `name` pokoju');
    }

    getCardSize() {
      return 4 + Math.ceil(ids(this._config.lights).length / 3) * 2;
    }

    getGridOptions() {
      return { columns: 'full', rows: 'auto' };
    }

    watched() {
      const c = this._config;
      return [...ids(c.lights), ...ids(c.media), ...ids(c.devices), ...ids(c.climate), c.temperature, c.humidity, c.vacuum].filter(Boolean);
    }

    connectedCallback() {
      clearInterval(this._histTimer);
      this._histTimer = setInterval(() => this._loadHistory(), 10 * 60 * 1000);
      if (this._hass && this.shadowRoot.firstChild) this._loadHistory();
    }

    disconnectedCallback() {
      clearInterval(this._histTimer);
    }

    render() {
      const c = this._config;
      this.shadowRoot.innerHTML = `<style>${STYLE}</style>
        <div class="card">
          <div class="head">
            <span class="dot"><ha-icon icon="${escapeHtml(c.icon || 'mdi:door')}"></ha-icon></span>
            <span class="title"><b>${escapeHtml(c.name)}</b><small class="sum"></small></span>
            <span class="clim"><b class="temp"></b><small class="hum"></small></span>
          </div>
          <div class="graph"></div>
          <div class="lights"></div>
          <div class="rows"></div>
          <div class="chips"></div>
          <div class="err" hidden></div>
        </div>`;
      const $ = (s) => this.shadowRoot.querySelector(s);
      const color = roomColor(c.color);
      if (color) $('.card').style.setProperty('--room', color);
      if (c.temperature) {
        $('.clim').addEventListener('click', () => moreInfo(this, c.temperature));
        $('.graph').addEventListener('click', () => moreInfo(this, c.temperature));
      }
      if (ids(c.lights).length) {
        this._lights = document.createElement('home-lights-card');
        this._lights.setConfig({ title: false, compact: true, entities: c.lights, light_colors: c.light_colors });
        $('.lights').appendChild(this._lights);
      } else $('.lights').remove();
      this._rowsKey = null;
      this._chipsKey = null;
      this._confirm = false;
      this._history = null;
      this.update();
      this._loadHistory();
    }

    async _loadHistory() {
      const c = this._config;
      if (!c.temperature || c.graph === false || !this._hass || !this._hass.callWS) return;
      const end = Date.now();
      const start = end - (c.hours_to_show || 24) * 3600 * 1000;
      try {
        const res = await this._hass.callWS({
          type: 'history/history_during_period', start_time: new Date(start).toISOString(), end_time: new Date(end).toISOString(),
          entity_ids: [c.temperature, c.humidity].filter(Boolean), minimal_response: true, no_attributes: true, significant_changes_only: false,
        });
        this._history = { start, end, t: historyPoints(res && res[c.temperature]), h: historyPoints(res && res[c.humidity]) };
      } catch (err) {
        this._history = null;
      }
      this._renderGraph();
    }

    _renderGraph() {
      const g = this.shadowRoot.querySelector('.graph');
      if (!g) return;
      const hist = this._history;
      if (!hist || hist.t.length < 2) { g.innerHTML = ''; return; }
      const W = 300;
      const H = 46;
      const t = sparkPath(hist.t, W, H, hist.start, hist.end, 3, 24, 3);
      const h = hist.h.length > 1 ? sparkPath(hist.h, W, H, hist.start, hist.end, 8, 24, 10) : '';
      g.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--h-accent)" stop-opacity=".28"/>
        <stop offset="1" stop-color="var(--h-accent)" stop-opacity="0"/></linearGradient></defs>
        ${h ? `<path class="h" d="${h}"/>` : ''}
        <path class="a" d="${t} L${W},${H} L0,${H} Z"/><path class="t" d="${t}"/></svg>`;
    }

    update() {
      const hass = this._hass;
      const c = this._config;
      const root = this.shadowRoot;
      if (!root.querySelector('.card')) return;
      if (this._lights) this._lights.hass = hass;
      const info = roomInfo(hass, { ...c, devices: [...(c.devices || []), ...(c.climate || [])] });
            root.querySelector('.sum').textContent = info.summary;
      root.querySelector('.temp').textContent = info.temp;
      // Humidity only when it is outside the comfortable range.
      const humEl = root.querySelector('.hum');
      humEl.textContent = info.humNote ? info.humNote.text : '';
      humEl.dataset.level = info.humNote ? info.humNote.level : '';

      // Thermostats as rows (two or more: side by side); the vacuum is a chip with the devices.
      const climates = (c.climate || []).map((x) => climateRow(hass, x)).filter(Boolean);
      const vac = c.vacuum && hass.states[c.vacuum];
      const v = vac ? { ...vacuumInfo(vac), busy: ['cleaning', 'returning'].includes(vac.state) } : null;
      const rowsKey = JSON.stringify(climates);
      if (rowsKey !== this._rowsKey) {
        this._rowsKey = rowsKey;
        const rows = root.querySelector('.rows');
        rows.classList.toggle('two', climates.length >= 2);
        rows.innerHTML = climates.map((r, i) => `
          <div class="row ${r.off ? 'off' : ''}" data-c="${i}">
            <span class="dot ${r.active ? 'on' : ''}" role="button" title="${r.off ? 'Włącz' : 'Wyłącz'}"><ha-icon icon="${escapeHtml(r.icon)}"></ha-icon></span>
            <span class="nm"><b>${escapeHtml(r.name)}</b><small>${fmt(r.current)}° · ${escapeHtml(r.action)}</small></span>
            <span class="step"><button class="minus" aria-label="Chłodniej"><ha-icon icon="mdi:minus"></ha-icon></button>
              <span>${r.off ? 'wył.' : `${fmt(r.target)}°`}</span>
              <button class="plus" aria-label="Cieplej"><ha-icon icon="mdi:plus"></ha-icon></button></span>
          </div>`).join('');
        rows.hidden = !rows.innerHTML.trim();
        rows.querySelectorAll('.row[data-c]').forEach((el) => {
          const r = climates[Number(el.dataset.c)];
          el.querySelector('.nm').addEventListener('click', () => moreInfo(this, r.entity));
          // The icon switches heating / cooling on and off.
          el.querySelector('.dot').addEventListener('click', () => {
            el.classList.toggle('off', !r.off);
            this.call('climate', r.off ? 'turn_on' : 'turn_off', {}, { entity_id: r.entity });
          });
          const setTo = (delta) => {
            const cur = this._pending && this._pending.entity === r.entity ? this._pending.value : r.target;
            const value = Math.min(r.max, Math.max(r.min, Math.round(((cur ?? 20) + delta) / r.step) * r.step));
            this._pending = { entity: r.entity, value };
            el.querySelector('.step span').textContent = `${fmt(value)}°`;
            clearTimeout(this._tempTimer);
            // Wait a moment so that a few taps send one call.
            this._tempTimer = setTimeout(() => {
              this._pending = null;
              this.call('climate', 'set_temperature', { temperature: value }, { entity_id: r.entity });
            }, 700);
          };
          el.querySelector('.minus').addEventListener('click', () => setTo(-r.step));
          el.querySelector('.plus').addEventListener('click', () => setTo(r.step));
        });
      }

      // Other devices as chips: tap toggles, hold opens details.
      const chips = (c.devices || []).map((conf) => {
        const id = typeof conf === 'string' ? conf : conf.entity;
        const st = hass.states[id];
        if (!st) return null;
        return { entity: id, name: nameOf(hass, conf), icon: (typeof conf === 'object' && conf.icon) || st.attributes.icon || 'mdi:power',
          on: isActive(st), state: stateText(hass, st), toggle: TOGGLE.includes(domainOf(id)) && (typeof conf !== 'object' || conf.toggle !== false) };
      }).filter(Boolean);
      // The vacuum: tap asks, a second tap cleans this room; while it works, a tap sends it home.
      if (v) {
        chips.unshift({ entity: c.vacuum, vacuum: true, name: c.vacuum_name || nameOf(hass, c.vacuum), icon: 'mdi:robot-vacuum', on: v.busy,
          confirm: !!this._confirm,
          state: this._confirm ? (c.vacuum_room === false && c.vacuum_segment == null ? 'Sprzątać całe mieszkanie?' : `Sprzątać ${c.name.toLowerCase()}?`) : v.busy ? `${v.status} · stuknij: do stacji`
            : `${v.status}${v.battery != null ? ` · ${v.battery}%` : ''}` });
      }
      const chipsKey = JSON.stringify(chips);
      if (chipsKey !== this._chipsKey) {
        this._chipsKey = chipsKey;
        const host = root.querySelector('.chips');
        host.innerHTML = chips.map((ch, i) => `<div class="chip ${ch.confirm ? 'confirm' : ''}" data-i="${i}" role="button" tabindex="0">
          <span class="dot ${ch.on ? 'on' : ''}"><ha-icon icon="${escapeHtml(ch.icon)}"></ha-icon></span><b>${escapeHtml(ch.name)}</b><small>${escapeHtml(ch.state)}</small></div>`).join('');
        host.hidden = !chips.length;
        host.querySelectorAll('.chip').forEach((el) => {
          const ch = chips[Number(el.dataset.i)];
          if (ch.vacuum) {
            bindPress(el, () => this._vacuumTap(v, el), () => moreInfo(this, ch.entity));
            return;
          }
          bindPress(el, () => {
            if (!ch.toggle) return moreInfo(this, ch.entity);
            el.querySelector('.dot').classList.toggle('on');
            return this.call('homeassistant', 'toggle', {}, { entity_id: ch.entity });
          }, () => moreInfo(this, ch.entity));
        });
      }
    }

    // First tap asks, second tap cleans this room; while busy, a tap sends it home.
    async _vacuumTap(v, btn) {
      const c = this._config;
      const err = this.shadowRoot.querySelector('.err');
      err.hidden = true;
      if (v.busy) {
        this._confirm = false;
        this.call('vacuum', 'return_to_base', {}, { entity_id: c.vacuum });
        return;
      }
      if (!this._confirm) {
        this._confirm = true;
        clearTimeout(this._confirmTimer);
        this._confirmTimer = setTimeout(() => { this._confirm = false; this.update(); }, 4000);
        this.update();
        return;
      }
      this._confirm = false;
      clearTimeout(this._confirmTimer);
      btn.classList.add('busy');
      try {
        let segment = c.vacuum_segment != null ? Number(c.vacuum_segment) : null;
        if (segment == null && c.vacuum_room !== false) {
          this._segments = this._segments || (await fetchSegments(this._hass, c.vacuum).catch(() => []));
          segment = roomSegment(c, this._segments);
        }
        if (segment != null) {
          const [d, s, data] = segmentCleanCall(c.vacuum, [segment]);
          await this._hass.callService(d, s, data);
        } else if (c.vacuum_room === false) {
          await this._hass.callService('vacuum', 'start', {}, { entity_id: c.vacuum });
        } else throw new Error(unknownRoom(c, this._segments));
      } catch (e) {
        err.textContent = `Odkurzacz: ${(e && e.message) || e}`;
        err.hidden = false;
      }
      this._chipsKey = null;
      this.update();
    }
  }
  customElements.define('home-room-card', HomeRoomCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'home-room-card', name: 'Home – pokój', description: 'Cały pokój w jednej karcie: temperatura z wykresem, światła, grzejnik, urządzenia, odkurzacz' });
}
