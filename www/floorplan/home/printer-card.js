// 3D printer (Bambu Lab A1 / A1 mini / P1 / X1 through the ha-bambulab integration):
// the model being printed inside a progress ring, time left and layers, nozzle and bed, the
// filament spools, pause / stop, print speed, the chamber light and the camera.
import { BASE, HomeCard, escapeHtml, moreInfo, clock } from './common.js';
import { snapshotUrl, streamUrl } from '../modules/camera.js';

// Entity of each part: tried as `<domain>.<prefix>_<suffix>`, else by the entity's translation key.
export const PARTS = {
  status: ['sensor', ['print_status']],
  stage: ['sensor', ['current_stage', 'stage']],
  progress: ['sensor', ['print_progress']],
  remaining: ['sensor', ['remaining_time']],
  end: ['sensor', ['end_time']],
  task: ['sensor', ['task_name', 'subtask_name', 'gcode_filename']],
  layer: ['sensor', ['current_layer']],
  layers: ['sensor', ['total_layer_count', 'total_layers']],
  nozzle: ['sensor', ['nozzle_temperature', 'nozzle_temp']],
  nozzle_target: ['sensor', ['target_nozzle_temperature', 'nozzle_target_temperature', 'target_nozzle_temp']],
  bed: ['sensor', ['bed_temperature', 'bed_temp']],
  bed_target: ['sensor', ['target_bed_temperature', 'bed_target_temperature', 'target_bed_temp']],
  speed: ['select', ['printing_speed', 'print_speed']],
  light: ['light', ['chamber_light']],
  camera: ['camera', ['camera', 'chamber_camera']],
  cover: ['image', ['cover_image']],
  pause: ['button', ['pause_printing', 'pause']],
  resume: ['button', ['resume_printing', 'resume']],
  stop: ['button', ['stop_printing', 'stop']],
  error: ['binary_sensor', ['hms_errors', 'print_error']],
  weight: ['sensor', ['print_weight']],
};

export const STATUS = {
  idle: ['Wolna', 'idle'], running: ['Drukuje', 'run'], printing: ['Drukuje', 'run'], prepare: ['Przygotowanie', 'run'],
  slicing: ['Cięcie modelu', 'run'], pause: ['Wstrzymana', 'pause'], paused: ['Wstrzymana', 'pause'],
  finish: ['Gotowe', 'done'], finished: ['Gotowe', 'done'], failed: ['Błąd druku', 'bad'], offline: ['Offline', 'off'],
  unavailable: ['Niedostępna', 'off'], unknown: ['Nieznany stan', 'off'],
};

const STAGES = {
  printing: 'Drukowanie', heatbed_preheating: 'Grzanie stołu', heating_hotend: 'Grzanie dyszy', auto_bed_leveling: 'Poziomowanie stołu',
  scanning_bed_surface: 'Skanowanie stołu', calibrating_extrusion: 'Kalibracja ekstruzji', calibrating_extrusion_flow: 'Kalibracja przepływu',
  changing_filament: 'Zmiana filamentu', cleaning_nozzle_tip: 'Czyszczenie dyszy', homing_toolhead: 'Bazowanie głowicy',
  checking_extruder_temperature: 'Sprawdzanie temperatury', cooling_chamber: 'Chłodzenie', paused_user: 'Wstrzymane',
  paused_filament_runout: 'Skończył się filament', paused_front_cover_falling: 'Pauza: osłona', paused_nozzle_temperature_malfunction: 'Pauza: temperatura dyszy',
  identifying_build_plate_type: 'Rozpoznawanie płyty', motor_noise_calibration: 'Kalibracja silników', idle: '',
};

const SPEEDS = { silent: 'Cichy', standard: 'Standard', sport: 'Sport', ludicrous: 'Turbo' };

