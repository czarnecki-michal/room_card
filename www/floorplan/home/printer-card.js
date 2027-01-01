// 3D printer (Bambu Lab A1 / A1 mini / P1 / X1 through the ha-bambulab integration):
// the printer drawn from the front with the print growing on its bed, time left and layers, nozzle
// and bed, the filament (one external spool, or the AMS trays), pause / stop, print speed, the chamber light and the camera.
import { sending, track } from '../live.js';
import { on, paint } from '../paint.js';
import { BASE, HomeCard, escapeHtml, moreInfo, clock } from './common.js';
import { snapshotUrl, streamUrl } from '../modules/camera.js';
import { PRINTER_PIGMENT } from '../pigment.js';

// Entity of each part: tried as `<domain>.<prefix>_<suffix>`, else by the entity's translation key.
export const PARTS = {
  status: ['sensor', ['print_status']],
  stage: ['sensor', ['current_stage', 'stage']],
  progress: ['sensor', ['print_progress']],
  remaining: ['sensor', ['remaining_time']],
  end: ['sensor', ['end_time']],
  task: ['sensor', ['task_name', 'subtask_name', 'gcode_filename', 'gcode_file']],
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
  length: ['sensor', ['print_length']],
};

export const STATUS = {
  idle: ['Wolna', 'idle'], running: ['Drukuje', 'run'], printing: ['Drukuje', 'run'], prepare: ['Przygotowanie', 'run'],
  init: ['Przygotowanie', 'run'], slicing: ['Cięcie modelu', 'run'], pause: ['Wstrzymana', 'pause'], paused: ['Wstrzymana', 'pause'],
  finish: ['Gotowe', 'done'], finished: ['Gotowe', 'done'], failed: ['Błąd druku', 'bad'], offline: ['Offline', 'off'],
  unavailable: ['Niedostępna', 'off'], unknown: ['Nieznany stan', 'off'],
};

const STAGES = {
  printing: 'Drukowanie', heatbed_preheating: 'Grzanie stołu', heating_hotend: 'Grzanie dyszy', auto_bed_leveling: 'Poziomowanie stołu',
  scanning_bed_surface: 'Skanowanie stołu', calibrating_extrusion: 'Kalibracja ekstruzji', calibrating_extrusion_flow: 'Kalibracja przepływu',
  changing_filament: 'Zmiana filamentu', cleaning_nozzle_tip: 'Czyszczenie dyszy', homing_toolhead: 'Bazowanie głowicy',
  checking_extruder_temperature: 'Sprawdzanie temperatury', cooling_chamber: 'Chłodzenie', paused_user: 'Wstrzymane',
  paused_filament_runout: 'Skończył się filament', paused_front_cover_falling: 'Pauza: osłona', paused_nozzle_temperature_malfunction: 'Pauza: temperatura dyszy',
  filament_loading: 'Ładowanie filamentu', filament_unloading: 'Wysuwanie filamentu', calibrating_motor_noise: 'Kalibracja silników',
  inspecting_first_layer: 'Kontrola pierwszej warstwy', sweeping_xy_mech_mode: 'Kompensacja drgań', waiting_for_heatbed_temperature: 'Grzanie stołu',
  identifying_build_plate_type: 'Rozpoznawanie płyty', motor_noise_calibration: 'Kalibracja silników', idle: '',
};

const SPEEDS = { silent: 'Cichy', standard: 'Standard', sport: 'Sport', ludicrous: 'Turbo' };

