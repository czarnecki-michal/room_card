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

export function plural(n, [one, few, many]) {
  if (n === 1) return `${n} ${one}`;
  const d = n % 10;
  const dd = n % 100;
  return `${n} ${d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many}`;
}

// ---- element ----

const STYLE = `
  :host { display:block; color: var(--primary-text-color, #e6e9ee); }
  .bar { display:flex; align-items:center; gap:12px; flex-wrap:wrap; margin-bottom:12px; }
  .model { display:flex; flex-direction:column; gap:4px; flex:1; min-width:240px; font-size:.85rem; }
  .model b { font-weight:500; }
  .modes { display:flex; gap:6px; flex-wrap:wrap; margin:4px 0 10px; }
  .modes button { flex:1; min-width:120px; padding:10px 12px; border-radius:12px; cursor:pointer; font:inherit; text-align:left;
                  border:1px solid rgba(255,255,255,.15); background: rgba(255,255,255,.04); color:inherit; }
  .modes button b { display:block; font-weight:600; }
  .modes button span { font-size:.78rem; opacity:.65; }
  .modes button.on { border-color: var(--primary-color, #4fa3ff); background: rgba(79,163,255,.14); }
  .shrink { display:inline-flex; align-items:center; gap:6px; padding:5px 12px; border-radius:16px; cursor:pointer;
            background: rgba(255,255,255,.1); font-size:.85rem; }
  .shrink input { display:none; }
  .status { opacity:.7; font-size:.9rem; }
  .ver { margin-left:auto; opacity:.45; font-size:.75rem; }
  .opt { display:flex; align-items:center; gap:8px; font-size:.9rem; cursor:pointer; }
  .error { color: var(--error-color, #ff6b6b); font-size:.9rem; }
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
                border:2px solid rgba(255,255,255,.85); touch-action:none; }
  .drag-badge.dragging { cursor:grabbing; transform:translate(-50%,-50%) scale(1.15); z-index:2; }
  .drag-badge.hl { outline:3px solid #ffd166; }
  .hint { font-size:.8rem; opacity:.6; margin:6px 2px 0; }
  h4 { margin:18px 0 8px; font-size:.8rem; text-transform:uppercase; letter-spacing:.08em; opacity:.65; font-weight:500; }
  .rooms { display:grid; grid-template-columns: repeat(auto-fill, minmax(380px, 1fr)); gap:8px; }
  .rooms .room-temp, .rooms .room-hum { flex:.7; }
  .rooms label { display:flex; align-items:center; gap:6px; font-size:.85rem; }
  .rooms label span { opacity:.6; width:1.5em; text-align:right; }
  input[type=text] { flex:1; min-width:0; box-sizing:border-box; padding:7px 9px; border-radius:8px; font:inherit;
                     border:1px solid rgba(255,255,255,.15); background: rgba(255,255,255,.04); color:inherit; }
  input[type=text]:focus { outline:none; border-color: var(--primary-color, #4fa3ff); }
  .ent { display:grid; grid-template-columns: 28px 1fr 1fr 1fr 32px; gap:6px; align-items:center; margin-bottom:6px; }
  .ent .id { font-size:.8rem; opacity:.75; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
  .ent button.remove { background:none; border:0; color:inherit; cursor:pointer; opacity:.6; border-radius:50%; height:32px; }
  .ent button.remove:hover { opacity:1; background:rgba(255,255,255,.08); }
  .add { display:flex; gap:8px; margin-top:8px; align-items:center; }
  .add button { padding:7px 14px; border-radius:8px; border:0; cursor:pointer; font:inherit;
                background: rgba(255,255,255,.1); color:inherit; }
  .add ha-form { flex:1; }
  .ent .ent-power, .ent .vac-rooms { grid-column: 2 / -1; }
  .vac-rooms summary { cursor:pointer; font-size:.85rem; opacity:.8; }
  .vac-rooms label { display:grid; grid-template-columns: 1fr 1fr; gap:6px; align-items:center; font-size:.85rem; margin:4px 0; }
  .vac-rooms select, .vac-rooms input { font:inherit; padding:5px 6px; border-radius:8px; color:inherit;
    background: var(--card-background-color, #1f2630); border:1px solid var(--divider-color, rgba(255,255,255,.15)); }
  @media (max-width: 500px) { .ent { grid-template-columns: 28px minmax(0,1fr) minmax(0,1fr) 32px; } .ent .ent-icon { display:none; } }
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
      this.shadowRoot.innerHTML = `
        <style>${STYLE}</style>
        <div class="bar">
          <label class="model"><b>Plik Sweet Home 3D (.sh3d)</b>
            <input type="text" class="opt-model" value="${escapeHtml(model || '')}" placeholder="homeassistant/www/mieszkanie.sh3d"></label>
          <span class="ver">v${CARD_VERSION}</span>
        </div>
        <div class="modes">${[
          ['2d', 'Plan 2D', 'Widok z góry, ikony urządzeń'],
          ['3d', 'Model 3D', 'Mieszkanie w 3D, pokoje i światło dnia'],
          ['both', '2D + 3D', 'Plan z przełącznikiem na 3D'],
        ].map(([m, t, d]) => `<button class="mode${(cfg.mode || 'both') === m ? ' on' : ''}" data-mode="${m}"><b>${t}</b><span>${d}</span></button>`).join('')}</div>
        <p class="hint">W dodatku File editor wrzuć plik do folderu <b>homeassistant/www/</b> (ikona folderu → www → Upload)
          i wpisz tu jego ścieżkę albo samą nazwę. Z tego pliku karta rysuje plan 2D i bliźniaka 3D; po zmianie modelu
          w Sweet Home wystarczy podmienić plik.</p>
        <p class="hint">Plik nie chce się wrzucić? Home Assistant przyjmuje pliki do ok. 16 MB, a Sweet Home zapisuje
          modele bez kompresji. <label class="shrink"><input type="file" class="shrink-file" accept=".sh3d,application/zip">🗜 Zmniejsz plik .sh3d</label>
          <span class="shrink-status">${escapeHtml(this._shrinkStatus || '')}</span></p>
        <p><span class="status">${escapeHtml(this._status || summary)}</span>
          ${this._error ? `<span class="error">${escapeHtml(this._error)}</span>` : ''}</p>
        ${plan ? `<div class="preview">${renderPlanSvg(plan)}</div>
          <p class="hint">Przeciągnij ikony w miejsca, gdzie stoją urządzenia. Kliknij pokój, aby zmienić jego nazwę.</p>` : ''}
        ${plan ? `<h4>Pokoje</h4><div class="rooms">${rooms
          .map((r) => `<label><span>${r.index}</span><input type="text" class="room-name" data-room-id="${escapeHtml(r.id)}"
              value="${escapeHtml(r.name || '')}" placeholder="Pokój ${r.index}"><input type="text" class="room-temp"
              data-room-id="${escapeHtml(r.id)}" list="fp-temp-entities" title="Temperatura w pokoju"
              value="${escapeHtml((cfg.room_temperatures || {})[r.id] || '')}" placeholder="🌡 temperatura"><input type="text"
              class="room-hum" data-room-id="${escapeHtml(r.id)}" list="fp-hum-entities" title="Wilgotność w pokoju"
              value="${escapeHtml((cfg.room_humidities || {})[r.id] || '')}" placeholder="💧 wilgotność"></label>`)
          .join('')}</div>
          <datalist id="fp-hum-entities">${humidityEntities(this._hass && this._hass.states)
            .map((id) => `<option value="${escapeHtml(id)}"></option>`).join('')}</datalist>
          <datalist id="fp-temp-entities">${temperatureEntities(this._hass && this._hass.states)
            .map((id) => `<option value="${escapeHtml(id)}"></option>`).join('')}</datalist>
          <p class="hint">🌡 temperatura i 💧 wilgotność pokoju (czujnik, termostat albo nawilżacz) pokazują się pod nazwą pokoju.</p>` : ''}
        <h4>Opcje</h4>
        <label class="opt"><input type="checkbox" class="opt-group" ${cfg.group ? 'checked' : ''}>
          Grupuj ikony leżące blisko siebie (kliknięcie rozwija grupę)</label>
        <h4>Encje</h4>
        <div class="ents">${cfg.entities
          .map((e, i) => `<div class="ent" data-i="${i}">
              <ha-icon icon="${escapeHtml(this._iconFor(e))}"></ha-icon>
              <span class="id" title="${escapeHtml(e.entity)}">${escapeHtml(e.entity)}</span>
              <input type="text" class="ent-name" placeholder="Nazwa" value="${escapeHtml(e.name || '')}">
              <input type="text" class="ent-icon" placeholder="Ikona (mdi:…)" value="${escapeHtml(e.icon || '')}">
              <button class="remove" title="Usuń">✕</button>
              ${e.entity.startsWith('vacuum.') && plan ? this._vacRoomsHtml(e, plan) : ''}
              ${e.entity.startsWith('media_player.') ? `<input type="text" class="ent-power" value="${escapeHtml(e.power_entity || '')}"
                placeholder="Blokada / zasilanie: input_boolean.… albo switch.… (opcjonalnie)">` : ''}
            </div>`)
          .join('')}</div>
        <div class="add"></div>`;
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
          : 'Nie udało się pobrać pokoi (roborock.get_maps). Wpisz id segmentów ręcznie.';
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

      this._config.entities.forEach((conf, i) => {
        const badge = document.createElement('div');
        badge.className = 'drag-badge';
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
        badge.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          badge.setPointerCapture(e.pointerId);
          badge.classList.add('dragging');
          pos = { x: conf.x, y: conf.y };
        });
        badge.addEventListener('pointermove', (e) => {
          if (!pos) return;
          pos = toModel(e);
          place(pos.x, pos.y);
        });
        const end = () => {
          if (!pos) return;
          badge.classList.remove('dragging');
          const { x, y } = pos;
          pos = null;
          if (Math.round(x) !== conf.x || Math.round(y) !== conf.y) {
            this._fire(moveEntity(this._config, i, x, y, plan.bounds), false);
            conf = this._config.entities[i];
          }
        };
        badge.addEventListener('pointerup', end);
        badge.addEventListener('pointercancel', end);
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
      const host = this.shadowRoot.querySelector('.add');
      const add = (entityId) => {
        const id = (entityId || '').trim();
        if (!id) return;
        if (this._hass && !this._hass.states[id]) {
          this._error = `Nie znaleziono encji ${id}`;
          this._render();
          return;
        }
        this._error = '';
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