const num = (st) => {
  const v = st ? Number(st.state) : NaN;
  return Number.isFinite(v) ? v : null;
};
const words = (s) => String(s || '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

// The printer's prefix: from the config, else from its print status sensor (sensor.<prefix>_print_status).
export function printerPrefix(hass, config) {
  if (config.prefix) return config.prefix;
  const id = config.entity || Object.keys((hass && hass.states) || {}).find((e) => /^sensor\..+_print_status$/.test(e));
  return id ? id.replace(/^\w+\./, '').replace(/_print_status$/, '') : null;
}

// part -> entity id (or undefined), for the printer with `prefix`.
export function findParts(hass, config) {
  const prefix = printerPrefix(hass, config);
  const states = (hass && hass.states) || {};
  const reg = (hass && hass.entities) || {};
  const over = config.entities || {};
  const out = { prefix };
  for (const [part, [domain, suffixes]] of Object.entries(PARTS)) {
    if (over[part]) { out[part] = over[part]; continue; }
    let hit = prefix ? suffixes.map((s) => `${domain}.${prefix}_${s}`).find((id) => states[id]) : undefined;
    if (!hit && prefix) {
      hit = Object.keys(states).find((id) => id.startsWith(`${domain}.${prefix}_`) && reg[id] && suffixes.includes(reg[id].translation_key));
    }
    out[part] = hit;
  }
  return out;
}

// The spools: AMS (lite) trays in order, then the external spool. Each { id, color, type, name, remain, active, empty }.
export function spools(hass, config, prefix) {
  const states = (hass && hass.states) || {};
  const ids = config.trays || Object.keys(states)
    .filter((id) => prefix && id.startsWith(`sensor.${prefix}_`) && (/_tray_\d+$/.test(id) || /external_?spool/.test(id)))
    .sort((a, b) => (/external/.test(a) - /external/.test(b)) || a.localeCompare(b, 'en', { numeric: true }));
  return ids.map((id) => states[id]).filter(Boolean).map((st) => {
    const a = st.attributes;
    const color = typeof a.color === 'string' && /^#?[0-9a-f]{6}/i.test(a.color) ? `#${a.color.replace('#', '').slice(0, 6)}` : null;
    const empty = a.empty === true || (!a.type && !color) || st.state === 'empty';
    return {
      id: st.entity_id,
      color,
      type: a.type || (empty ? '' : String(st.state)),
      name: a.name || a.filament_name || '',
      remain: typeof a.remain === 'number' && a.remain >= 0 ? a.remain : null,
      active: a.active === true || a.in_use === true,
      empty,
      external: /external/.test(st.entity_id),
    };
  });
}

// Minutes from the remaining time sensor (its unit may be h, min or s).
export function remainingMinutes(st) {
  const v = num(st);
  if (v === null) return null;
  const u = String((st.attributes && st.attributes.unit_of_measurement) || 'min').toLowerCase();
  return u.startsWith('h') ? v * 60 : u === 's' ? v / 60 : v;
}

export function duration(min) {
  if (min === null || min === undefined) return '';
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  return h ? `${h} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`;
}

// Everything the card shows, from the states.
export function printerInfo(hass, parts, now = Date.now()) {
  const s = (p) => parts[p] && hass.states[parts[p]];
  const statusSt = s('status');
  const raw = statusSt ? String(statusSt.state).toLowerCase() : 'unavailable';
  const [label, kind] = STATUS[raw] || [words(raw), 'idle'];
  const stageSt = s('stage');
  const stage = stageSt ? (STAGES[stageSt.state] ?? words(stageSt.state)) : '';
  const min = remainingMinutes(s('remaining'));
  let end = null;
  const endSt = s('end');
  if (endSt && Number.isFinite(Date.parse(endSt.state))) end = new Date(endSt.state);
  else if (min !== null && min > 0) end = new Date(now + min * 60000);
  const busy = kind === 'run' || kind === 'pause';
  const speedSt = s('speed');
  const errorSt = s('error');
  return {
    raw, label, kind, busy, stage: stage && stage !== label ? stage : '',
    progress: num(s('progress')),
    remaining: min,
    end,
    task: s('task') ? String(s('task').state).replace(/\.(gcode|3mf)$/i, '') : '',
    layer: num(s('layer')),
    layers: num(s('layers')),
    nozzle: num(s('nozzle')),
    nozzleTarget: num(s('nozzle_target')),
    bed: num(s('bed')),
    bedTarget: num(s('bed_target')),
    speed: speedSt ? speedSt.state : null,
    speeds: speedSt ? speedSt.attributes.options || [] : [],
    light: s('light') ? s('light').state === 'on' : null,
    cover: s('cover') ? s('cover').attributes.entity_picture || null : null,
    error: errorSt ? errorSt.state === 'on' : false,
    errorText: errorSt && errorSt.state === 'on' ? (errorSt.attributes.Error || errorSt.attributes['1-Error'] || errorSt.attributes.error || '') : '',
  };
}

// The little printer in the ring (an open-frame bed slinger with the spool on top): the gantry
// climbs as the print grows, the part on the bed is drawn in the filament's colour.
export const PRINTER_SVG = `<svg class="mini" viewBox="0 0 100 100" aria-hidden="true">
  <rect class="pf" x="21" y="77" width="58" height="7" rx="3"/>
  <rect class="pf dim" x="25" y="84" width="6" height="2.5" rx="1"/><rect class="pf dim" x="69" y="84" width="6" height="2.5" rx="1"/>
  <rect class="pb" x="33" y="71.5" width="42" height="4" rx="1.6"/>
  <rect class="po" x="47" y="71.5" width="14" height="0" rx="1.4"/>
  <rect class="pf" x="22" y="24" width="7" height="54" rx="2.2"/>
  <g class="spool"><circle class="sp-c" cx="33" cy="19" r="8.5"/><circle class="sp-h" cx="33" cy="19" r="3"/></g>
  <g class="gantry">
    <rect class="pf" x="24" y="0" width="54" height="3.6" rx="1.8"/>
    <g class="head"><rect class="ph" x="49" y="-4" width="10" height="11" rx="2.6"/><rect class="pfan" x="51" y="-1" width="6" height="2" rx="1"/>
      <path class="pn" d="M52.2 7 h3.6 l-1 2.4 h-1.6 z"/></g>
  </g>
</svg>`;

// Where the gantry and the part sit, for `pct` (0–100) and the printer's state.
export function miniGeometry(pct, kind) {
  const bedTop = 71.5;
  const maxH = 30;
  const busy = kind === 'run' || kind === 'pause';
  const shown = busy || kind === 'done' || kind === 'bad';
  const h = shown ? Math.max(busy ? 1 : 0, (Math.min(100, Math.max(0, pct)) / 100) * maxH) : 0;
  const top = bedTop - h;
  // The nozzle tip rests on the part while printing; parked high otherwise.
  const gantry = busy ? top - 9.4 : Math.min(30, top - 14);
  return { h: +h.toFixed(2), y: +top.toFixed(2), gantry: +gantry.toFixed(2), moving: kind === 'run' };
}

const STYLE = BASE + `
  [hidden] { display:none !important; }
  .card { padding:16px 16px 14px; position:relative; overflow:hidden; }
  /* a soft glow in the colour of the filament being used */
  .card::before { content:''; position:absolute; inset:-40% -20% auto auto; width:70%; aspect-ratio:1; border-radius:50%; pointer-events:none;
                  background: radial-gradient(circle, color-mix(in srgb, var(--fil, var(--h-accent)) 30%, transparent), transparent 70%); opacity:.55; }
  .card > * { position:relative; }
  .top { display:flex; align-items:center; gap:10px; }
  .top .dot { width:38px; height:38px; }
  .top .dot ha-icon { --mdc-icon-size:21px; }
  .name { flex:1; min-width:0; }
  .name b { display:block; font-size:1.02em; font-weight:600; letter-spacing:-.01em; }
  .pill { display:inline-flex; align-items:center; gap:6px; margin-top:2px; font-size:.76em; color: var(--h-muted); }
  .pill i { width:7px; height:7px; border-radius:50%; background: var(--st, var(--h-muted)); box-shadow: 0 0 0 3px color-mix(in srgb, var(--st, transparent) 22%, transparent); }
  :host([data-kind="run"]) .pill i { animation: blink 1.6s ease-in-out infinite; }
  @keyframes blink { 50% { opacity:.35; } }
  .ib { width:38px; height:38px; border-radius:12px; display:flex; align-items:center; justify-content:center; color: var(--h-muted); flex:none;
        background: rgba(127,127,127,.1); transition: background .15s, color .15s; }
  .ib:hover { background: rgba(127,127,127,.18); color: var(--h-text); }
  .ib.on { color:#f4b43a; background: color-mix(in srgb, #f4b43a 18%, transparent); }
  .ib[hidden] { display:none; }

  .hero { display:flex; align-items:center; gap:16px; margin-top:14px; }
  .ring { position:relative; width:112px; height:112px; flex:none; }
  .ring > svg { position:absolute; inset:0; width:100%; height:100%; transform: rotate(-90deg); overflow:visible; }
  .ring .track { stroke: rgba(127,127,127,.18); }
  .ring .bar { stroke: var(--fil, var(--h-accent)); stroke-linecap:round; transition: stroke-dashoffset .6s ease; filter: drop-shadow(0 0 6px color-mix(in srgb, var(--fil, var(--h-accent)) 55%, transparent)); }
  .model { position:absolute; inset:10px; border-radius:50%; overflow:hidden; display:flex; align-items:center; justify-content:center;
           background: radial-gradient(circle at 50% 35%, rgba(127,127,127,.16), rgba(127,127,127,.06)); color: var(--h-muted); }
  .mini { width:100%; height:100%; overflow:visible; }
  .mini .pf { fill: color-mix(in srgb, var(--h-text) 62%, transparent); }
  .mini .pf.dim { opacity:.6; }
  .mini .pb { fill: color-mix(in srgb, var(--h-text) 38%, transparent); }
  .mini .ph { fill: color-mix(in srgb, var(--h-text) 85%, transparent); }
  .mini .pfan { fill: color-mix(in srgb, var(--ha-card-background, var(--card-background-color, #1c1f26)) 70%, transparent); }
  .mini .pn { fill:#f08a3c; }
  .mini .po { fill: var(--fil, var(--h-accent)); transition: height .6s ease, y .6s ease; }
  .mini .sp-c { fill: var(--fil, color-mix(in srgb, var(--h-text) 40%, transparent)); }
  .mini .sp-h { fill: var(--ha-card-background, var(--card-background-color, #1c1f26)); }
  .mini .gantry { transition: transform .6s ease; }
  .mini .head { transform-box: view-box; }
  :host([data-kind="run"]) .mini .head { animation: sweep 2.6s ease-in-out infinite alternate; }
  :host([data-kind="run"]) .mini .spool { transform-origin: 33px 19px; animation: spin 6s linear infinite; }
  :host([data-kind="off"]) .mini { opacity:.45; }
  @keyframes sweep { from { transform: translateX(-9px); } to { transform: translateX(9px); } }
  @keyframes spin { to { transform: rotate(360deg); } }
  .thumb { width:22px; height:22px; border-radius:7px; object-fit:cover; vertical-align:-6px; margin-right:6px; background: rgba(127,127,127,.15); }
  .model img { width:86%; height:86%; object-fit:contain; filter: drop-shadow(0 6px 10px rgba(0,0,0,.3)); }
  .model ha-icon { --mdc-icon-size:38px; opacity:.8; }
  .facts { flex:1; min-width:0; }
  .pct { font-size:2.5em; font-weight:300; letter-spacing:-.04em; line-height:1; font-variant-numeric: tabular-nums; }
  .pct small { font-size:.42em; font-weight:500; margin-left:2px; color: var(--h-muted); letter-spacing:0; }
  .task { margin-top:6px; font-weight:600; font-size:.92em; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .meta { margin-top:3px; font-size:.78em; color: var(--h-muted); line-height:1.45; }
  .meta b { color: var(--h-text); font-weight:600; }
  .stage { display:inline-block; margin-top:6px; font-size:.72em; font-weight:600; padding:3px 9px; border-radius:999px;
           color: var(--h-accent-text, var(--h-accent)); background: color-mix(in srgb, var(--h-accent) 15%, transparent); }
  .stage:empty { display:none; }
  .idle-title { font-size:1.35em; font-weight:500; letter-spacing:-.02em; }

  .layers { margin-top:12px; }
  .layers .lt { display:flex; justify-content:space-between; font-size:.72em; color: var(--h-muted); margin-bottom:5px; font-variant-numeric: tabular-nums; }
  .ticks { display:flex; gap:2px; height:8px; }
  .ticks i { flex:1; border-radius:2px; background: rgba(127,127,127,.16); }
  .ticks i.on { background: var(--fil, var(--h-accent)); }
  .ticks i.now { background: var(--fil, var(--h-accent)); animation: blink 1.2s ease-in-out infinite; }

  .temps { display:grid; grid-template-columns: repeat(2, minmax(0,1fr)); gap:8px; margin-top:12px; }
  .t { border-radius:16px; padding:10px 12px; background: rgba(127,127,127,.08); display:flex; align-items:center; gap:10px; cursor:pointer; }
  .t ha-icon { --mdc-icon-size:20px; color: var(--h-muted); }
  .t.hot ha-icon { color:#f08a3c; }
  .t .tv { flex:1; min-width:0; }
  .t small { display:block; font-size:.7em; color: var(--h-muted); }
  .t b { font-size:1.15em; font-weight:500; font-variant-numeric: tabular-nums; }
  .t b span { font-size:.68em; color: var(--h-muted); font-weight:400; }
  .t .tb { height:3px; margin-top:5px; border-radius:2px; background: rgba(127,127,127,.18); overflow:hidden; }
  .t .tb i { display:block; height:100%; border-radius:2px; background: linear-gradient(90deg, #f2b544, #f08a3c); }
  .t:not(.hot) .tb i { background: rgba(127,127,127,.45); }

  .spools { display:flex; gap:8px; margin-top:12px; }
  .sp { flex:1; min-width:0; display:flex; flex-direction:column; align-items:center; gap:4px; padding:9px 4px 8px; border-radius:14px; cursor:pointer;
        background: rgba(127,127,127,.06); border:1px solid transparent; transition: background .15s; }
  .sp:hover { background: rgba(127,127,127,.12); }
  .sp.active { border-color: color-mix(in srgb, var(--c) 70%, transparent); background: color-mix(in srgb, var(--c) 12%, transparent); }
  .reel { width:30px; height:30px; border-radius:50%; position:relative; background: var(--c);
          box-shadow: inset 0 0 0 2px rgba(255,255,255,.25), inset 0 -6px 10px rgba(0,0,0,.22), 0 3px 8px rgba(0,0,0,.25); }
  .reel::after { content:''; position:absolute; inset:10px; border-radius:50%; background: var(--ha-card-background, var(--card-background-color, #1c1f26)); box-shadow: inset 0 1px 2px rgba(0,0,0,.4); }
  .sp.empty .reel { background:none; box-shadow:none; border:2px dashed rgba(127,127,127,.4); }
  .sp.empty .reel::after { display:none; }
  .sp b { font-size:.72em; font-weight:600; max-width:100%; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .sp small { font-size:.64em; color: var(--h-muted); font-variant-numeric: tabular-nums; }
  .sp.active small { color: var(--h-text); }

  .ctl { display:flex; flex-wrap:wrap; gap:8px; margin-top:12px; align-items:center; }
  .btn { height:40px; padding:0 16px; border-radius:13px; display:inline-flex; align-items:center; justify-content:center; gap:7px; font-weight:600; font-size:.86em;
         background: rgba(127,127,127,.12); }
  .btn:hover { background: rgba(127,127,127,.2); }
  .btn ha-icon { --mdc-icon-size:19px; }
  .btn.primary { background: var(--h-accent); color:#fff; }
  .btn.primary:hover { filter: brightness(1.08); background: var(--h-accent); }
  .btn.stop.confirm { background:#d94848; color:#fff; }
  .btn[hidden] { display:none; }
  .speed { flex:1 1 210px; display:flex; padding:3px; border-radius:13px; background: rgba(127,127,127,.1); }
  .speed button { flex:1; height:34px; padding:0 6px; border-radius:10px; font-size:.72em; font-weight:600; color: var(--h-muted); }
  .speed button.on { background: var(--ha-card-background, var(--card-background-color, #fff)); color: var(--h-text); box-shadow: 0 1px 4px rgba(0,0,0,.15); }
  .speed[hidden] { display:none; }

  .err { margin-top:12px; padding:10px 12px; border-radius:14px; font-size:.8em; display:flex; gap:8px; align-items:flex-start;
         background: color-mix(in srgb, #e05555 14%, transparent); border:1px solid color-mix(in srgb, #e05555 40%, transparent); }
  .err ha-icon { color:#e05555; --mdc-icon-size:19px; flex:none; }
  .err[hidden] { display:none; }

  .cam { margin-top:12px; border-radius:16px; overflow:hidden; background:#000; aspect-ratio:16/9; position:relative; }
  .cam img { display:block; width:100%; height:100%; object-fit:cover; }
  .cam[hidden] { display:none; }
  .cam .live { position:absolute; left:10px; top:10px; font-size:.66em; font-weight:700; letter-spacing:.06em; color:#fff;
               padding:3px 8px; border-radius:8px; background: rgba(0,0,0,.45); }

  @container (max-width: 330px) {
    .ring { width:92px; height:92px; }
    .pct { font-size:2.1em; }
    .speed button { padding:0 6px; }
  }
  :host { container-type: inline-size; }
`;

const KIND_COLOR = { run: '#4caf7d', pause: '#f2b544', done: 'var(--h-accent)', bad: '#e05555', off: 'rgba(127,127,127,.7)', idle: 'rgba(127,127,127,.7)' };
const R = 50;
const C = 2 * Math.PI * R;

if (typeof HTMLElement !== 'undefined' && !customElements.get('home-printer-card')) {
  class HomePrinterCard extends HomeCard {
    static getStubConfig(hass) {
      const id = Object.keys((hass && hass.states) || {}).find((e) => /^sensor\..+_print_status$/.test(e));
      return { entity: id || 'sensor.a1mini_print_status', name: 'A1 mini' };
    }

    validate(config) {
      if (!config.entity && !config.prefix) throw new Error('Podaj `entity` (sensor.…_print_status) albo `prefix` drukarki');
    }

    getCardSize() {
      return 6;
    }

    // The printer's entities, looked up once (and again every minute, for new spools or a renamed printer).
    _resolve(force) {
      if (!force && this._parts && Date.now() - this._resolvedAt < 60000) return this._parts;
      this._parts = findParts(this._hass, this._config);
      this._trayIds = spools(this._hass, this._config, this._parts.prefix).map((t) => t.id);
      this._resolvedAt = Date.now();
      return this._parts;
    }

    watched() {
      const parts = this._resolve();
      return [...Object.entries(parts).filter(([k, v]) => k !== 'prefix' && v).map(([, v]) => v), ...this._trayIds];
    }

    render() {
      this._resolve(true);
      this.shadowRoot.innerHTML = `<style>${STYLE}</style>
        <div class="card">
          <div class="top">
            <span class="dot"><ha-icon icon="mdi:printer-3d-nozzle"></ha-icon></span>
            <div class="name"><b>${escapeHtml(this._config.name || 'Drukarka 3D')}</b><span class="pill"><i></i><span class="st"></span></span></div>
            <button class="ib light" title="Światło w drukarce" aria-label="Światło w drukarce"><ha-icon icon="mdi:lightbulb-outline"></ha-icon></button>
            <button class="ib camb" title="Podgląd z kamery" aria-label="Podgląd z kamery" aria-pressed="false"><ha-icon icon="mdi:cctv"></ha-icon></button>
          </div>
          <div class="cam" hidden><img alt="Kamera drukarki"><span class="live">NA ŻYWO</span></div>
          <div class="hero">
            <div class="ring">
              <svg viewBox="0 0 112 112" aria-hidden="true"><circle class="track" cx="56" cy="56" r="${R}" fill="none" stroke-width="7"/>
                <circle class="bar" cx="56" cy="56" r="${R}" fill="none" stroke-width="7" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${C.toFixed(1)}"/></svg>
              <div class="model">${PRINTER_SVG}</div>
            </div>
            <div class="facts"></div>
          </div>
          <div class="layers" hidden><div class="lt"><span class="ln"></span><span class="lp"></span></div><div class="ticks"></div></div>
          <div class="err" hidden><ha-icon icon="mdi:alert-circle"></ha-icon><span></span></div>
          <div class="temps">
            <div class="t noz" role="button" tabindex="0"><ha-icon icon="mdi:printer-3d-nozzle-heat-outline"></ha-icon><div class="tv"><small>Dysza</small><b></b><div class="tb"><i></i></div></div></div>
            <div class="t bed" role="button" tabindex="0"><ha-icon icon="mdi:radiator"></ha-icon><div class="tv"><small>Stół</small><b></b><div class="tb"><i></i></div></div></div>
          </div>
          <div class="spools"></div>
          <div class="ctl">
            <button class="btn primary pr"><ha-icon icon="mdi:pause"></ha-icon><span>Pauza</span></button>
            <button class="btn stop"><ha-icon icon="mdi:stop"></ha-icon><span>Stop</span></button>
            <div class="speed" role="group" aria-label="Prędkość druku"></div>
          </div>
        </div>`;
      const $ = (q) => this.shadowRoot.querySelector(q);
      const press = (id) => id && this.call('button', 'press', {}, { entity_id: id });
      $('.light').addEventListener('click', () => this._parts.light && this.call('light', 'toggle', {}, { entity_id: this._parts.light }));
      $('.camb').addEventListener('click', () => this._toggleCamera());
      $('.pr').addEventListener('click', () => press(this._info && this._info.kind === 'pause' ? this._parts.resume : this._parts.pause));
      $('.stop').addEventListener('click', (e) => {
        const b = e.currentTarget;
        // Stopping throws the print away: a second tap within 4 s confirms.
        if (!b.classList.contains('confirm')) {
          b.classList.add('confirm');
          b.querySelector('span').textContent = 'Na pewno?';
          clearTimeout(this._stopTimer);
          this._stopTimer = setTimeout(() => { b.classList.remove('confirm'); b.querySelector('span').textContent = 'Stop'; }, 4000);
          return;
        }
        clearTimeout(this._stopTimer);
        b.classList.remove('confirm');
        b.querySelector('span').textContent = 'Stop';
        press(this._parts.stop);
      });
      $('.noz').addEventListener('click', () => moreInfo(this, this._parts.nozzle));
      $('.bed').addEventListener('click', () => moreInfo(this, this._parts.bed));
      $('.ring').addEventListener('click', () => moreInfo(this, this._parts.status));
      this._key = null;
      this.update();
    }

    _toggleCamera() {
      const cam = this.shadowRoot.querySelector('.cam');
      const btn = this.shadowRoot.querySelector('.camb');
      const img = cam.querySelector('img');
      const open = cam.hidden;
      cam.hidden = !open;
      btn.setAttribute('aria-pressed', String(open));
      btn.classList.toggle('on', false);
      clearInterval(this._camTimer);
      this._camTimer = null;
      if (!open) { img.removeAttribute('src'); return; }
      const st = this._hass.states[this._parts.camera];
      const snap = () => { const u = snapshotUrl(this._hass.states[this._parts.camera]); if (u) img.src = u; };
      const live = streamUrl(st);
      let tried = false;
      img.onload = () => { if (!tried && live && !this._camTimer) { tried = true; img.src = live; } };
      img.onerror = () => { snap(); if (!this._camTimer) this._camTimer = setInterval(snap, 2000); };
      snap();
      if (!live) this._camTimer = setInterval(snap, 2000);
    }

    disconnectedCallback() {
      clearInterval(this._camTimer);
      this._camTimer = null;
      const img = this.shadowRoot.querySelector('.cam img');
      if (img) img.removeAttribute('src');
    }

    update() {
      const hass = this._hass;
      const root = this.shadowRoot;
      if (!root.querySelector('.card')) return;
      const p = this._resolve();
      const info = printerInfo(hass, p);
      const trays = spools(hass, this._config, p.prefix);
      const key = JSON.stringify([info, trays, Math.floor(Date.now() / 60000)]);
      if (key === this._key) return;
      this._key = key;
      this._info = info;
      const $ = (q) => root.querySelector(q);
      this.dataset.kind = info.kind;
      const card = $('.card');
      const active = trays.find((t) => t.active && t.color);
      card.style.setProperty('--fil', active ? active.color : '');
      card.style.setProperty('--st', KIND_COLOR[info.kind]);
      $('.pill').style.setProperty('--st', KIND_COLOR[info.kind]);
      $('.st').textContent = info.label;

      const light = $('.light');
      light.hidden = info.light === null;
      light.classList.toggle('on', !!info.light);
      light.querySelector('ha-icon').setAttribute('icon', info.light ? 'mdi:lightbulb-on' : 'mdi:lightbulb-outline');
      $('.camb').hidden = !p.camera;

      const pct = info.busy || info.kind === 'done' ? Math.max(0, Math.min(100, info.progress ?? (info.kind === 'done' ? 100 : 0))) : 0;
      $('.bar').setAttribute('stroke-dashoffset', (C * (1 - pct / 100)).toFixed(1));
      const g = miniGeometry(pct, info.kind);
      const part = $('.mini .po');
      part.setAttribute('height', g.h);
      part.setAttribute('y', g.y);
      $('.mini .gantry').setAttribute('transform', `translate(0 ${g.gantry})`);
      const pic = info.cover && (info.busy || info.kind === 'done') ? `<img class="thumb" src="${escapeHtml(info.cover)}" alt="">` : '';

      const facts = $('.facts');
      if (info.busy) {
        const left = info.remaining !== null && info.remaining > 0 ? `Zostało <b>${duration(info.remaining)}</b>` : '';
        const end = info.end ? ` · koniec <b>${clock(info.end)}</b>` : '';
        facts.innerHTML = `<div class="pct">${Math.round(pct)}<small>%</small></div>
          <div class="task" title="${escapeHtml(info.task)}">${pic}${escapeHtml(info.task || 'Wydruk')}</div>
          <div class="meta">${left}${end}</div>
          <span class="stage">${escapeHtml(info.kind === 'pause' ? 'Wstrzymane' : info.stage)}</span>`;
      } else if (info.kind === 'done') {
        facts.innerHTML = `<div class="idle-title">Wydruk gotowy</div>
          <div class="task">${pic}${escapeHtml(info.task)}</div><div class="meta">Zdejmij model ze stołu</div>`;
      } else if (info.kind === 'bad') {
        facts.innerHTML = `<div class="idle-title">Druk przerwany</div><div class="task">${escapeHtml(info.task)}</div>`;
      } else {
        const last = info.task ? `<div class="meta">Ostatnio: <b>${escapeHtml(info.task)}</b></div>` : '';
        facts.innerHTML = `<div class="idle-title">${info.kind === 'off' ? escapeHtml(info.label) : 'Gotowa do druku'}</div>${last}`;
      }

      // Layers as a row of ticks (at most 40; each tick a share of the layers).
      const lay = $('.layers');
      const hasLayers = info.busy && info.layers > 0 && info.layer !== null;
      lay.hidden = !hasLayers;
      if (hasLayers) {
        const n = Math.min(40, info.layers);
        const done = Math.floor((info.layer / info.layers) * n);
        $('.ticks').innerHTML = Array.from({ length: n }, (_, i) => `<i class="${i < done ? 'on' : i === done && info.kind === 'run' ? 'now' : ''}"></i>`).join('');
        $('.ln').textContent = `Warstwa ${info.layer} z ${info.layers}`;
        $('.lp').textContent = info.speed ? `Prędkość: ${SPEEDS[info.speed] || words(info.speed)}` : '';
      }

      const err = $('.err');
      err.hidden = !info.error;
      err.querySelector('span').textContent = info.errorText || 'Drukarka zgłasza błąd: sprawdź ją w aplikacji Bambu Handy.';

      const temp = (sel, cur, target) => {
        const el = $(sel);
        const hot = target !== null && target > 0;
        el.classList.toggle('hot', hot);
        el.querySelector('b').innerHTML = cur === null ? '–' : `${Math.round(cur)}°${hot ? `<span> / ${Math.round(target)}°</span>` : ''}`;
        const fill = hot && cur !== null ? Math.min(100, (cur / target) * 100) : cur !== null ? Math.min(100, (cur / 120) * 100) : 0;
        el.querySelector('.tb i').style.width = `${fill}%`;
        el.hidden = cur === null && target === null;
      };
      temp('.noz', info.nozzle, info.nozzleTarget);
      temp('.bed', info.bed, info.bedTarget);

      const sp = $('.spools');
      sp.hidden = !trays.length;
      sp.innerHTML = trays.map((t, i) => `<div class="sp ${t.active ? 'active' : ''} ${t.empty ? 'empty' : ''}" data-i="${i}" style="--c:${escapeHtml(t.color || '#888')}"
          role="button" tabindex="0" title="${escapeHtml([t.name, t.type].filter(Boolean).join(' · ') || 'Pusto')}">
          <span class="reel"></span><b>${escapeHtml(t.empty ? 'Pusto' : t.type || '—')}</b><small>${t.external ? 'zewn.' : t.remain !== null ? `${t.remain}%` : `#${i + 1}`}</small></div>`).join('');
      sp.querySelectorAll('.sp').forEach((el) => el.addEventListener('click', () => moreInfo(this, trays[Number(el.dataset.i)].id)));

      const ctl = $('.ctl');
      ctl.hidden = !info.busy && !info.speeds.length;
      const pr = $('.pr');
      pr.hidden = !info.busy || !(info.kind === 'pause' ? p.resume : p.pause);
      pr.querySelector('ha-icon').setAttribute('icon', info.kind === 'pause' ? 'mdi:play' : 'mdi:pause');
      pr.querySelector('span').textContent = info.kind === 'pause' ? 'Wznów' : 'Pauza';
      $('.stop').hidden = !info.busy || !p.stop;
      const speed = $('.speed');
      speed.hidden = !info.busy || !info.speeds.length;
      speed.innerHTML = info.speeds.map((o) => `<button class="${o === info.speed ? 'on' : ''}" data-o="${escapeHtml(o)}">${escapeHtml(SPEEDS[o] || words(o))}</button>`).join('');
      speed.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => this.call('select', 'select_option', { option: b.dataset.o }, { entity_id: p.speed })));
    }
  }
  customElements.define('home-printer-card', HomePrinterCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'home-printer-card', name: 'Home – drukarka 3D', description: 'Bambu Lab (A1 mini i inne): postęp z podglądem modelu, temperatury, filamenty, pauza, prędkość, światło i kamera' });
}
