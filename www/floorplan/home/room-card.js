// One room in one card: header with temperature, a 24 h graph, light tiles, thermostats,
// devices and a vacuum button that cleans just this room.
import {
  BASE, HomeCard, escapeHtml, ids, nameOf, moreInfo, bindPress, domainOf, stateText, isActive, roomColor, waiting,
} from './common.js';
import { MEDIA_OFF } from '../live.js';
import { paint } from '../paint.js';
import { roomInfo, roomSegment, unknownRoom } from './rooms-card.js';
import { fetchSegments, segmentCleanCall, vacuumInfo } from '../modules/vacuum.js';
import './lights-card.js';
import './climate-card.js';
import { playCamera, snapshotUrl, streamUrl } from '../modules/camera.js';
import { PAGE_STYLE, addRoom, dropRoom } from './pages.js';
import { ROOM_PIGMENT, pigmentOf } from '../pigment.js';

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

const STYLE = BASE + `
  .card { padding:16px; display:flex; flex-direction:column; gap:12px; position:relative; overflow:hidden; }
  /* The room's colour: a soft wash at the top and the tint of its icon. */
  .card::before { content:''; position:absolute; inset:0 0 auto 0; height:120px; pointer-events:none;
    background: linear-gradient(180deg, color-mix(in srgb, var(--room, transparent) 16%, transparent), transparent); }
  .card > * { position:relative; }
  .head .dot { background: color-mix(in srgb, var(--room, rgba(127,127,127,.5)) 20%, transparent); color: var(--room, var(--h-text)); }
  .head { display:flex; align-items:center; gap:12px; }
  .head .dot { border-radius:12px; width:40px; height:40px; }
  .chip .dot.on { background: var(--h-accent); color: var(--h-on-accent); box-shadow:none; }
  .chip { transition: background-color .2s; }
  .chip.on { background: color-mix(in srgb, var(--h-accent) 14%, transparent); }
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
  .chip.confirm { background: color-mix(in srgb, var(--h-accent) 22%, transparent); }
  .chip.confirm small { color: var(--h-accent-text, var(--h-accent)); font-weight:600; }
  .act { height:30px; padding:0 12px; border-radius:15px; font-size:.74em; font-weight:600; flex:none; display:flex; align-items:center; gap:6px;
         background: rgba(127,127,127,.12); }
  .act ha-icon { --mdc-icon-size:16px; }
  .act:hover { background: rgba(127,127,127,.2); }
  .act.confirm { background: var(--h-accent); color: var(--home-on-accent, #fff); }
  .act.busy { opacity:.6; pointer-events:none; }
  .chips { display:flex; flex-wrap:wrap; gap:6px; }
  .chip { display:flex; align-items:center; gap:7px; height:34px; padding:0 12px 0 5px; border-radius:17px; background: var(--home-tile, rgba(127,127,127,.07));
          font-size:.76em; cursor:pointer; user-select:none; -webkit-user-select:none; max-width:100%; }
  .chip .dot { width:26px; height:26px; }
  .chip .dot ha-icon { --mdc-icon-size:15px; }
  .chip b { font-weight:600; white-space:nowrap; }
  .chip small { color: var(--h-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  /* the camera stays dark until asked for */
  .cam { position:relative; aspect-ratio:16/9; flex:none; border-radius:18px; overflow:hidden; background:#0b0e0d; color:#fff; }
  .cam img { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; cursor:pointer; }
  .cam:not(.on) img, .cam.on .play, .cam:not(.on) .stop, .cam:not(.on) .live { display:none; }
  .cam .play { position:absolute; inset:0; width:100%; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:8px; color:inherit; }
  .cam .play i { width:56px; height:56px; border-radius:50%; display:flex; align-items:center; justify-content:center; background: var(--h-accent); color: var(--h-on-accent, #fff); }
  .cam .play i ha-icon { --mdc-icon-size:30px; }
  .cam .play b { font-size:.88em; font-weight:600; }
  .cam .play small { font-size:.74em; opacity:.7; margin-top:-5px; }
  .cam .play:disabled { opacity:.5; cursor:default; }
  .cam .play:focus-visible { outline:2px solid var(--h-accent); outline-offset:-3px; border-radius:18px; }
  .cam .live { position:absolute; left:10px; top:10px; padding:4px 10px; border-radius:10px; font-size:.72em; font-weight:600; background:rgba(0,0,0,.55); pointer-events:none; }
  .cam .stop { position:absolute; right:8px; top:8px; width:44px; height:44px; border-radius:14px; display:flex; align-items:center; justify-content:center; color:#fff; background:rgba(0,0,0,.55); }
  .err { font-size:.72em; color:#dc2626; }
  .vac.on .dot ha-icon { animation: wiggle 1.6s ease-in-out infinite; }
  @keyframes wiggle { 0%,100% { transform: rotate(-8deg); } 50% { transform: rotate(8deg); } }
` + ROOM_PIGMENT + PAGE_STYLE;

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
      return [...ids(c.lights), ...ids(c.media), ...ids(c.devices), ...ids(c.climate), c.temperature, c.humidity, c.vacuum, ids([c.camera || null].filter(Boolean))[0]].filter(Boolean);
    }

    connectedCallback() {
      addRoom(this);
      clearInterval(this._histTimer);
      this._histTimer = setInterval(() => this._loadHistory(), 10 * 60 * 1000);
      if (this._hass && this.shadowRoot.firstChild) this._loadHistory();
    }

    disconnectedCallback() {
      dropRoom(this);
      this._stopCamera();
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
          <div class="cam"></div>
          <div class="lights"></div>
          <div class="rows"></div>
          <div class="chips"></div>
          <div class="err" hidden></div>
        </div>`;
      const $ = (s) => this.shadowRoot.querySelector(s);
      const color = roomColor(c.color);
      if (color) $('.card').style.setProperty('--room', color);
      const [deep, tint] = pigmentOf(c.color);
      $('.card').style.setProperty('--deep', deep);
      $('.card').style.setProperty('--tint', tint);
      if (c.temperature) {
        $('.clim').addEventListener('click', () => moreInfo(this, c.temperature));
        $('.graph').addEventListener('click', () => moreInfo(this, c.temperature));
      }
      if (ids(c.lights).length) {
        this._lights = document.createElement('home-lights-card');
        this._lights.setConfig({ title: false, compact: true, entities: c.lights, light_colors: c.light_colors });
        $('.lights').appendChild(this._lights);
      } else $('.lights').remove();
      this._climate = null;
      if (ids(c.climate).length) {
        this._climate = document.createElement('home-climate-card');
        this._climate.setConfig({ compact: true, entities: c.climate });
        $('.rows').appendChild(this._climate);
      } else $('.rows').remove();
      this._camera();
      this._chipsKey = null;
      this._confirm = false;
      this._history = null;
      this.update();
      this._loadHistory();
    }

    // `camera: camera.x` (or entity + name): a dark tile with a play button; the picture comes only after a tap
    // and stops when it goes off the screen.
    _camera() {
      const el = this.shadowRoot.querySelector('.cam');
      const conf = this._config.camera;
      this._stopCamera();
      if (!conf) { el.remove(); return; }
      const name = (typeof conf === 'object' && conf.name) || nameOf(this._hass, conf);
      el.innerHTML = `<img alt="${escapeHtml(name)}"><button class="play"><i><ha-icon icon="mdi:play"></ha-icon></i><b>${escapeHtml(name)}</b><small></small></button>
        <span class="live"></span><button class="stop" title="Wyłącz podgląd" aria-label="Wyłącz podgląd"><ha-icon icon="mdi:stop"></ha-icon></button>`;
      el.querySelector('.play').addEventListener('click', () => this._playCamera());
      el.querySelector('.stop').addEventListener('click', () => this._stopCamera());
      el.querySelector('img').addEventListener('click', () => moreInfo(this, this._cameraId));
    }

    get _cameraId() {
      const conf = this._config.camera;
      return conf && (typeof conf === 'object' ? conf.entity : conf);
    }

    _playCamera() {
      const el = this.shadowRoot.querySelector('.cam');
      if (!el || this._camStop) return;
      const img = el.querySelector('img');
      const label = el.querySelector('.live');
      label.textContent = 'Łączę…';
      el.classList.add('on');
      let live = false;
      const shown = () => { label.textContent = live ? 'Na żywo' : 'Co 2 sekundy'; };
      const stop = playCamera(img, () => this._hass.states[this._cameraId], (on) => { live = on; if (!on) shown(); });
      // Safari does not always say when a stream has started: after a while the label tells what is being played.
      img.addEventListener('load', shown, { once: true });
      const late = setTimeout(shown, 4000);
      const away = new IntersectionObserver(([e]) => { if (!e.isIntersecting) this._stopCamera(); });
      away.observe(el);
      const hidden = () => { if (document.hidden) this._stopCamera(); };
      document.addEventListener('visibilitychange', hidden);
      this._camStop = () => {
        clearTimeout(late);
        away.disconnect();
        document.removeEventListener('visibilitychange', hidden);
        img.removeEventListener('load', shown);
        stop();
        el.classList.remove('on');
      };
    }

    _stopCamera() {
      if (this._camStop) this._camStop();
      this._camStop = null;
    }

    // How tight the tiles are (0 … MAX_FIT): a room that is a screen of its own takes the first step that fits.
    set fit(level) {
      this._fit = level;
      // The thermostats shrink first, everything else one step later.
      const first = this._climate ? 1 : 0;
      for (const [el, n] of [[this, Math.min(4, level - first)], [this._lights, Math.min(4, level - first)], [this._climate, level]]) {
        if (!el || (el.getAttribute('fit') || '0') === String(Math.max(0, n))) continue;
        if (n > 0) el.setAttribute('fit', n); else el.removeAttribute('fit');
      }
    }

    get fit() {
      return this._fit || 0;
    }

    // What decides how much room the contents need.
    get fitKey() {
      const c = this._config || {};
      const err = this.shadowRoot.querySelector('.err');
      return `${ids(c.lights).length}|${ids(c.climate).length}|${this._chipsKey}|${err && !err.hidden}|${!!this._camStop}|${document.fonts ? document.fonts.status : ''}`;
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
      const play = root.querySelector('.cam .play');
      if (play) {
        const cam = hass.states[this._cameraId];
        const ok = cam && cam.state !== 'unavailable' && (snapshotUrl(cam) || streamUrl(cam));
        play.disabled = !ok;
        play.querySelector('small').textContent = ok ? 'Pokaż podgląd' : 'Kamera niedostępna';
      }
      // Humidity only when it is outside the comfortable range.
      const humEl = root.querySelector('.hum');
      humEl.textContent = info.humNote ? info.humNote.text : '';
      humEl.dataset.level = info.humNote ? info.humNote.level : '';

      if (this._climate) this._climate.hass = hass;
      // The vacuum is a chip with the devices.
      const vac = c.vacuum && hass.states[c.vacuum];
      const v = vac ? { ...vacuumInfo(vac), busy: ['cleaning', 'returning'].includes(vac.state) } : null;
      // Other devices as chips: tap toggles, hold opens details.
      const chips = (c.devices || []).map((conf) => {
        const id = typeof conf === 'string' ? conf : conf.entity;
        const st = hass.states[id];
        if (!st) return null;
        return { entity: id, name: nameOf(hass, conf), icon: (typeof conf === 'object' && conf.icon) || st.attributes.icon || 'mdi:power',
          on: isActive(st), wait: waiting(id, 'state'), gone: st.state === 'unavailable',
          state: domainOf(id) === 'script' && waiting(id, 'state') ? 'uruchamiam…' : stateText(hass, st), toggle: TOGGLE.includes(domainOf(id)) && (typeof conf !== 'object' || conf.toggle !== false) };
      }).filter(Boolean);
      // The vacuum: tap asks, a second tap cleans this room; while it works, a tap sends it home.
      if (v) {
        chips.unshift({ entity: c.vacuum, vacuum: true, wait: waiting(c.vacuum, 'state'), name: c.vacuum_name || nameOf(hass, c.vacuum), icon: 'mdi:robot-vacuum', on: v.busy,
          confirm: !!this._confirm,
          state: this._sending ? 'Wysyłam…' : this._confirm ? (c.vacuum_room === false && c.vacuum_segment == null ? 'Sprzątać całe mieszkanie?' : `Sprzątać ${c.name.toLowerCase()}?`) : v.busy ? `${v.status} · stuknij: do stacji`
            : `${v.status}${v.battery != null ? ` · ${v.battery}%` : ''}` });
      }
      const chipsKey = JSON.stringify(chips);
      if (chipsKey !== this._chipsKey) {
        this._chipsKey = chipsKey;
        const host = root.querySelector('.chips');
        this._chips = chips;
        paint(host, chips.map((ch, i) => `<div class="chip ${ch.vacuum ? 'vac' : ''} ${ch.confirm ? 'confirm' : ''} ${ch.on ? 'on' : ''}" data-i="${i}" role="button" tabindex="0">
          <span class="dot ${ch.on ? 'on' : ''} ${ch.wait ? 'wait' : ''}"><ha-icon icon="${escapeHtml(ch.icon)}"></ha-icon></span><b>${escapeHtml(ch.name)}</b><small>${escapeHtml(ch.state)}</small></div>`).join(''));
        host.hidden = !chips.length;
        host.querySelectorAll('.chip').forEach((el) => {
          if (el._bound) return;
          el._bound = true;
          const ch = () => this._chips[Number(el.dataset.i)];
          bindPress(el, () => {
            const c1 = ch();
            if (c1.vacuum) return this._vacuumTap();
            if (!c1.toggle || c1.gone) return moreInfo(this, c1.entity);
            return this._switch(c1.entity);
          }, () => moreInfo(this, ch().entity));
        });
      }
    }

    // On or off by what the chip shows. A plain toggle depends on when Home Assistant gets it: two
    // quick ones to a slow device could both mean "off".
    _switch(id) {
      const domain = domainOf(id);
      if (domain === 'script' || domain === 'scene') return this.call(domain, 'turn_on', {}, { entity_id: id });
      const s = this._hass.states[id].state;
      const on = domain === 'media_player' ? !MEDIA_OFF.includes(s) : s !== 'off';
      return this.call('homeassistant', on ? 'turn_off' : 'turn_on', {}, { entity_id: id });
    }

    // First tap asks, second tap cleans this room; while busy, a tap sends it home.
    async _vacuumTap() {
      const c = this._config;
      if (this._sending) return;
      const busy = ['cleaning', 'returning'].includes((this._hass.states[c.vacuum] || {}).state);
      const err = this.shadowRoot.querySelector('.err');
      err.hidden = true;
      if (busy) {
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
      this._sending = true;
      this.update();
      try {
        let segment = c.vacuum_segment != null ? Number(c.vacuum_segment) : null;
        if (segment == null && c.vacuum_room !== false) {
          // Only a list with rooms is kept: a failed answer is asked for again next time.
          if (!this._segments || !this._segments.length) this._segments = await fetchSegments(this._hass, c.vacuum).catch(() => []);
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
      this._sending = false;
      this._chipsKey = null;
      this.update();
    }
  }
  customElements.define('home-room-card', HomeRoomCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'home-room-card', name: 'Home – pokój', description: 'Cały pokój w jednej karcie: temperatura z wykresem, światła, grzejnik, urządzenia, odkurzacz' });
}