const num = (st) => {
  const v = st ? Number(st.state) : NaN;
  return Number.isFinite(v) ? v : null;
};
const words = (s) => String(s || '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

const STATUS_ID = /^sensor\..+_(print_status|status_druku)$/;

// The print status sensor: from the config, else the first one of the integration. Entity ids follow
// Home Assistant's language (…_status_druku), so the registry's translation key decides first.
export function statusEntity(hass, config) {
  if (config.entity) return config.entity;
  const states = (hass && hass.states) || {};
  const reg = (hass && hass.entities) || {};
  if (config.prefix) return [`sensor.${config.prefix}_print_status`, `sensor.${config.prefix}_status_druku`].find((id) => states[id]);
  return Object.keys(states).find((id) => reg[id] && reg[id].platform === 'bambu_lab' && reg[id].translation_key === 'print_status')
    || Object.keys(states).find((id) => STATUS_ID.test(id));
}

export function printerPrefix(hass, config) {
  if (config.prefix) return config.prefix;
  const id = statusEntity(hass, config);
  return id ? id.replace(/^\w+\./, '').replace(/_(print_status|status_druku)$/, '') : null;
}

// part -> entity id (or undefined): from `entities`, else the same device's entity with that
// translation key, else by name.
export function findParts(hass, config) {
  const prefix = printerPrefix(hass, config);
  const states = (hass && hass.states) || {};
  const reg = (hass && hass.entities) || {};
  const over = config.entities || {};
  const status = statusEntity(hass, config);
  const device = (reg[status] && reg[status].device_id) || null;
  const out = { prefix, device };
  const ids = Object.keys(states);
  const find = (domain, keys) => {
    const mine = ids.filter((id) => id.startsWith(`${domain}.`) && reg[id]
      && (device ? reg[id].device_id === device : prefix && id.startsWith(`${domain}.${prefix}_`)));
    for (const k of keys) {
      const hit = mine.find((id) => reg[id].translation_key === k);
      if (hit) return hit;
    }
    return prefix ? keys.map((k) => `${domain}.${prefix}_${k}`).find((id) => states[id]) : undefined;
  };
  for (const [part, [domain, keys]] of Object.entries(PARTS)) out[part] = over[part] || find(domain, keys);
  if (!over.status && status) out.status = status;
  // Some printers give the camera as a picture only.
  if (!out.camera) out.camera = find('image', ['p1p_camera', 'camera']);
  return out;
}

// The spools: AMS trays in order, then the external spool. Each { id, color, type, name, remain, active, empty, external }.
// Without an AMS (or with `ams: false`) that is the external spool alone, and it is the one in use.
export function spools(hass, config, parts) {
  const states = (hass && hass.states) || {};
  const reg = (hass && hass.entities) || {};
  const devices = (hass && hass.devices) || {};
  const { prefix, device } = parts;
  const keyOf = (id) => reg[id] && reg[id].translation_key;
  const isExternal = (id) => keyOf(id) === 'external_spool' || /external_?spool/.test(id);
  const mine = (id) => {
    const d = reg[id] && reg[id].device_id;
    if (device && d) return d === device || Boolean(devices[d] && devices[d].via_device_id === device);
    return Boolean(prefix) && id.startsWith(`sensor.${prefix}_`);
  };
  let ids = config.trays || Object.keys(states)
    .filter((id) => id.startsWith('sensor.') && (keyOf(id) === 'tray' || /_tray_\d+$/.test(id) || isExternal(id)) && mine(id))
    .sort((a, b) => (isExternal(a) - isExternal(b)) || a.localeCompare(b, 'en', { numeric: true }));
  if (config.ams === false) ids = ids.filter(isExternal);
  const list = ids.map((id) => states[id]).filter(Boolean).map((st) => {
    const a = st.attributes;
    const m = typeof a.color === 'string' && /^#?([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(a.color);
    const color = m && m[2] !== '00' ? `#${m[1]}` : null;
    const type = a.type && a.type !== 'Empty' ? a.type : '';
    const empty = a.empty === true || (!type && !color) || st.state === 'empty';
    return {
      id: st.entity_id,
      color,
      type: type || (empty ? '' : String(st.state)),
      name: a.name || a.filament_name || '',
      remain: typeof a.remain === 'number' && a.remain >= 0 ? a.remain : null,
      active: a.active === true || a.in_use === true,
      empty,
      external: isExternal(st.entity_id),
    };
  });
  if (list.length === 1 && list[0].external) list[0].active = !list[0].empty;
  return list;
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
    weight: num(s('weight')),
    length: num(s('length')),
    error: errorSt ? errorSt.state === 'on' : false,
    errorText: errorSt && errorSt.state === 'on' ? (errorSt.attributes.Error || errorSt.attributes['1-Error'] || errorSt.attributes.error || '') : '',
  };
}

