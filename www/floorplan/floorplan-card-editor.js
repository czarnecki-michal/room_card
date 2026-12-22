// Visual editor for floorplan-card: point it at the .sh3d, name rooms, add and drag entities.
import { renderPlanSvg, viewBox, toPercent, escapeHtml } from './plan-render.js';
import { loadModel, modelUrl, configModel, withRoomNames } from './model-loader.js';
import { moduleFor } from './modules/registry.js';
import { fetchSegments, vacuumRooms } from './modules/vacuum.js';
import { CARD_VERSION } from './version.js';
import { temperatureEntities, humidityEntities } from './rooms.js';
import { compressSh3d } from './sh3d-compress.js';

// ---- pure config helpers (never mutate their input) ----

const clone = (config) => ({ ...config, entities: [...(config.entities || [])] });

// The Sweet Home file the card reads (`model`). Room names an older plan_data kept move to
// room_names, and the stored plan goes: the card computes it from the file.
export function setModel(config, path) {
  const next = clone(config);
  const p = String(path || '').trim();
  delete next.twin;
  if (!p) {
    delete next.model;
    return next;
  }
  next.model = p;
  const legacy = (config.plan_data && config.plan_data.rooms) || [];
  const names = { ...(config.room_names || {}) };
  for (const r of legacy) if (r.name && names[r.id] === undefined) names[r.id] = r.name;
  if (Object.keys(names).length) next.room_names = names;
  delete next.plan_data;
  delete next.plan;
  return next;
}

// What the card shows: '2d' (the plan), '3d' (the model), or 'both' (a 2D / 3D switch).
export function setMode(config, mode) {
  const next = clone(config);
  if (mode === '2d' || mode === '3d') next.mode = mode;
  else delete next.mode;
  return next;
}

// Room names the user gave (they win over the names in the Sweet Home file).
export function renameRoom(config, roomId, name) {
  const next = clone(config);
  const names = { ...(config.room_names || {}) };
  const n = String(name || '').trim();
  if (n) names[roomId] = n;
  else delete names[roomId];
  if (Object.keys(names).length) next.room_names = names;
  else delete next.room_names;
  return next;
}

// Room sensors live in `room_temperatures` / `room_humidities: { <room id>: <entity> }`.
function setRoomSensor(config, key, roomId, entityId) {
  const next = clone(config);
  const map = { ...(config[key] || {}) };
  const id = String(entityId || '').trim();
  if (id) map[roomId] = id;
  else delete map[roomId];
  if (Object.keys(map).length) next[key] = map;
  else delete next[key];
  return next;
}

export const setRoomTemperature = (config, roomId, entityId) => setRoomSensor(config, 'room_temperatures', roomId, entityId);
export const setRoomHumidity = (config, roomId, entityId) => setRoomSensor(config, 'room_humidities', roomId, entityId);

// Pixels a finger must move before an icon on the preview starts to drag (a tap jitters).
const DRAG_SLOP = 6;

