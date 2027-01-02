// Small thermostat tiles: the set temperature with plus and minus, a bar to drag (with a mark where
// the room is now) and a switch under the icon. In a room card, or alone for a few rooms.
import { BASE, TILE, HomeCard, escapeHtml, nameOf, stateText, moreInfo, waiting, setSoon } from './common.js';
import { paint } from '../paint.js';
import { FIT_CLIMATE } from './pages.js';
import { CLIMATE_PIGMENT } from '../pigment.js';

export function climateRow(hass, conf) {
  const id = typeof conf === 'string' ? conf : conf.entity;
  const st = hass.states[id];
  if (!st) return null;
  const a = st.attributes;
  const action = { heating: 'grzeje', cooling: 'chłodzi', idle: 'czeka', off: 'wyłączony', drying: 'osusza', fan: 'nawiew' }[a.hvac_action]
    || { cool: 'chłodzi', heat: 'grzanie', dry: 'osusza', fan_only: 'nawiew', auto: 'auto', heat_cool: 'auto' }[st.state]
    || (st.state === 'off' ? 'wyłączony' : stateText(hass, st));
  const wait = waiting(id, 'state') ? (st.state === 'off' ? 'wyłączam…' : 'włączam…') : waiting(id) ? 'ustawiam…' : '';
  const off = st.state === 'off';
  const gone = ['unavailable', 'unknown'].includes(st.state);
  return {
    entity: id,
    name: nameOf(hass, conf),
    icon: (typeof conf === 'object' && conf.icon) || (st.state === 'cool' ? 'mdi:snowflake' : 'mdi:radiator'),
    current: a.current_temperature,
    target: a.temperature,
    step: a.target_temp_step || (a.temperature % 1 ? 0.5 : 0.5),
    min: a.min_temp ?? 5,
    max: a.max_temp ?? 35,
    off,
    active: ['heating', 'cooling', 'drying'].includes(a.hvac_action) || (!a.hvac_action && st.state !== 'off'),
    action: gone ? 'nie odpowiada' : wait || action,
    gone,
    // Colour: warm while it heats, blue while it cools; paler when it only keeps the temperature.
    tone: off || gone ? 'off' : ['cooling', 'drying'].includes(a.hvac_action) || (!a.hvac_action && ['cool', 'dry'].includes(st.state)) ? 'cool'
      : a.hvac_action === 'heating' || st.state === 'heat' ? 'heat' : 'calm',
    wait: waiting(id, 'state'),
  };
}

const fmt = (v) => (v == null ? '–' : String(Math.round(v * 10) / 10).replace('.', ','));

// Range of the bar. Radiator valves go from 4 to 35°; the ends nobody uses would only squeeze the
// useful part. Plus and minus still reach them.
export function barRange(r) {
  const min = Math.max(r.min, 10);
  const max = Math.min(r.max, 30);
  return max > min ? { min, max } : { min: r.min, max: r.max };
}

export const barPct = (v, { min, max }) => (v == null ? 0 : Math.round(Math.min(1, Math.max(0, (v - min) / (max - min))) * 1000) / 10);

// Temperature rounded to the thermostat's step and kept in its range.
export const snap = (r, v) => Math.round(Math.min(r.max, Math.max(r.min, Math.round(v / r.step) * r.step)) * 100) / 100;

