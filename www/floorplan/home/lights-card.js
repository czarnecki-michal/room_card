// Lights as tiles: tap toggles, drag the bar to dim, hold for more options.
import {
  BASE, TILE, HomeCard, escapeHtml, brightnessPct, dimmable, lightColor, nameOf, plural, moreInfo, bindPress, domainOf,
} from './common.js';

const ICONS = { light: 'mdi:lightbulb', switch: 'mdi:power-socket-eu', fan: 'mdi:fan', input_boolean: 'mdi:toggle-switch' };

export function lightTile(hass, conf) {
  const id = typeof conf === 'string' ? conf : conf.entity;
  const st = hass.states[id];
  const on = !!st && st.state === 'on';
  const dim = domainOf(id) === 'light' && dimmable(st);
  return {
    entity: id,
    name: nameOf(hass, conf),
    icon: (typeof conf === 'object' && conf.icon) || (st && st.attributes.icon) || ICONS[domainOf(id)] || 'mdi:lightbulb',
    on,
    unavailable: !st || st.state === 'unavailable',
    dim,
    pct: domainOf(id) === 'light' ? brightnessPct(st) : on ? 100 : 0,
    color: lightColor(st),
    sub: (typeof conf === 'object' && conf.subtitle) || '',
  };
}

const STYLE = BASE + `
  .head { display:flex; align-items:baseline; justify-content:space-between; margin: 0 4px 10px; }
  .head h2 { margin:0; font-size:1.15em; font-weight:600; letter-spacing:-.01em; }
  .head span { font-size:.78em; color: var(--h-muted); }
  .grid { display:grid; grid-template-columns: repeat(auto-fill, minmax(var(--tile-min, 150px), 1fr)); gap: 12px; }
  .tile { ${TILE} position:relative; overflow:hidden; padding:14px; min-height:112px; display:flex; flex-direction:column; cursor:pointer;
          user-select:none; -webkit-user-select:none; transition: transform .12s, box-shadow .2s; touch-action: manipulation; }
  .tile:active { transform: scale(.98); }
  .tile::before { content:''; position:absolute; inset:0; opacity:0; transition: opacity .25s; pointer-events:none;
          background: linear-gradient(150deg, color-mix(in srgb, var(--lc) 9%, transparent), transparent 65%); }
  .tile.on::before { opacity:1; }
  .tile > * { position:relative; }
  .top { display:flex; align-items:flex-start; justify-content:space-between; }
  .ic { width:36px; height:36px; border-radius:50%; display:flex; align-items:center; justify-content:center;
        background: rgba(127,127,127,.12); color: var(--h-muted); transition: all .2s; }
  .ic ha-icon { --mdc-icon-size:19px; }
  /* on: a soft tint, no glow */
  .tile.on .ic { background: color-mix(in srgb, var(--lc) 22%, transparent); color: var(--lc); }
  .pct { font-size:.74em; font-weight:600; color: var(--h-muted); font-variant-numeric: tabular-nums; }
  .tile.on .pct { color: var(--h-text); }
  .name { margin-top:10px; font-size:.88em; font-weight:600; line-height:1.2; }
  .sub { font-size:.7em; color: var(--h-muted); margin-top:auto; padding-top:6px; }
  .bar { margin-top:auto; position:relative; height:22px; border-radius:11px; background: rgba(127,127,127,.12); touch-action:pan-y; cursor: ew-resize; }
  .bar::after { content:''; position:absolute; inset:-4px 0 -10px; } /* easier to hit */
  .bar .fill { position:absolute; left:0; top:0; bottom:0; width:0; border-radius:11px; background: color-mix(in srgb, var(--lc) 70%, transparent); transition: width .2s; }
  .bar.drag .fill { transition:none; }
  .tile:not(.on) .bar .fill { width:0 !important; }
  .tile.unavailable { opacity:.45; }
  /* compact: small tiles inside another card (home-room-card) */
  :host([compact]) .grid { grid-template-columns: repeat(auto-fill, minmax(var(--tile-min, 112px), 1fr)); gap: 8px; }
  :host([compact]) .tile { background: var(--home-tile, rgba(127,127,127,.07)); border: 0; box-shadow: none; -webkit-backdrop-filter:none; backdrop-filter:none;
                           border-radius: 16px; padding: 10px; min-height: 0; gap: 0; }
  :host([compact]) .ic { width:30px; height:30px; }
  :host([compact]) .ic ha-icon { --mdc-icon-size:17px; }
  :host([compact]) .name { margin-top:6px; font-size:.8em; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  :host([compact]) .bar { height:12px; border-radius:6px; margin-top:8px; }
  :host([compact]) .bar .fill { border-radius:6px; }
  :host([compact]) .sub { padding-top:2px; margin-top:8px; min-height:12px; font-size:.66em; }
`;