export function addEntity(config, entityId, bounds) {
  if ((config.entities || []).some((e) => e.entity === entityId)) return config;
  const b = bounds || { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  const next = clone(config);
  next.entities.push({
    entity: entityId,
    x: Math.round((b.minX + b.maxX) / 2),
    y: Math.round((b.minY + b.maxY) / 2),
  });
  return next;
}

export function moveEntity(config, index, x, y, bounds) {
  const b = bounds;
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const next = clone(config);
  next.entities[index] = {
    ...next.entities[index],
    x: Math.round(clamp(x, b.minX, b.maxX)),
    y: Math.round(clamp(y, b.minY, b.maxY)),
  };
  return next;
}

// Links a plan room to a vacuum segment (Roborock room id); empty segment removes the link.
export function setVacuumRoom(config, index, roomId, segment) {
  const rooms = { ...(config.entities[index].rooms || {}) };
  if (segment === '' || segment === null || segment === undefined) delete rooms[roomId];
  else rooms[roomId] = Number(segment);
  return updateEntity(config, index, { rooms: Object.keys(rooms).length ? rooms : null });
}

export function updateEntity(config, index, patch) {
  const next = clone(config);
  const ent = { ...next.entities[index] };
  for (const [key, value] of Object.entries(patch)) {
    if (value === '' || value === null || value === undefined) delete ent[key];
    else ent[key] = value;
  }
  next.entities[index] = ent;
  return next;
}

export function removeEntity(config, index) {
  const next = clone(config);
  next.entities.splice(index, 1);
  return next;
}

// ---- objects added in the card (config `objects`): a model file in www, placed on the plan ----

export function addObject(config, bounds) {
  const b = bounds || { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  const next = clone(config);
  const objects = [...(config.objects || [])];
  objects.push({
    id: `o${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`,
    name: `Obiekt ${objects.length + 1}`,
    model: '',
    x: Math.round((b.minX + b.maxX) / 2),
    y: Math.round((b.minY + b.maxY) / 2),
    angle: 0,
  });
  next.objects = objects;
  return next;
}

export function updateObject(config, index, patch) {
  const next = clone(config);
  const objects = [...(config.objects || [])];
  const o = { ...objects[index] };
  for (const [key, value] of Object.entries(patch)) {
    if (value === '' || value === null || value === undefined || (typeof value === 'number' && Number.isNaN(value))) delete o[key];
    else o[key] = value;
  }
  objects[index] = o;
  next.objects = objects;
  return next;
}

export function moveObject(config, index, x, y, bounds) {
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  return updateObject(config, index, {
    x: Math.round(clamp(x, bounds.minX, bounds.maxX)),
    y: Math.round(clamp(y, bounds.minY, bounds.maxY)),
  });
}

export function rotateObject(config, index, by) {
  const a = Number((config.objects || [])[index].angle) || 0;
  return updateObject(config, index, { angle: (((a + by) % 360) + 360) % 360 });
}

export function removeObject(config, index) {
  const next = clone(config);
  const objects = [...(config.objects || [])];
  objects.splice(index, 1);
  if (objects.length) next.objects = objects;
  else delete next.objects;
  return next;
}

// Card options that are a plain switch: true when on.
export function setFlag(config, key, on, defaultOn) {
  const next = clone(config);
  if (on === defaultOn) delete next[key];
  else next[key] = on;
  return next;
}

export function plural(n, [one, few, many]) {
  if (n === 1) return `${n} ${one}`;
  const d = n % 10;
  const dd = n % 100;
  return `${n} ${d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many}`;
}

// ---- element ----

const STYLE = `
  :host { display:block; color: var(--primary-text-color, #e6e9ee); --line: rgba(255,255,255,.12); --soft: rgba(255,255,255,.04); }
  .sec { border:1px solid var(--line); border-radius:14px; padding:14px; margin-bottom:12px; background: var(--soft); }
  .sec > summary { list-style:none; cursor:pointer; display:flex; align-items:center; gap:10px; }
  .sec > summary::-webkit-details-marker { display:none; }
  .sec > summary::after { content:'▾'; margin-left:auto; opacity:.5; transition: transform .2s; }
  .sec:not([open]) > summary::after { transform: rotate(-90deg); }
  .sec[open] > summary { margin-bottom:12px; }
  .num { width:24px; height:24px; border-radius:50%; flex:none; display:inline-flex; align-items:center; justify-content:center;
         background: var(--primary-color, #4fa3ff); color:#fff; font-size:.8rem; font-weight:600; }
  .sec h3 { margin:0; font-size:1rem; font-weight:600; }
  .sec .what { font-size:.8rem; opacity:.6; font-weight:400; margin-left:4px; }
  .ver { opacity:.45; font-size:.75rem; margin-left:auto; }
  .hint { font-size:.8rem; opacity:.65; margin:6px 2px 0; }
  .field { display:flex; flex-direction:column; gap:4px; font-size:.85rem; margin-bottom:10px; }
  .field > b { font-weight:500; }
  .modes { display:flex; gap:6px; flex-wrap:wrap; margin:4px 0 10px; }
  .modes button { flex:1; min-width:120px; padding:10px 12px; border-radius:12px; cursor:pointer; font:inherit; text-align:left;
                  border:1px solid var(--line); background: var(--soft); color:inherit; }
  .modes button b { display:block; font-weight:600; }
  .modes button span { font-size:.78rem; opacity:.65; }
  .modes button.on { border-color: var(--primary-color, #4fa3ff); background: rgba(79,163,255,.14); }
  .shrink { display:inline-flex; align-items:center; gap:6px; padding:5px 12px; border-radius:16px; cursor:pointer;
            background: rgba(255,255,255,.1); font-size:.85rem; }
  .shrink input { display:none; }
  .status { opacity:.75; font-size:.88rem; }
  .status.ok::before { content:'✓ '; color:#7bd88f; }
  .opt { display:flex; align-items:center; gap:8px; font-size:.9rem; cursor:pointer; margin:6px 0; }
  .opt select { font:inherit; padding:5px 8px; border-radius:8px; color:inherit; background: var(--card-background-color, #1f2630);
                border:1px solid var(--line); margin-left:auto; }
  .error { display:block; color: var(--error-color, #ff6b6b); font-size:.88rem; margin-top:4px; }
  .help { font-size:.82rem; opacity:.8; margin:6px 0 0; }
  .help summary { cursor:pointer; opacity:.85; }
  .help ol { margin:6px 0 0; padding-left:20px; line-height:1.5; }
  .preview { position:relative; border-radius:12px; overflow:hidden; background:#1b2027; touch-action:none; }
  .preview svg { display:block; width:100%; height:auto; }
  .room { fill:#232a33; stroke:#2c343f; stroke-width:2; cursor:pointer; }
  .room:hover { fill:#28313b; }
  .room.selected { fill:#2e3b4c; stroke: var(--primary-color, #4fa3ff); stroke-width:4; }
  .furniture { fill:none; stroke:rgba(255,255,255,.1); stroke-width:1.5; pointer-events:none; }
  .furn .f-base { fill:rgba(255,255,255,.04); stroke:rgba(255,255,255,.16); stroke-width:1.5; }
  .furn .f-line { fill:none; stroke:rgba(255,255,255,.14); stroke-width:1.5; }
  .furn .f-solid { fill:rgba(255,255,255,.25); stroke:none; }
  .furn.high .f-base, .furn.high .f-line { fill:none; stroke-dasharray:5 4; opacity:.7; }
  .wall { fill:none; stroke:#c9d1d9; pointer-events:none; }
  .window { stroke:#7fb2e5; stroke-width:6; }
  .door { stroke:#1b2027; stroke-width:9; }
  .room-label { fill:rgba(255,255,255,.5); font:500 26px system-ui, sans-serif; text-anchor:middle;
                dominant-baseline:middle; pointer-events:none; }
  .drag-badge { position:absolute; transform:translate(-50%,-50%); width:36px; height:36px; border-radius:50%;
                display:flex; align-items:center; justify-content:center; cursor:grab; user-select:none;
                background: var(--primary-color, #4fa3ff); color:#fff; box-shadow:0 2px 8px rgba(0,0,0,.5);
                border:2px solid rgba(255,255,255,.85); touch-action:none; z-index:2; }
  .drag-badge.dragging { cursor:grabbing; transform:translate(-50%,-50%) scale(1.15); z-index:3; }
  .drag-badge.hl, .drag-obj.hl { outline:3px solid #ffd166; }
  .ent.flash { animation: ent-flash 1.6s ease; }
  @keyframes ent-flash { 0%, 60% { box-shadow: inset 0 0 0 2px #ffd166; background: rgba(255,209,102,.12); } 100% { box-shadow:none; } }
  .drag-obj { position:absolute; box-sizing:border-box; border:2px dashed #ffd166; border-radius:4px; background:rgba(255,209,102,.16);
              cursor:grab; touch-action:none; user-select:none; z-index:1; }
  .drag-obj span { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%); white-space:nowrap; font-size:11px;
                   font-weight:600; color:#ffd166; text-shadow:0 1px 2px #000; pointer-events:none; }
  .drag-obj.dragging { cursor:grabbing; background:rgba(255,209,102,.3); }
  .legend { display:flex; gap:14px; flex-wrap:wrap; font-size:.8rem; opacity:.7; margin-top:8px; }
  .legend i { display:inline-block; width:12px; height:12px; border-radius:50%; background: var(--primary-color, #4fa3ff); vertical-align:-2px; margin-right:4px; }
  .legend i.o { border-radius:2px; background:rgba(255,209,102,.3); border:1px dashed #ffd166; }
  input[type=text], input[type=number] { flex:1; min-width:0; box-sizing:border-box; padding:7px 9px; border-radius:8px; font:inherit;
                     border:1px solid var(--line); background: rgba(255,255,255,.04); color:inherit; }
  input:focus { outline:none; border-color: var(--primary-color, #4fa3ff); }
  .rooms { width:100%; border-collapse:separate; border-spacing:0 6px; font-size:.85rem; }
  .rooms th { text-align:left; font-weight:500; opacity:.6; font-size:.75rem; text-transform:uppercase; letter-spacing:.06em; padding:0 4px; }
  .rooms td { padding:0 3px; }
  .rooms td:first-child { width:1.6em; text-align:right; opacity:.55; }
  .rooms input { width:100%; }
  .ents { display:flex; flex-direction:column; gap:8px; }
  .ent { display:grid; grid-template-columns: 36px minmax(0,1.3fr) minmax(0,1fr) 32px; gap:6px 8px; align-items:center;
         padding:8px; border-radius:12px; border:1px solid var(--line); background: rgba(0,0,0,.12); }
  .ent > ha-icon { justify-self:center; }
  .ent .who { display:flex; flex-direction:column; gap:4px; min-width:0; }
  .ent .id { font-size:.75rem; opacity:.6; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  button.remove { background:none; border:0; color:inherit; cursor:pointer; opacity:.6; border-radius:50%; height:32px; width:32px; }
  button.remove:hover { opacity:1; background:rgba(255,255,255,.08); }
  .add { display:flex; gap:8px; margin-top:10px; align-items:center; }
  .add button, .btn { padding:7px 14px; border-radius:8px; border:0; cursor:pointer; font:inherit;
                background: rgba(255,255,255,.1); color:inherit; }
  .btn.primary { background: var(--primary-color, #4fa3ff); color:#fff; }
  .add ha-form { flex:1; }
  .add-place { margin-top:8px; }
  .drag-badge.new { animation: fp-new 1.1s ease-in-out infinite; z-index:3; }
  @keyframes fp-new { 50% { box-shadow: 0 0 0 6px color-mix(in srgb, var(--primary-color, #4fa3ff) 45%, transparent); } }
  .ent .ent-power, .ent .vac-rooms { grid-column: 2 / -1; }
  .vac-rooms summary { cursor:pointer; font-size:.85rem; opacity:.8; }
  .vac-rooms label { display:grid; grid-template-columns: 1fr 1fr; gap:6px; align-items:center; font-size:.85rem; margin:4px 0; }
  .vac-rooms select, .vac-rooms input { font:inherit; padding:5px 6px; border-radius:8px; color:inherit;
    background: var(--card-background-color, #1f2630); border:1px solid var(--divider-color, rgba(255,255,255,.15)); }
  .objs { display:flex; flex-direction:column; gap:8px; }
  .obj { padding:10px; border-radius:12px; border:1px solid var(--line); background: rgba(0,0,0,.12); display:flex; flex-direction:column; gap:8px; }
  .obj .row { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
  .obj .row label { display:flex; flex-direction:column; gap:2px; font-size:.72rem; opacity:.85; flex:1; min-width:70px; }
  .obj .rot { display:flex; align-items:center; gap:4px; font-size:.85rem; }
  .obj .rot button { width:32px; height:32px; border-radius:8px; border:0; cursor:pointer; background: rgba(255,255,255,.1); color:inherit; }
  .obj .obj-name { font-weight:600; }
  @media (max-width: 500px) { .ent { grid-template-columns: 30px minmax(0,1fr) 32px; } .ent .ent-icon { grid-column: 2 / 3; } }
`;

if (typeof HTMLElement !== 'undefined' && !customElements.get('floorplan-card-editor')) {
  class FloorplanCardEditor extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._config = { entities: [] };
      this._status = '';
      this._error = '';
      this._selectedRoom = null;
    }

    setConfig(config) {
      if (config === this._lastFired) return; // echo of our own change
      this._config = { ...config, entities: config.entities || [] };
      this._loadPlan();
      this._render();
    }

    // The plan shown in the preview: computed from the model file, or an older plan_data.
    get _planView() {
      const base = this._base && this._base.key === this._planKey() ? this._base.plan : this._config.plan_data;
      return base ? withRoomNames(base, this._config) : null;
    }

    _planKey() {
      const m = configModel(this._config);
      return m ? modelUrl(m) : null;
    }

    _loadPlan() {
      const key = this._planKey();
      if (!key || (this._base && this._base.key === key) || this._loading === key) return;
      this._loading = key;
      this._status = 'Wczytywanie modelu…';
      this._error = '';
      loadModel(configModel(this._config), {
        onProgress: (i, n) => {
          const st = this.shadowRoot.querySelector('.status');
          if (st) st.textContent = `Kształty mebli z modeli 3D: ${i}/${n}…`;
        },
      }).then((m) => {
        if (this._loading !== key) return;
        this._base = { key, plan: m.plan };
        this._status = '';
      }).catch((err) => {
        if (this._loading !== key) return;
        this._base = null;
        this._status = '';
        this._error = err.message;
      }).finally(() => {
        if (this._loading === key) this._loading = null;
        this._render();
      });
    }

    set hass(hass) {
      const first = !this._hass;
      this._hass = hass;
      if (this._form) this._form.hass = hass;
      if (first) this._render();
    }

    _fire(config, rerender = true) {
      this._config = config;
      this._lastFired = config;
      this.dispatchEvent(new CustomEvent('config-changed', { detail: { config }, bubbles: true, composed: true }));
      if (rerender) this._render();
    }

    _render() {
      const cfg = this._config;
      const plan = this._planView;
      this._plan = plan;
      const rooms = plan ? plan.rooms : [];
      const model = configModel(cfg);
      const summary = plan
        ? `${plural(rooms.length, ['pokój', 'pokoje', 'pokoi'])} · ${plural((plan.furniture || []).length, ['mebel', 'meble', 'mebli'])}`
          + (model ? ` · plik ${modelUrl(model)}` : ' · plan zapisany w karcie (podaj plik, żeby mieć 3D)')
        : cfg.plan
          ? `Plan z pliku: ${cfg.plan}`
          : '';
      const ok = !!plan && !this._error && !this._status;
      const objects = cfg.objects || [];
      this._secOpen = this._secOpen || {};
      const sec = (key, n, title, what, body, open = true) => `<details class="sec" data-sec="${key}" ${(this._secOpen[key] ?? open) ? 'open' : ''}>
          <summary><span class="num">${n}</span><h3>${title}<span class="what">${what}</span></h3></summary>${body}</details>`;
      this.shadowRoot.innerHTML = `
        <style>${STYLE}</style>
        ${sec('file', 1, 'Plik i rodzaj karty', '', `
          <label class="field"><b>Plik Sweet Home 3D (.sh3d) <span class="ver">v${CARD_VERSION}</span></b>
            <input type="text" class="opt-model" value="${escapeHtml(model || '')}" placeholder="homeassistant/www/mieszkanie.sh3d"></label>
          <p class="hint">Wrzuć plik do folderu <b>homeassistant/www/</b> (dodatek File editor) i wpisz tu jego ścieżkę albo samą nazwę.
            Z tego pliku karta rysuje plan 2D i model 3D.</p>
          <p><span class="status ${ok ? 'ok' : ''}">${escapeHtml(this._status || summary)}</span>
            ${this._error ? `<span class="error">${escapeHtml(this._error)}</span>` : ''}</p>
          <details class="help"><summary>Jak wrzucić plik i co, gdy się nie da?</summary><ol>
            <li>Ustawienia → Dodatki → File editor → Otwórz. Kliknij ikonę folderu u góry.</li>
            <li>Wejdź do <b>www</b> (nie ma go? Utwórz folder i uruchom Home Assistant ponownie).</li>
            <li>Ikona „Upload file”, wskaż plik .sh3d. Po zmianie mieszkania w Sweet Home podmień ten plik.</li>
            <li>Home Assistant przyjmuje pliki do ok. 16 MB, a Sweet Home zapisuje modele bez kompresji:
              <label class="shrink"><input type="file" class="shrink-file" accept=".sh3d,application/zip">🗜 Zmniejsz plik .sh3d</label>
              <span class="shrink-status">${escapeHtml(this._shrinkStatus || '')}</span></li></ol></details>
          <div class="field" style="margin-top:12px"><b>Rodzaj karty</b></div>
          <div class="modes">${[
            ['2d', 'Plan 2D', 'Widok z góry, ikony urządzeń'],
            ['3d', 'Model 3D', 'Mieszkanie w 3D, pokoje i światło dnia'],
            ['both', '2D + 3D', 'Plan z przełącznikiem na 3D'],
          ].map(([m, t, d]) => `<button class="mode${(cfg.mode || 'both') === m ? ' on' : ''}" data-mode="${m}"><b>${t}</b><span>${d}</span></button>`).join('')}</div>`)}
        ${plan ? sec('place', 2, 'Rozmieszczenie', 'przeciągnij ikony i obiekty', `
          <div class="preview">${renderPlanSvg(plan)}</div>
          <div class="add add-ent add-place"></div>
          <div class="legend"><span><i></i>urządzenie</span>${objects.length ? '<span><i class="o"></i>obiekt 3D</span>' : ''}
            <span>klik w pokój → jego nazwa niżej</span></div>`) : ''}
        ${plan ? sec('rooms', 3, 'Pokoje', 'nazwy i czujniki pod nazwą', `
          <table class="rooms"><thead><tr><th></th><th>Nazwa</th><th>🌡 Temperatura</th><th>💧 Wilgotność</th></tr></thead><tbody>${rooms
            .map((r) => `<tr><td>${r.index}</td>
              <td><input type="text" class="room-name" data-room-id="${escapeHtml(r.id)}" value="${escapeHtml(r.name || '')}" placeholder="Pokój ${r.index}"></td>
              <td><input type="text" class="room-temp" data-room-id="${escapeHtml(r.id)}" list="fp-temp-entities" title="Temperatura w pokoju"
                value="${escapeHtml((cfg.room_temperatures || {})[r.id] || '')}" placeholder="sensor.… / climate.…"></td>
              <td><input type="text" class="room-hum" data-room-id="${escapeHtml(r.id)}" list="fp-hum-entities" title="Wilgotność w pokoju"
                value="${escapeHtml((cfg.room_humidities || {})[r.id] || '')}" placeholder="sensor.… / humidifier.…"></td></tr>`)
            .join('')}</tbody></table>
          <datalist id="fp-temp-entities">${temperatureEntities(this._hass && this._hass.states)
            .map((id) => `<option value="${escapeHtml(id)}"></option>`).join('')}</datalist>
          <datalist id="fp-hum-entities">${humidityEntities(this._hass && this._hass.states)
            .map((id) => `<option value="${escapeHtml(id)}"></option>`).join('')}</datalist>`) : ''}
        ${sec('ents', plan ? 4 : 2, 'Urządzenia', `${cfg.entities.length || ''}`, `
          <div class="ents">${cfg.entities
            .map((e, i) => `<div class="ent" data-i="${i}">
                <ha-icon icon="${escapeHtml(this._iconFor(e))}"></ha-icon>
                <div class="who"><input type="text" class="ent-name" placeholder="Nazwa (domyślnie z HA)" value="${escapeHtml(e.name || '')}">
                  <span class="id" title="${escapeHtml(e.entity)}">${escapeHtml(e.entity)}</span></div>
                <input type="text" class="ent-icon" placeholder="Ikona (mdi:…)" value="${escapeHtml(e.icon || '')}">
                <button class="remove" title="Usuń">✕</button>
                ${e.entity.startsWith('vacuum.') && plan ? this._vacRoomsHtml(e, plan) : ''}
                ${e.entity.startsWith('media_player.') ? `<input type="text" class="ent-power" value="${escapeHtml(e.power_entity || '')}"
                  placeholder="Blokada / zasilanie: input_boolean.… albo switch.… (opcjonalnie)">` : ''}
              </div>`)
            .join('')}</div>
          ${plan ? '<p class="hint">Nowe urządzenie dodasz pod planem w punkcie 2: pojawi się na środku planu, od razu do przeciągnięcia.</p>' : '<div class="add add-ent"></div>'}`)}
        ${plan && model ? sec('objs', 5, 'Obiekty 3D', 'własne modele w widoku 3D', `
          <div class="objs">${objects.map((o, i) => `<div class="obj" data-i="${i}">
              <div class="row"><input type="text" class="obj-name" value="${escapeHtml(o.name || '')}" placeholder="Nazwa">
                <button class="remove obj-remove" title="Usuń obiekt">✕</button></div>
              <label class="field"><span>Urządzenie (jego ikona stanie nad obiektem)</span>
                <input type="text" class="obj-entity" list="fp-all-entities" value="${escapeHtml(o.entity || '')}" placeholder="np. fan.klarta (opcjonalnie)"></label>
              <label class="field"><span>Plik modelu w www (.glb, .gltf, .obj, .dae)</span>
                <input type="text" class="obj-model" value="${escapeHtml(o.model || '')}" placeholder="homeassistant/www/modele/oczyszczacz.glb"></label>
              <div class="row">
                <label>Szerokość cm<input type="number" class="obj-dim" data-k="width" min="1" value="${o.width ?? ''}" placeholder="auto"></label>
                <label>Głębokość cm<input type="number" class="obj-dim" data-k="depth" min="1" value="${o.depth ?? ''}" placeholder="auto"></label>
                <label>Wysokość cm<input type="number" class="obj-dim" data-k="height" min="1" value="${o.height ?? ''}" placeholder="auto"></label>
                <label>Nad podłogą cm<input type="number" class="obj-dim" data-k="elevation" min="0" value="${o.elevation ?? ''}" placeholder="0"></label>
              </div>
              <div class="row"><span class="rot">Obrót <button class="obj-rot" data-by="-15" title="Obróć w lewo o 15°">⟲</button>
                <b class="obj-angle">${Number(o.angle) || 0}°</b><button class="obj-rot" data-by="15" title="Obróć w prawo o 15°">⟳</button></span>
                <span class="hint">Pozycję ustawiasz, przeciągając żółty prostokąt na planie wyżej.</span></div>
            </div>`).join('')}</div>
          <datalist id="fp-all-entities">${Object.keys((this._hass && this._hass.states) || {}).sort()
            .map((id) => `<option value="${escapeHtml(id)}"></option>`).join('')}</datalist>
          <div class="add"><button class="btn primary obj-add">+ Dodaj obiekt</button></div>
          <details class="help"><summary>Skąd wziąć model i jak go ustawić?</summary><ol>
            <li>Modele znajdziesz np. na Sketchfab albo w 3D Warehouse. Najlepiej pobierz <b>GLB</b> (jeden plik z teksturami).</li>
            <li>Wrzuć plik do <b>homeassistant/www/</b> (np. do podfolderu modele) i wpisz jego ścieżkę wyżej.</li>
            <li>Podaj jeden wymiar, np. wysokość: pozostałe dopasują się w proporcji. Podaj wszystkie trzy, żeby rozciągnąć model.</li>
            <li>Obiekt widać w widoku 3D, a na planie 2D jako prostokąt.</li></ol></details>`) : ''}
        ${sec('opts', plan ? (model ? 6 : 5) : 3, 'Opcje', '', `
          <label class="opt"><input type="checkbox" class="opt-group" ${cfg.group ? 'checked' : ''}>
            Grupuj ikony leżące blisko siebie (2D, klik rozwija grupę)</label>
          ${model ? `<label class="opt"><input type="checkbox" class="opt-daylight" ${cfg.daylight === false ? '' : 'checked'}>
            Światło według słońca w 3D (noc: ciemno, świecą lampy)</label>
          <label class="opt">Jasność w nocy <input type="range" class="opt-night" min="0" max="100" step="5"
            value="${cfg.night_brightness ?? 35}"><span class="opt-night-val">${cfg.night_brightness ?? 35}%</span></label>
          <label class="opt"><input type="checkbox" class="opt-shadows" ${cfg.twin_shadows === false ? '' : 'checked'}>
            Cienie w 3D (wyłącz na słabym tablecie)</label>
          <label class="opt"><input type="checkbox" class="opt-full" ${cfg.full_height === false ? '' : 'checked'}>
            Na telefonie model 3D na całą wysokość ekranu</label>
          <label class="opt"><input type="checkbox" class="opt-intro" ${cfg.intro === false ? '' : 'checked'}>
            Przelot kamery przy wczytaniu 3D</label>` : ''}
          <label class="opt">Meble na planie 2D <select class="opt-furniture">
            <option value="" ${!cfg.furniture && cfg.furniture !== false ? 'selected' : ''}>kształty z modeli</option>
            <option value="boxes" ${cfg.furniture === 'boxes' ? 'selected' : ''}>proste prostokąty</option>
            <option value="off" ${cfg.furniture === false ? 'selected' : ''}>ukryte</option></select></label>`, false)}`;
      this._bind();
    }

    // Plan room → Roborock room. "auto" matches by name in the card.
    _vacRoomsHtml(conf, plan) {
      this._vacSegs = this._vacSegs || {};
      const segs = this._vacSegs[conf.entity];
      if (segs === undefined && this._hass) {
        this._vacSegs[conf.entity] = null;
        fetchSegments(this._hass, conf.entity)
          .catch(() => [])
          .then((list) => { this._vacSegs[conf.entity] = list; this._render(); });
      }
      const auto = new Map(vacuumRooms(plan.rooms, { entity: conf.entity }, segs || [])
        .filter((r) => r.roomId).map((r) => [r.roomId, r]));
      const rows = plan.rooms.map((r) => {
        const val = conf.rooms && conf.rooms[r.id] !== undefined ? String(conf.rooms[r.id]) : '';
        const a = auto.get(r.id);
        const input = segs && segs.length
          ? `<select class="vac-room" data-room-id="${escapeHtml(r.id)}">
              <option value="">${a ? `auto: ${escapeHtml(a.name)} (${a.segment})` : '— brak —'}</option>
              ${segs.map((g) => `<option value="${g.segment}" ${val === String(g.segment) ? 'selected' : ''}>${escapeHtml(g.name)} (${g.segment})</option>`).join('')}
            </select>`
          : `<input class="vac-room" type="number" data-room-id="${escapeHtml(r.id)}" value="${escapeHtml(val)}" placeholder="id segmentu">`;
        return `<label><span>${escapeHtml(r.name || r.id)}</span>${input}</label>`;
      }).join('');
      const note = segs === null || segs === undefined ? 'Pobieranie pokoi z odkurzacza…'
        : segs.length ? 'Pokoje z planu połączone z pokojami odkurzacza. „auto” łączy po nazwie.'
          : 'Odkurzacz nie podał pokoi (usługa roborock.get_maps). Pokoje muszą być wydzielone i nazwane w aplikacji Roborock '
            + '(Mapa → Edytuj → Podziel pokoje / Nazwij). Możesz też wpisać id segmentów ręcznie.';
      return `<details class="vac-rooms"><summary>Pokoje do sprzątania</summary><p class="hint">${note}</p>${rows}</details>`;
    }

    _iconFor(conf) {
      const stateObj = this._hass && this._hass.states[conf.entity];
      return moduleFor(conf).badge(stateObj, conf, this._hass).icon;
    }

    _bind() {
      const root = this.shadowRoot;
      root.querySelectorAll('.modes .mode').forEach((b) => b.addEventListener('click', () => {
        this._fire(setMode(this._config, b.dataset.mode));
      }));
      root.querySelector('.shrink-file').addEventListener('change', (e) => this._shrink(e.target.files[0]));
      root.querySelectorAll('details.sec').forEach((d) => d.addEventListener('toggle', () => { this._secOpen[d.dataset.sec] = d.open; }));
      const flag = (sel, key, defaultOn) => {
        const el = root.querySelector(sel);
        if (el) el.addEventListener('change', () => this._fire(setFlag(this._config, key, el.checked, defaultOn), false));
      };
      flag('.opt-daylight', 'daylight', true);
      flag('.opt-shadows', 'twin_shadows', true);
      flag('.opt-intro', 'intro', true);
      flag('.opt-full', 'full_height', true);
      const night = root.querySelector('.opt-night');
      if (night) {
        night.addEventListener('input', () => { root.querySelector('.opt-night-val').textContent = `${night.value}%`; });
        night.addEventListener('change', () => {
          const next = { ...this._config };
          if (Number(night.value) === 35) delete next.night_brightness;
          else next.night_brightness = Number(night.value);
          this._fire(next, false);
        });
      }
      const furn = root.querySelector('.opt-furniture');
      if (furn) furn.addEventListener('change', () => {
        const next = { ...this._config };
        if (furn.value === 'boxes') next.furniture = 'boxes';
        else if (furn.value === 'off') next.furniture = false;
        else delete next.furniture;
        this._fire(next, false);
        this._refreshPreview();
      });
      // Objects added in the card.
      const objAdd = root.querySelector('.obj-add');
      if (objAdd) objAdd.addEventListener('click', () => {
        this._secOpen.objs = true;
        this._fire(addObject(this._config, this._plan && this._plan.bounds));
      });
      root.querySelectorAll('.obj').forEach((row) => {
        const i = Number(row.dataset.i);
        row.querySelector('.obj-name').addEventListener('change', (e) => {
          this._fire(updateObject(this._config, i, { name: e.target.value.trim() }), false);
          this._refreshPreview();
        });
        row.querySelector('.obj-entity').addEventListener('change', (e) => {
          this._fire(updateObject(this._config, i, { entity: e.target.value.trim() }), false);
          this._refreshPreview();
        });
        row.querySelector('.obj-model').addEventListener('change', (e) => {
          this._fire(updateObject(this._config, i, { model: e.target.value.trim() }), false);
        });
        row.querySelectorAll('.obj-dim').forEach((inp) => inp.addEventListener('change', () => {
          const v = inp.value === '' ? '' : Math.max(0, Number(inp.value));
          this._fire(updateObject(this._config, i, { [inp.dataset.k]: v }), false);
          this._refreshPreview();
        }));
        row.querySelectorAll('.obj-rot').forEach((b) => b.addEventListener('click', () => {
          this._fire(rotateObject(this._config, i, Number(b.dataset.by)), false);
          row.querySelector('.obj-angle').textContent = `${this._config.objects[i].angle || 0}°`;
          this._refreshPreview();
        }));
        row.querySelector('.obj-remove').addEventListener('click', () => this._fire(removeObject(this._config, i)));
        row.addEventListener('mouseenter', () => this._highlightObj(i, true));
        row.addEventListener('mouseleave', () => this._highlightObj(i, false));
      });
      root.querySelector('.opt-model').addEventListener('change', (e) => {
        this._fire(setModel(this._config, e.target.value), false);
        this._loadPlan();
        this._render();
      });
      root.querySelector('.opt-group').addEventListener('change', (e) => {
        const next = { ...this._config };
        if (e.target.checked) next.group = true;
        else delete next.group;
        this._fire(next, false);
      });
      root.querySelectorAll('.room-temp').forEach((input) => {
        input.addEventListener('change', () => {
          this._fire(setRoomTemperature(this._config, input.dataset.roomId, input.value), false);
        });
      });
      root.querySelectorAll('.room-hum').forEach((input) => {
        input.addEventListener('change', () => {
          this._fire(setRoomHumidity(this._config, input.dataset.roomId, input.value), false);
        });
      });
      root.querySelectorAll('.room-name').forEach((input) => {
        input.addEventListener('change', () => {
          this._fire(renameRoom(this._config, input.dataset.roomId, input.value), false);
          this._refreshPreview();
        });
        input.addEventListener('focus', () => this._selectRoom(input.dataset.roomId, false));
      });
      root.querySelectorAll('.ent').forEach((row) => {
        const i = Number(row.dataset.i);
        row.querySelector('.ent-name').addEventListener('change', (e) => {
          this._fire(updateEntity(this._config, i, { name: e.target.value.trim() }), false);
          this._refreshPreview();
        });
        row.querySelector('.ent-icon').addEventListener('change', (e) => {
          this._fire(updateEntity(this._config, i, { icon: e.target.value.trim() }), false);
          row.querySelector('ha-icon').setAttribute('icon', this._iconFor(this._config.entities[i]));
          this._refreshPreview();
        });
        row.querySelectorAll('.vac-room').forEach((sel) => sel.addEventListener('change', () => {
          this._fire(setVacuumRoom(this._config, i, sel.dataset.roomId, sel.value), false);
        }));
        const vac = row.querySelector('details.vac-rooms');
        if (vac) {
          this._vacOpen = this._vacOpen || new Set();
          if (this._vacOpen.has(i)) vac.open = true;
          vac.addEventListener('toggle', () => (vac.open ? this._vacOpen.add(i) : this._vacOpen.delete(i)));
        }
        const power = row.querySelector('.ent-power');
        if (power) power.addEventListener('change', (e) => {
          this._fire(updateEntity(this._config, i, { power_entity: e.target.value.trim() }), false);
          this._refreshPreview();
        });
        row.querySelector('.remove').addEventListener('click', () => this._fire(removeEntity(this._config, i)));
        row.addEventListener('mouseenter', () => this._highlight(i, true));
        row.addEventListener('mouseleave', () => this._highlight(i, false));
      });
      if (this._plan) this._bindPreview();
      this._renderAdd();
    }

    _bindPreview() {
      const preview = this.shadowRoot.querySelector('.preview');
      const svg = preview.querySelector('svg');
      const plan = this._plan;
      const vb = viewBox(plan);
      svg.querySelectorAll('path.room').forEach((p) =>
        p.addEventListener('click', () => this._selectRoom(p.dataset.roomId, true)));
      if (this._selectedRoom) this._selectRoom(this._selectedRoom, false);

      (this._config.objects || []).forEach((o, i) => {
        const box = document.createElement('div');
        box.className = 'drag-obj';
        box.dataset.i = String(i);
        box.title = o.name || 'Obiekt 3D';
        box.innerHTML = '<span></span>';
        box.firstChild.textContent = o.name || '';
        const w = Number(o.width) || 40;
        const d = Number(o.depth) || 40;
        box.style.width = `${(w / vb.w) * 100}%`;
        box.style.height = `${(d / vb.h) * 100}%`;
        const put = (x, y) => {
          const { left, top } = toPercent(vb, x, y);
          box.style.left = `${left}%`;
          box.style.top = `${top}%`;
          box.style.transform = `translate(-50%,-50%) rotate(${Number(o.angle) || 0}deg)`;
        };
        put(o.x, o.y);
        let at = null;
        const toPlan = (e) => {
          const pt = svg.createSVGPoint();
          pt.x = e.clientX;
          pt.y = e.clientY;
          return pt.matrixTransform(svg.getScreenCTM().inverse());
        };
        box.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          const p = toPlan(e);
          at = { dx: o.x - p.x, dy: o.y - p.y, x: o.x, y: o.y, sx: e.clientX, sy: e.clientY, id: e.pointerId, moving: false };
          try { box.setPointerCapture(e.pointerId); } catch (err) { /* the pointer is gone */ }
        });
        box.addEventListener('pointermove', (e) => {
          if (!at || e.pointerId !== at.id) return;
          if (!at.moving) {
            if (Math.hypot(e.clientX - at.sx, e.clientY - at.sy) < DRAG_SLOP) return;
            at.moving = true;
            box.classList.add('dragging');
          }
          const p = toPlan(e);
          at.x = p.x + at.dx;
          at.y = p.y + at.dy;
          put(at.x, at.y);
        });
        const end = () => {
          if (!at) return;
          box.classList.remove('dragging');
          const { x, y, moving } = at;
          at = null;
          if (!moving) return;
          setTimeout(() => {
            this._fire(moveObject(this._config, i, x, y, plan.bounds), false);
            o = this._config.objects[i];
            put(o.x, o.y);
          }, 0);
        };
        box.addEventListener('pointerup', end);
        box.addEventListener('pointercancel', end);
        preview.appendChild(box);
      });
      // Entities linked to an object follow it: no badge of their own to drag.
      const onObject = new Set((this._config.objects || []).map((o) => o && o.entity).filter(Boolean));
      this._config.entities.forEach((conf, i) => {
        if (onObject.has(conf.entity)) return;
        const badge = document.createElement('div');
        badge.className = `drag-badge${conf.entity === this._justAdded ? ' new' : ''}`;
        badge.dataset.i = String(i);
        badge.dataset.entity = conf.entity;
        badge.title = conf.name || conf.entity;
        badge.innerHTML = `<ha-icon icon="${escapeHtml(this._iconFor(conf))}"></ha-icon>`;
        const place = (x, y) => {
          const { left, top } = toPercent(vb, x, y);
          badge.style.left = `${left}%`;
          badge.style.top = `${top}%`;
        };
        place(conf.x, conf.y);
        let pos = null;
        const toModel = (e) => {
          const pt = svg.createSVGPoint();
          pt.x = e.clientX;
          pt.y = e.clientY;
          const p = pt.matrixTransform(svg.getScreenCTM().inverse());
          const b = plan.bounds;
          return {
            x: Math.min(Math.max(p.x, b.minX), b.maxX),
            y: Math.min(Math.max(p.y, b.minY), b.maxY),
          };
        };
        // A drag starts only after the finger really moves (a tap always jitters a pixel or two);
        // the change is saved once the finger is up, outside the pointer event. A tap shows the
        // device's settings below.
        let start = null;
        badge.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          start = { x: e.clientX, y: e.clientY, id: e.pointerId };
          pos = null;
          try { badge.setPointerCapture(e.pointerId); } catch (err) { /* the pointer is gone */ }
        });
        badge.addEventListener('pointermove', (e) => {
          if (!start || e.pointerId !== start.id) return;
          if (!pos) {
            if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < DRAG_SLOP) return;
            badge.classList.add('dragging');
          }
          pos = toModel(e);
          place(pos.x, pos.y);
        });
        const end = (e) => {
          if (!start) return;
          const moved = pos;
          start = null;
          pos = null;
          badge.classList.remove('dragging');
          if (!moved) {
            if (e.type === 'pointerup') setTimeout(() => this._showEntity(i), 0);
            return;
          }
          if (Math.round(moved.x) === conf.x && Math.round(moved.y) === conf.y) return;
          setTimeout(() => {
            if (conf.entity === this._justAdded) { this._justAdded = null; badge.classList.remove('new'); }
            this._fire(moveEntity(this._config, i, moved.x, moved.y, plan.bounds), false);
            conf = this._config.entities[i];
          }, 0);
        };
        badge.addEventListener('pointerup', end);
        badge.addEventListener('pointercancel', end);
        badge.addEventListener('click', (e) => e.stopPropagation());
        preview.appendChild(badge);
      });
    }

    _refreshPreview() {
      const preview = this.shadowRoot.querySelector('.preview');
      this._plan = this._planView;
      if (!preview || !this._plan) return;
      preview.innerHTML = renderPlanSvg(this._plan);
      this._bindPreview();
    }

    _selectRoom(roomId, focus) {
      this._selectedRoom = roomId;
      const root = this.shadowRoot;
      root.querySelectorAll('path.room').forEach((p) => p.classList.toggle('selected', p.dataset.roomId === roomId));
      if (focus) {
        const input = root.querySelector(`.room-name[data-room-id="${CSS.escape(roomId)}"]`);
        if (input) input.focus();
      }
    }

    _highlightObj(i, on) {
      const box = this.shadowRoot.querySelector(`.drag-obj[data-i="${i}"]`);
      if (box) box.classList.toggle('hl', on);
    }

    // A tapped icon on the preview: open the devices section, scroll to the device and flash it.
    _showEntity(i) {
      const root = this.shadowRoot;
      const row = root.querySelector(`.ent[data-i="${i}"]`);
      if (!row) return;
      const sec = row.closest('details.sec');
      if (sec && !sec.open) sec.open = true;
      row.scrollIntoView({ behavior: 'smooth', block: 'center' });
      row.classList.remove('flash');
      void row.offsetWidth;
      row.classList.add('flash');
      this._highlight(i, true);
      clearTimeout(this._flashTimer);
      this._flashTimer = setTimeout(() => {
        row.classList.remove('flash');
        this._highlight(i, false);
      }, 1600);
    }

    _highlight(i, on) {
      const badge = this.shadowRoot.querySelector(`.drag-badge[data-i="${i}"]`);
      if (badge) badge.classList.toggle('hl', on);
    }

    // Recompresses a .sh3d in the browser and downloads the smaller copy (same name), ready to upload.
    async _shrink(file) {
      if (!file) return;
      const say = (t) => {
        this._shrinkStatus = t;
        const el = this.shadowRoot.querySelector('.shrink-status');
        if (el) el.textContent = t;
      };
      const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
      try {
        say('Kompresowanie…');
        const out = await compressSh3d(await file.arrayBuffer(), {
          onProgress: (i, n) => say(`Kompresowanie… ${Math.round((i / n) * 100)}%`),
        });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([out], { type: 'application/octet-stream' }));
        a.download = file.name;
        this.shadowRoot.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        say(`${mb(file.size)} → ${mb(out.byteLength)}. Zapisano ${file.name} w pobranych plikach: wrzuć go do homeassistant/www/.`);
      } catch (err) {
        say(`Nie udało się: ${err.message}`);
      }
    }

    _renderAdd() {
      const host = this.shadowRoot.querySelector('.add-ent');
      if (!host) return;
      const add = (entityId) => {
        const id = (entityId || '').trim();
        if (!id) return;
        if (this._hass && !this._hass.states[id]) {
          this._error = `Nie znaleziono encji ${id}`;
          this._render();
          return;
        }
        this._error = '';
        // The new icon pulses in the middle of the plan until it is moved.
        this._justAdded = id;
        this._fire(addEntity(this._config, id, this._plan && this._plan.bounds));
      };
      if (customElements.get('ha-form')) {
        const form = document.createElement('ha-form');
        form.hass = this._hass;
        form.schema = [{ name: 'entity', selector: { entity: {} } }];
        form.data = {};
        form.computeLabel = () => 'Dodaj encję';
        form.addEventListener('value-changed', (e) => add(e.detail.value && e.detail.value.entity));
        this._form = form;
        host.appendChild(form);
        return;
      }
      this._form = null;
      const ids = this._hass ? Object.keys(this._hass.states).sort() : [];
      host.innerHTML = `<input type="text" class="add-entity" list="fp-entities" placeholder="Dodaj encję, np. light.salon">
        <datalist id="fp-entities">${ids.map((id) => `<option value="${escapeHtml(id)}">`).join('')}</datalist>
        <button class="add-btn">Dodaj</button>`;
      const input = host.querySelector('.add-entity');
      host.querySelector('.add-btn').addEventListener('click', () => add(input.value));
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') add(input.value);
      });
    }

  }
  customElements.define('floorplan-card-editor', FloorplanCardEditor);
}