// The printer from the front, in the proportions of an A1 mini: the column on the right, the arm
// reaching left from its drive box, the bed on a low base with the screen in its corner, the spool
// hung on the column. The arm climbs with the print, which fills in from the bed up.
const PART = 'M136 357 C124 330 122 312 138 292 C146 281 145 268 138 254 L178 254 C171 268 170 281 178 292 C194 312 192 330 180 357 Z';
export const PRINTER_SVG = `<svg class="mini" viewBox="0 0 388 451" aria-hidden="true">
  <defs>
    <linearGradient id="g-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fbfbfc"/><stop offset="1" stop-color="#d3d6db"/></linearGradient>
    <linearGradient id="g-col" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9da1a8"/><stop offset=".16" stop-color="#c9ccd1"/><stop offset=".8" stop-color="#dfe1e5"/><stop offset="1" stop-color="#a9adb4"/></linearGradient>
    <linearGradient id="g-arm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eceef0"/><stop offset=".5" stop-color="#c3c7cc"/><stop offset="1" stop-color="#a4a8af"/></linearGradient>
    <pattern id="g-lay" width="8" height="5" patternUnits="userSpaceOnUse"><rect width="8" height="1.2" fill="#000" opacity=".16"/></pattern>
    <clipPath id="g-cut"><rect class="cut" x="100" y="357" width="120" height="0"/></clipPath>
  </defs>
  <ellipse cx="222" cy="443" rx="128" ry="6" fill="#000" opacity=".22"/>
  <g class="spool"><circle class="sp-c" cx="318" cy="222" r="58"/><circle cx="318" cy="222" r="57" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3"/>
    <circle cx="318" cy="222" r="44" fill="none" stroke="#000" stroke-opacity=".14" stroke-width="2"/><circle cx="318" cy="222" r="26" fill="#3a3d44"/>
    <path d="M318 199v46M295 222h46" stroke="#6a6e76" stroke-width="5"/></g>
  <rect x="262" y="54" width="51" height="340" rx="5" fill="url(#g-col)"/><rect x="262" y="52" width="51" height="13" rx="5" fill="#5d6067"/>
  <path d="M277 68V388M299 68V388" stroke="#8d9198" stroke-width="1.5" opacity=".55"/>
  <g fill="#8a8e95"><circle cx="288" cy="190" r="3"/><circle cx="288" cy="232" r="3"/><circle cx="288" cy="274" r="3"/><circle cx="288" cy="316" r="3"/></g>
  <path d="M232 372h7v26h-7z" fill="#4a4d54"/>
  <path d="M118 437V405q0-10 10-10h10l3-14q1-7 8-7h38q7 0 8 7l3 14h54v42q0 2-2 2H120q-2 0-2-2z" fill="url(#g-body)"/>
  <rect x="248" y="386" width="80" height="53" rx="6" fill="url(#g-body)"/><rect x="253" y="391" width="70" height="40" rx="3.5" fill="#0c0d10"/>
  <text class="scr" x="288" y="419" text-anchor="middle"></text>
  <rect x="122" y="364" width="98" height="11" rx="3" fill="#33363c"/>
  <rect class="plate" x="60" y="357" width="197" height="7.5" rx="2.5"/>
  <path class="ghost" d="${PART}"/>
  <g clip-path="url(#g-cut)"><path class="po" d="${PART}"/><path d="${PART}" fill="url(#g-lay)"/></g>
  <g class="gantry">
    <path d="M6 143h13v28h38v21H11q-5 0-5-5z" fill="#6d7178"/>
    <rect x="3" y="117" width="26" height="33" rx="6" fill="#84888f"/>
    <rect x="22" y="120" width="292" height="26" fill="url(#g-arm)"/><path d="M22 133h292" stroke="#8f939a" stroke-width="1.5" opacity=".6"/>
    <rect x="306" y="98" width="64" height="61" rx="8" fill="url(#g-body)"/><rect x="370" y="104" width="13" height="20" rx="4" fill="#5d6067"/>
    <path d="M292 82h27q8 0 8 8v9h-14v-7h-21z" fill="#d9dbdf"/>
    <g class="head">
      <rect x="150" y="17" width="16" height="56" rx="3" fill="#c5c8cd"/><rect x="149" y="13" width="18" height="9" rx="3" fill="#5d6067"/>
      <path d="M130 146h57v18l-9 5h-39l-9-5z" fill="#3c3f45"/>
      <path d="M133 76q0-9 9-9h37q6 0 8 6l5 13v55q0 9-9 9h-41q-9 0-9-9z" fill="url(#g-body)"/>
      <circle cx="165" cy="103" r="15.5" fill="#34363b"/><circle cx="165" cy="103" r="6.5" fill="#d8a93c"/>
      <path d="M150 166h16l-5 8v4h-6v-4z" fill="#c98f2e"/>
    </g>
  </g>
</svg>`;