const STYLE = BASE + `
  .grid { display:grid; grid-template-columns: repeat(auto-fit, minmax(148px, 1fr)); gap:10px; }
  .row { ${TILE} container-type:inline-size; position:relative; overflow:hidden; --tone: var(--h-muted); --tone-text: var(--h-muted); }
  :host([compact]) .grid { gap:8px; }
  :host([compact]) .row { background: var(--home-tile, rgba(127,127,127,.07)); border:0; box-shadow:none; border-radius:16px; -webkit-backdrop-filter:none; backdrop-filter:none; }
  .row[data-tone="heat"] { --tone:#e2733d; --tone-text: color-mix(in srgb, #e2733d 60%, var(--h-text)); }
  .row[data-tone="cool"] { --tone:#3d8fe0; --tone-text: color-mix(in srgb, #3d8fe0 60%, var(--h-text)); }
  .row[data-tone="calm"] { --tone: var(--h-accent); --tone-text: var(--h-accent-text); }
  .row::before { content:''; position:absolute; inset:0; opacity:0; transition: opacity .3s; pointer-events:none; background: color-mix(in srgb, var(--tone) 13%, transparent); }
  .row.active::before { opacity:1; }
  .in { position:relative; padding:10px; display:grid; gap:8px 10px; align-items:center; grid-template-columns: auto minmax(0, 1fr); }
  .dot { width:34px; height:34px; position:relative; }
  .dot::after { content:''; position:absolute; inset:-5px; } /* 44 px to touch */
  .row:not(.off) .dot { background: color-mix(in srgb, var(--tone) 22%, transparent); color: var(--tone-text); }
  .row.active .dot { background: var(--tone); color:#fff; }
  .nm { min-width:0; text-align:left; }
  .nm b, .nm small { display:block; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .nm b { font-size:.82em; font-weight:600; }
  .nm small { font-size:.7em; color: var(--h-muted); }
  .row.active .nm small { color: var(--tone-text); }
  .step { grid-column: 1 / -1; display:flex; align-items:center; justify-content:space-between; }
  .step button { width:38px; height:38px; border-radius:50%; flex:none; position:relative; display:flex; align-items:center; justify-content:center; background: color-mix(in srgb, var(--h-text) 8%, transparent); }
  .step button::after { content:''; position:absolute; inset:-4px; }
  .step ha-icon { --mdc-icon-size:18px; }
  .step span { min-width:62px; text-align:center; font-size:1.4em; line-height:1; font-weight:500; letter-spacing:-.03em; font-variant-numeric: tabular-nums; }
  .row.off .step span { font-size:.95em; letter-spacing:0; color: var(--h-muted); }
  .bar { grid-column: 1 / -1; position:relative; height:8px; border-radius:4px; background: color-mix(in srgb, var(--h-text) 9%, transparent); cursor:ew-resize; touch-action:pan-y; }
  .bar::after { content:''; position:absolute; inset:-5px -4px -10px; }
  .bar .fill { position:absolute; inset:0 auto 0 0; border-radius:4px; background: color-mix(in srgb, var(--tone) 50%, transparent); transition: width .2s, background-color .3s; }
  .row.active .bar .fill { background: var(--tone); }
  .row.drag .bar .fill { transition:none; }
  .bar .now { position:absolute; top:-2px; bottom:-2px; width:3px; margin-left:-1.5px; border-radius:2px; background: var(--h-text); box-shadow:0 0 0 1.5px var(--card-background-color, #fff); }
  .row.off .bar { opacity:.6; }
  .row.gone { opacity:.5; }
  @container (min-width: 250px) {
    .in { grid-template-columns: auto minmax(0, 1fr) auto; padding:12px; }
    .step { grid-column:auto; gap:4px; }
  }
` + CLIMATE_PIGMENT + FIT_CLIMATE;