if (typeof HTMLElement !== 'undefined' && !customElements.get('home-lights-card')) {
  class HomeLightsCard extends HomeCard {
    static getStubConfig(hass) {
      return { title: 'Światła', entities: Object.keys((hass && hass.states) || {}).filter((id) => id.startsWith('light.')).slice(0, 4) };
    }

    validate(config) {
      if (!Array.isArray(config.entities) || !config.entities.length) throw new Error('Podaj światła w `entities`');
    }

    getCardSize() {
      return 1 + Math.ceil(this._config.entities.length / 2) * 2;
    }

    getGridOptions() {
      return { columns: 'full', rows: 'auto' };
    }

    watched() {
      return this._config.entities.map((e) => (typeof e === 'string' ? e : e.entity));
    }

    render() {
      const c = this._config;
      this.toggleAttribute('compact', !!c.compact);
      this.shadowRoot.innerHTML = `<style>${STYLE}</style>
        ${c.title === false ? '' : `<div class="head"><h2>${escapeHtml(c.title || 'Światła')}</h2><span class="n"></span></div>`}
        <div class="grid" style="${c.tile_width ? `--tile-min:${Number(c.tile_width)}px` : ''}"></div>`;
      this._optimistic = new Map();
      this.update();
    }

    update() {
      const hass = this._hass;
      const tiles = this._config.entities.map((conf) => {
        const t = lightTile(hass, conf);
        const o = this._optimistic.get(t.entity);
        if (o && o.state === hass.states[t.entity]) return { ...t, ...o.patch };
        this._optimistic.delete(t.entity);
        return t;
      });
      const head = this.shadowRoot.querySelector('.n');
      const on = tiles.filter((t) => t.on).length;
      if (head) head.textContent = on ? `${on} ${plural(on, 'włączone', 'włączone', 'włączonych')}` : 'wszystkie zgaszone';
      const grid = this.shadowRoot.querySelector('.grid');
      const key = tiles.map((t) => t.entity).join();
      if (key !== this._key) {
        this._key = key;
        grid.innerHTML = tiles.map((t, i) => `
          <div class="tile" data-i="${i}" role="button" tabindex="0">
            <div class="top"><span class="ic"><ha-icon></ha-icon></span><span class="pct"></span></div>
            <div class="name">${escapeHtml(t.name)}</div>
            ${t.dim ? '<div class="bar"><div class="fill"></div></div>' : `<div class="sub">${escapeHtml(t.sub)}</div>`}
          </div>`).join('');
        grid.querySelectorAll('.tile').forEach((el) => this._bind(el, Number(el.dataset.i)));
      }
      tiles.forEach((t, i) => {
        const el = grid.children[i];
        el.classList.toggle('on', t.on);
        el.classList.toggle('unavailable', t.unavailable);
        // One warm accent; a colour light shows its own colour only with `light_colors: true`.
        el.style.setProperty('--lc', (this._config.light_colors && t.color) || 'var(--h-accent)');
        el.querySelector('ha-icon').setAttribute('icon', t.icon);
        el.querySelector('.pct').textContent = t.unavailable ? 'Niedostępne' : t.on ? (t.dim ? `${t.pct}%` : 'Wł.') : 'Wył.';
        const fill = el.querySelector('.fill');
        if (fill && !el.querySelector('.bar.drag')) fill.style.width = `${t.pct}%`;
      });
    }

    _setOptimistic(entity, patch) {
      this._optimistic.set(entity, { state: this._hass.states[entity], patch });
      this.update();
    }

    _bind(el, i) {
      const conf = this._config.entities[i];
      const entity = typeof conf === 'string' ? conf : conf.entity;
      bindPress(el, (e) => {
        if (e.target.closest('.bar')) return;
        const st = this._hass.states[entity];
        const on = !!st && st.state === 'on';
        this._setOptimistic(entity, { on: !on, pct: on ? 0 : brightnessPct(st) || 100 });
        this.call('homeassistant', on ? 'turn_off' : 'turn_on', {}, { entity_id: entity });
      }, () => moreInfo(this, entity));
      const bar = el.querySelector('.bar');
      if (!bar) return;
      const fill = bar.querySelector('.fill');
      const at = (e) => {
        const r = bar.getBoundingClientRect();
        return Math.max(1, Math.min(100, Math.round(((e.clientX - r.left) / r.width) * 100)));
      };
      let value = null;
      let start = null;
      const paint = (e) => {
        value = at(e);
        bar.classList.add('drag');
        el.classList.add('on');
        fill.style.width = `${value}%`;
        el.querySelector('.pct').textContent = `${value}%`;
      };
      bar.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        bar.setPointerCapture(e.pointerId);
        start = e.clientX; // nothing changes yet: this may be the start of a scroll
      });
      bar.addEventListener('pointermove', (e) => {
        if (start == null || (value == null && Math.abs(e.clientX - start) < 6)) return;
        paint(e);
      });
      const end = (e) => {
        if (start == null) return;
        if (value == null) paint(e); // a tap: the brightness of that place
        const v = value;
        value = null;
        start = null;
        bar.classList.remove('drag');
        this._setOptimistic(entity, { on: true, pct: v });
        this.call('light', 'turn_on', { brightness_pct: v }, { entity_id: entity });
      };
      bar.addEventListener('pointerup', end);
      // The page scrolls: the lamp stays as it was.
      bar.addEventListener('pointercancel', () => {
        value = null;
        start = null;
        bar.classList.remove('drag');
        this.update();
      });
      bar.addEventListener('click', (e) => e.stopPropagation());
    }
  }
  customElements.define('home-lights-card', HomeLightsCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'home-lights-card', name: 'Home – światła', description: 'Kafelki świateł: klik włącza, przeciągnięcie paska ściemnia' });
}