// Where the arm and the print's edge sit, for `pct` (0–100) and the printer's state (SVG units).
export function miniGeometry(pct, kind) {
  const bedTop = 357;
  const maxH = 103;
  const nozzle = 178;
  const busy = kind === 'run' || kind === 'pause';
  const shown = busy || kind === 'done' || kind === 'bad';
  const h = shown ? Math.max(busy ? 1 : 0, (Math.min(100, Math.max(0, pct)) / 100) * maxH) : 0;
  const top = bedTop - h;
  // The nozzle tip rests on the print while printing; parked high otherwise.
  const gantry = busy ? top - nozzle : 12;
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
  .view { flex:0 0 44%; max-width:210px; padding:10px 8px 6px; border-radius:20px; cursor:pointer;
          background: radial-gradient(circle at 45% 55%, color-mix(in srgb, var(--fil, var(--h-accent)) 16%, transparent), transparent 72%), rgba(127,127,127,.09); }
  .mini { display:block; width:100%; height:auto; overflow:visible; }
  .mini .plate { fill:#26282d; stroke:#6b6f77; stroke-width:1; }
  .mini.hot .plate { stroke:#f08a3c; stroke-width:2; }
  .mini .po { fill: var(--fil, var(--h-accent)); }
  .mini .ghost { fill: none; stroke: color-mix(in srgb, var(--h-text) 38%, transparent); stroke-width:2; stroke-dasharray:5 5; display:none; }
  :host([data-kind="run"]) .mini .ghost, :host([data-kind="pause"]) .mini .ghost { display:inline; }
  .mini .cut { transition: height .6s ease, y .6s ease; }
  .mini .sp-c { fill: var(--reel, #8d9199); }
  .mini .spool.none { display:none; }
  .mini .scr { font: 600 23px/1 var(--ha-font-family-body, system-ui, sans-serif); fill:#fff; }
  .mini .gantry { transition: transform .6s ease; }
  :host([data-kind="run"]) .mini .head { animation: sweep 2.6s ease-in-out infinite alternate; }
  :host([data-kind="run"]) .mini .spool { transform-origin: 318px 222px; animation: spin 14s linear infinite; }
  :host([data-kind="off"]) .mini { opacity:.45; }
  @keyframes sweep { from { transform: translateX(-24px); } to { transform: translateX(24px); } }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .mini .head, .mini .spool, .pill i, .ticks i { animation:none !important; } }
  .thumb { width:22px; height:22px; border-radius:7px; object-fit:cover; vertical-align:-6px; margin-right:6px; background: rgba(127,127,127,.15); }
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

  /* one external spool: a row of its own */
  .sp.one { flex-direction:row; gap:12px; padding:10px 14px 10px 12px; border-color:transparent; background: rgba(127,127,127,.08); }
  .sp.one .reel { width:36px; height:36px; flex:none; }
  .sp.one .reel::after { inset:12px; }
  .sp.one .fn { flex:1; min-width:0; }
  .sp.one b { display:block; font-size:.9em; }
  .sp.one small { display:block; font-size:.72em; margin-top:1px; color: var(--h-muted); }
  .sp.one .use { text-align:right; flex:none; }
  .sp.one .use b { font-weight:500; font-variant-numeric: tabular-nums; }

  .ctl { display:flex; flex-wrap:wrap; gap:8px; margin-top:12px; align-items:center; }
  .btn { height:40px; padding:0 16px; border-radius:13px; display:inline-flex; align-items:center; justify-content:center; gap:7px; font-weight:600; font-size:.86em;
         background: rgba(127,127,127,.12); }
  .btn:hover { background: rgba(127,127,127,.2); }
  .btn ha-icon { --mdc-icon-size:19px; }
  .btn.primary { background: var(--h-accent); color:var(--home-on-accent, #fff); }
  .btn.primary:hover { filter: brightness(1.08); background: var(--h-accent); }
  .btn:disabled { opacity:.65; cursor:default; }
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
    .hero { gap:12px; }
    .pct { font-size:2.1em; }
    .speed button { padding:0 6px; }
  }
  :host { container-type: inline-size; }
` + PRINTER_PIGMENT;

const KIND_COLOR = { run: '#4caf7d', pause: '#f2b544', done: 'var(--h-accent)', bad: '#e05555', off: 'rgba(127,127,127,.7)', idle: 'rgba(127,127,127,.7)' };

// Very dark or very pale filament would vanish on the card: lean it towards the text colour.
export function visibleColor(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return l < 0.16 || l > 0.88 ? `color-mix(in srgb, ${hex} 62%, var(--h-text))` : hex;
}

if (typeof HTMLElement !== 'undefined' && !customElements.get('home-printer-card')) {
  class HomePrinterCard extends HomeCard {
    static getStubConfig(hass) {
      return { entity: statusEntity(hass, {}) || 'sensor.a1mini_print_status', name: 'A1 mini' };
    }

    getCardSize() {
      return 6;
    }

    // The printer's entities, looked up once (and again every minute, for new spools or a renamed printer).
    _resolve(force) {
      if (!force && this._parts && Date.now() - this._resolvedAt < 60000) return this._parts;
      this._parts = findParts(this._hass, this._config);
      this._trayIds = spools(this._hass, this._config, this._parts).map((t) => t.id);
      this._resolvedAt = Date.now();
      return this._parts;
    }

    watched() {
      const parts = this._resolve();
      return [...Object.entries(parts).filter(([k, v]) => k !== 'prefix' && k !== 'device' && v).map(([, v]) => v), ...this._trayIds];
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
            <div class="view">${PRINTER_SVG}</div>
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
      // The printer needs a few seconds: until its status changes the button says what was sent.
      const press = (id, what) => {
        if (!id) return;
        const undo = track(this._hass, this, this._parts.status, what);
        Promise.resolve(this.call('button', 'press', {}, { entity_id: id })).catch(undo);
      };
      $('.light').addEventListener('click', () => this._parts.light && this.call('light', this._info && this._info.light ? 'turn_off' : 'turn_on', {}, { entity_id: this._parts.light }));
      $('.camb').addEventListener('click', () => this._toggleCamera());
      $('.pr').addEventListener('click', () => (this._info && this._info.kind === 'pause' ? press(this._parts.resume, 'resume') : press(this._parts.pause, 'pause')));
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
        press(this._parts.stop, 'stop');
      });
      $('.noz').addEventListener('click', () => moreInfo(this, this._parts.nozzle));
      $('.bed').addEventListener('click', () => moreInfo(this, this._parts.bed));
      $('.view').addEventListener('click', () => moreInfo(this, this._parts.status));
      this._key = null;
      this.update();
    }

    // No AMS: the spool on the printer, with what this print takes from it.
    _oneSpool(t, info) {
      const grams = (info.busy || info.kind === 'done') && info.weight > 0 ? `${info.weight.toLocaleString('pl-PL', { maximumFractionDigits: 1 })} g` : '';
      const metres = grams && info.length > 0 ? ` · ${info.length.toLocaleString('pl-PL', { maximumFractionDigits: 1 })} m` : '';
      const title = t.empty ? 'Nie ustawiono filamentu' : t.name || t.type;
      const sub = t.empty ? 'Wybierz go w Bambu Studio lub Handy' : ['Szpula na drukarce', t.name && !t.name.includes(t.type) ? t.type : ''].filter(Boolean).join(' · ');
      return `<div class="sp one ${t.empty ? 'empty' : ''}" data-i="0" style="--c:${escapeHtml(t.color || '#888')}" role="button" tabindex="0">
          <span class="reel"></span><span class="fn"><b>${escapeHtml(title)}</b><small>${escapeHtml(sub)}</small></span>
          ${grams ? `<span class="use"><b>${grams}${metres}</b><small>na ten wydruk</small></span>` : ''}</div>`;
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
      const live = this._parts.camera.startsWith('camera.') ? streamUrl(st) : null;
      let tried = false;
      img.onload = () => { if (!tried && live && !this._camTimer) { tried = true; img.src = live; } };
      img.onerror = () => { snap(); if (!this._camTimer) this._camTimer = setInterval(snap, 2000); };
      snap();
      if (!live) this._camTimer = setInterval(snap, 2000);
    }

    // Back on this view with the camera open: show its picture again.
    connectedCallback() {
      const cam = this.shadowRoot.querySelector('.cam');
      if (!cam || cam.hidden) return;
      cam.hidden = true;
      this._toggleCamera();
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
      const trays = spools(hass, this._config, p);
      const sent = sending(p.status);
      const key = JSON.stringify([info, trays, sent, Math.floor(Date.now() / 60000)]);
      if (key === this._key) return;
      this._key = key;
      this._info = info;
      const $ = (q) => root.querySelector(q);
      this.dataset.kind = info.kind;
      const card = $('.card');
      const active = trays.find((t) => t.active && t.color);
      card.style.setProperty('--fil', active ? visibleColor(active.color) : '');
      card.style.setProperty('--reel', active ? active.color : '');
      card.style.setProperty('--st', KIND_COLOR[info.kind]);
      $('.pill').style.setProperty('--st', KIND_COLOR[info.kind]);
      $('.st').textContent = info.label;

      const light = $('.light');
      light.hidden = info.light === null;
      light.classList.toggle('on', !!info.light);
      light.querySelector('ha-icon').setAttribute('icon', info.light ? 'mdi:lightbulb-on' : 'mdi:lightbulb-outline');
      $('.camb').hidden = !p.camera;

      const pct = info.busy || info.kind === 'done' ? Math.max(0, Math.min(100, info.progress ?? (info.kind === 'done' ? 100 : 0))) : 0;
      const g = miniGeometry(pct, info.kind);
      const edge = $('.mini .cut');
      edge.setAttribute('height', g.h);
      edge.setAttribute('y', g.y);
      $('.mini .gantry').setAttribute('transform', `translate(0 ${g.gantry})`);
      $('.mini').classList.toggle('hot', info.bedTarget > 0);
      // An AMS stands beside the printer: only the external spool hangs on the column.
      const reel = trays.find((t) => t.external && !t.empty);
      $('.mini .spool').classList.toggle('none', !reel || (trays.length > 1 && !reel.active));
      $('.mini .scr').textContent = info.kind === 'pause' ? 'II' : info.busy ? `${Math.round(pct)}%` : info.kind === 'done' ? '✓' : info.kind === 'bad' ? '!' : '';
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
      const one = trays.length === 1 && trays[0].external;
      paint(sp, one ? this._oneSpool(trays[0], info) : trays.map((t, i) => `<div class="sp ${t.active ? 'active' : ''} ${t.empty ? 'empty' : ''}" data-i="${i}" style="--c:${escapeHtml(t.color || '#888')}"
          role="button" tabindex="0" title="${escapeHtml([t.name, t.type].filter(Boolean).join(' · ') || 'Pusto')}">
          <span class="reel"></span><b>${escapeHtml(t.empty ? 'Pusto' : t.type || '—')}</b><small>${t.external ? 'zewn.' : t.remain !== null ? `${t.remain}%` : `#${i + 1}`}</small></div>`).join(''));
      sp.querySelectorAll('.sp').forEach((el) => on(el, 'click', () => moreInfo(this, trays[Number(el.dataset.i)].id)));

      const ctl = $('.ctl');
      ctl.hidden = !info.busy && !info.speeds.length;
      const pr = $('.pr');
      pr.hidden = !info.busy || !(info.kind === 'pause' ? p.resume : p.pause);
      pr.querySelector('ha-icon').setAttribute('icon', info.kind === 'pause' ? 'mdi:play' : 'mdi:pause');
      pr.querySelector('span').textContent = sent === 'pause' ? 'Wstrzymuję…' : sent === 'resume' ? 'Wznawiam…' : info.kind === 'pause' ? 'Wznów' : 'Pauza';
      pr.disabled = !!sent;
      const stop = $('.stop');
      stop.disabled = sent === 'stop';
      if (!stop.classList.contains('confirm')) stop.querySelector('span').textContent = sent === 'stop' ? 'Zatrzymuję…' : 'Stop';
      $('.stop').hidden = !info.busy || !p.stop;
      const speed = $('.speed');
      speed.hidden = !info.busy || !info.speeds.length;
      paint(speed, info.speeds.map((o) => `<button class="${o === info.speed ? 'on' : ''}" data-o="${escapeHtml(o)}">${escapeHtml(SPEEDS[o] || words(o))}</button>`).join(''));
      speed.querySelectorAll('button').forEach((b) => on(b, 'click', () => this.call('select', 'select_option', { option: b.dataset.o }, { entity_id: p.speed })));
    }
  }
  customElements.define('home-printer-card', HomePrinterCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'home-printer-card', name: 'Home – drukarka 3D', description: 'Bambu Lab (A1 mini i inne): postęp z podglądem modelu, temperatury, filamenty, pauza, prędkość, światło i kamera' });
}