if (typeof HTMLElement !== 'undefined' && !customElements.get('home-climate-card')) {
  class HomeClimateCard extends HomeCard {
    static getStubConfig(hass) {
      return { entity: Object.keys((hass && hass.states) || {}).find((e) => e.startsWith('climate.')) || 'climate.salon' };
    }

    validate(config) {
      const list = config.entities || (config.entity ? [config.entity] : []);
      if (!Array.isArray(list) || !list.length) throw new Error('Podaj `entity` albo listę `entities`');
    }

    getCardSize() {
      return 1 + Math.ceil(this._list.length / 2) * 2;
    }

    getGridOptions() {
      return { columns: this._list.length > 1 ? 'full' : 6, rows: 'auto', min_columns: 4 };
    }

    get _list() {
      const { type, compact, entities, entity, ...rest } = this._config;
      return entities || [{ ...rest, entity }];
    }

    watched() {
      return this._list.map((e) => (typeof e === 'string' ? e : e.entity));
    }

    render() {
      this.toggleAttribute('compact', !!this._config.compact);
      if (!this._bound) this._bind();
      this.update();
    }

    // Redrawn in place, bound once to the root: a tap is never lost to a state coming in meanwhile.
    update() {
      this._rows = this._list.map((e) => climateRow(this._hass, e)).filter(Boolean);
      paint(this.shadowRoot, `<style>${STYLE}</style><div class="grid">${this._rows.map((r, i) => {
        const range = barRange(r);
        return `<div class="row ${r.off ? 'off' : ''} ${r.gone ? 'gone' : ''} ${r.active && !r.gone ? 'active' : ''} ${this._drag === r.entity ? 'drag' : ''} ${this._open === r.entity ? 'open' : ''}" data-tone="${r.tone}" data-c="${i}"><div class="in">
          <button class="dot ${r.wait ? 'wait' : ''}" aria-pressed="${!r.off}" aria-label="${escapeHtml(r.name)}: ${r.off ? 'włącz' : 'wyłącz'}"><ha-icon icon="${escapeHtml(r.icon)}"></ha-icon></button>
          <button class="nm"><b>${escapeHtml(r.name)}</b><small><span class="full">${r.off && !r.wait ? `teraz ${fmt(r.current)}°` : `${fmt(r.current)}° · ${escapeHtml(r.action)}`}</span><span class="short">${r.off || r.gone || r.wait ? escapeHtml(r.action) : `${fmt(r.current)}° → ${fmt(r.target)}°`}</span></small></button>
          <div class="step"><button class="minus" aria-label="Chłodniej"><ha-icon icon="mdi:minus"></ha-icon></button>
            <span>${r.off ? 'wył.' : `${fmt(r.target)}°`}</span>
            <button class="plus" aria-label="Cieplej"><ha-icon icon="mdi:plus"></ha-icon></button></div>
          <div class="bar"><div class="fill" style="width:${r.off ? 0 : barPct(r.target, range)}%"></div>${r.current == null ? '' : `<div class="now" title="Teraz ${fmt(r.current)}°" style="left:${barPct(r.current, range)}%"></div>`}</div>
        </div></div>`;
      }).join('')}</div>`);
    }

    // A tile shrunk to fit (see pages.js) opens for a few seconds after the last touch.
    _peek(id) {
      clearTimeout(this._peekTimer);
      this._open = id;
      this._peekTimer = setTimeout(() => { this._open = null; this.update(); }, 5000);
      this.update();
    }

    _set(r, value) {
      setSoon(this._hass, this, r.entity, 'temperature', snap(r, value),
        (temperature) => this.call('climate', 'set_temperature', { temperature }, { entity_id: r.entity }));
    }

    _bind() {
      this._bound = true;
      const root = this.shadowRoot;
      const rowOf = (e) => {
        const el = e.target.closest('.row');
        return el && climateRow(this._hass, this._rows[Number(el.dataset.c)]);
      };
      root.addEventListener('click', (e) => {
        const r = rowOf(e);
        if (!r) return;
        const el = e.target.closest('.row');
        if (!r.gone && this.hasAttribute('fit') && el.offsetWidth < 250) {
          const was = this._open === r.entity;
          if (was || !e.target.closest('.dot')) this._peek(r.entity);
          if (!was && !e.target.closest('.dot')) return undefined;
          if (e.target.closest('.step span')) return moreInfo(this, r.entity);
        }
        if (r.gone || e.target.closest('.nm')) return moreInfo(this, r.entity);
        const b = e.target.closest('.dot, .step button');
        if (!b) return;
        // One that is off is switched on first, also by plus and minus.
        if (r.off || b.classList.contains('dot')) this.call('climate', r.off ? 'turn_on' : 'turn_off', {}, { entity_id: r.entity });
        else this._set(r, (r.target ?? 20) + (b.classList.contains('plus') ? r.step : -r.step));
      });
      // The bar: dragged sideways it sets the temperature; a tap or a scroll changes nothing.
      let bar = null;
      let start = 0;
      root.addEventListener('pointerdown', (e) => {
        const el = e.target.closest('.bar');
        const r = el && rowOf(e);
        if (!r || r.off || r.gone || r.target == null || e.button) return;
        bar = el;
        start = e.clientX;
        el.setPointerCapture(e.pointerId);
      });
      root.addEventListener('pointermove', (e) => {
        if (!bar || (!this._drag && Math.abs(e.clientX - start) < 6)) return;
        const r = rowOf({ target: bar });
        this._drag = r.entity;
        const range = barRange(r);
        const box = bar.getBoundingClientRect();
        const t = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
        const value = snap(r, range.min + t * (range.max - range.min));
        if (value !== r.target) this._set(r, value);
      });
      const end = () => {
        if (!bar) return;
        bar = null;
        this._drag = null;
        this.update();
      };
      root.addEventListener('pointerup', end);
      root.addEventListener('pointercancel', end);
    }
  }
  customElements.define('home-climate-card', HomeClimateCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'home-climate-card', name: 'Home – termostat', description: 'Mały kafelek grzejnika lub klimatyzacji: plus i minus, pasek do przeciągania, włącznik', preview: true });
}
