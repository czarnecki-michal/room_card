// floorplan-card: interactive apartment plan for Home Assistant.
// Install: copy this folder to /config/www/floorplan and add
// /local/floorplan/floorplan-card.js as a "JavaScript module" dashboard resource.
import { renderPlanSvg, viewBox, toPercent, escapeHtml } from './plan-render.js';
import { moduleFor } from './modules/registry.js';
import { wallPieces, faceShade, orbitFit, fitView, WALL_LEVELS, LEVEL_NAMES } from './plan3d.js';
import { CARD_VERSION } from './version.js';
import { badgeLabelSide } from './labels.js';
import { furnitureBoxes } from './furniture.js';
import { clusterPoints, ringPositions, ringRadius, springStep } from './cluster.js';
import { placePopover } from './popover.js';
import { roomAt, temperatureText } from './rooms.js';
import { miniPlayerRows } from './mini-player.js';
import './modules/speaker.js';
import { lightModule } from './modules/light.js';
import './modules/vacuum.js';
import './modules/climate.js';
import './modules/air.js';

const HOLD_MS = 500;

// Muted colours for furniture boxes in 3D (a piece's own Sweet Home colour wins).
const FURNITURE_COLORS = {
  bed: '#c9b9a6', sofa: '#7f91a8', armchair: '#7f91a8', chair: '#7d7368', desk: '#b59a7a', table: '#b59a7a',
  storage: '#d6d0c6', bath: '#e8eef2', shower: '#dfe8ee', toilet: '#eef2f5', sink: '#e8eef2', appliance: '#c9cfd4',
  hob: '#2b2f33', tv: '#23272c', plant: '#6f9a63', radiator: '#e3e6e8', rug: '#7d6a5a', lamp: '#f2d48a', other: '#a9a39a',
};

const CARD_STYLE = `
  :host { display:block; }
  ha-card { overflow:hidden; background: var(--ha-card-background, #1b2027); border-radius: var(--ha-card-border-radius, 12px); }
  .stage { position:relative; width:100%; }
  svg.plan { display:block; width:100%; height:auto; background:#1b2027; }
  .room { fill:#232a33; stroke:#2c343f; stroke-width:2; transition: fill .4s ease; }
  .stage.picking-rooms path.room { cursor:pointer; }
  .stage.picking-rooms svg g:not(.rooms) { pointer-events:none; }
  .stage.picking-rooms path.room:hover { fill:#2a3440; }
  path.room.vac-sel, .stage.picking-rooms path.room.vac-sel { fill: rgba(79,163,255,.30); stroke: #4fa3ff; stroke-width:4; }
  .furn .f-base { fill:rgba(255,255,255,.045); stroke:rgba(255,255,255,.2); stroke-width:1.5; }
  .furn .f-line { fill:none; stroke:rgba(255,255,255,.17); stroke-width:1.5; }
  .furn .f-solid { fill:rgba(255,255,255,.28); stroke:none; }
  .furn .f-rug { fill:rgba(255,255,255,.03); stroke:rgba(255,255,255,.1); stroke-width:1.5; stroke-dasharray:4 3; }
  .furn.high .f-base, .furn.high .f-line { fill:none; stroke-dasharray:5 4; opacity:.7; }
  .wall { fill:none; stroke:#c9d1d9; stroke-linecap:square; }
  .window { stroke:#7fb2e5; stroke-width:6; stroke-linecap:butt; }
  .door { stroke:#1b2027; stroke-width:9; }
  .room-label { fill:rgba(255,255,255,.55); font: 500 26px system-ui, sans-serif; text-anchor:middle;
                dominant-baseline:middle; pointer-events:none; letter-spacing:.5px; }
  .badge { position:absolute; transform:translate(-50%,-50%); width:38px; height:38px; border-radius:50%;
           border:1px solid rgba(255,255,255,.14); background:rgba(32,39,48,.88); color:#aab4c0; padding:0;
           display:flex; align-items:center; justify-content:center; cursor:pointer;
           box-shadow:0 2px 8px rgba(0,0,0,.45); backdrop-filter: blur(4px); -webkit-tap-highlight-color: transparent;
           transition: background .2s ease, color .2s ease, transform .15s ease; touch-action: manipulation; }
  .badge:hover { transform:translate(-50%,-50%) scale(1.08); }
  .badge ha-icon { --mdc-icon-size:20px; pointer-events:none; }
  .badge.active { background: var(--primary-color, #4fa3ff); color:#fff; border-color: transparent; }
  .badge.active.colored { background: var(--on-color); color:#1b2027; box-shadow: 0 0 14px var(--on-color), 0 2px 8px rgba(0,0,0,.45); }
  .badge.active.colored.flat { box-shadow: 0 2px 8px rgba(0,0,0,.45); }
  .glow { transition: opacity .6s ease; pointer-events:none; mix-blend-mode: screen; transform-box: fill-box; transform-origin: center; }
  .glow.pulse { animation: fp-breathe 2.6s ease-in-out infinite; }
  @keyframes fp-breathe { 0%,100% { transform: scale(.85); } 50% { transform: scale(1.05); } }
  .badge .lbl { position:absolute; top:100%; left:50%; transform:translateX(-50%); margin-top:3px; padding:1px 6px;
                border-radius:8px; background:rgba(20,24,30,.88); color:#e6e9ee; font:600 11px/1.4 system-ui, sans-serif;
                white-space:nowrap; pointer-events:none; }
  .badge.lbl-above .lbl { top:auto; bottom:100%; margin:0 0 3px; }
  .badge.lbl-right .lbl { top:50%; left:100%; transform:translateY(-50%); margin:0 0 0 4px; }
  .badge.lbl-left .lbl { top:50%; left:auto; right:100%; transform:translateY(-50%); margin:0 4px 0 0; }
  .rlabel { display:none; }
  .stage.is3d svg .labels { display:none; }
  .stage.is3d .rlabel { display:block; position:absolute; transform-origin:0 0; pointer-events:auto; cursor:pointer;
                        transform: translateZ(var(--lab-lift,2px)) rotateZ(calc(-1 * var(--rot,0deg))) rotateX(calc(-1 * var(--tilt,50deg))) scale(var(--bs,1)) translate(-50%,-100%);
                        padding:2px 8px; border-radius:9px; background:rgba(20,24,30,.72); color:rgba(255,255,255,.82);
                        font:600 12px/1.4 system-ui, sans-serif; letter-spacing:.3px; white-space:nowrap; }
  /* In 3D the label sits on top of the icon: below it, it would sink into furniture. */
  .stage.is3d .badge .lbl, .stage.is3d .badge.lbl-above .lbl, .stage.is3d .badge.lbl-right .lbl, .stage.is3d .badge.lbl-left .lbl {
                top:auto; bottom:100%; left:50%; right:auto; transform:translateX(-50%) translateZ(1px); margin:0 0 3px; }
  /* Its own 3D plane: as overflow of the icon, Chromium's depth sort could drop it behind the walls. */
  .stage.is3d .scene > .badge { transform-style:preserve-3d; }
  .rlabel .t { margin-left:6px; color:#ffcf9a; font-weight:700; }
  .rlabel .t:empty { display:none; }
  .room-temp { fill:#ffcf9a; font-weight:700; text-anchor:middle; dominant-baseline:middle; pointer-events:none; }
  /* 3D: the whole flat shows rooms (name, temperature); a tapped room zooms in and shows its devices. */
  .stage.is3d:not(.focused) .scene > .badge, .stage.istwin:not(.focused) .scene > .badge,
  .stage.focused .scene > .badge.out, .stage.is3d:not(.focused) .gplate, .stage.istwin:not(.focused) .gplate { display:none; }
  .stage.focused .rlabel, .stage.focused.istwin .rlabel { display:none; }
  .stage.is3d .room { cursor:pointer; }
  .view-ctl .v-back { display:none; }
  .stage.focused .view-ctl .v-back { display:inline-block; }
  .stage.istwin .rlabel { display:block; position:absolute; transform:translate(-50%,-100%); pointer-events:auto; cursor:pointer;
                          padding:2px 8px; border-radius:9px; background:rgba(20,24,30,.78); color:rgba(255,255,255,.88);
                          font:600 12px/1.4 system-ui, sans-serif; letter-spacing:.3px; white-space:nowrap; }
  .stage.istwin .rlabel.behind { display:none; }
  .badge.anim-spin ha-icon { animation: fp-spin 1.4s linear infinite; }
  .badge.anim-clean ha-icon { animation: fp-wiggle 1.1s ease-in-out infinite; }
  .badge.anim-clean::before { content:''; position:absolute; inset:-6px; border-radius:50%;
                border:2px dashed var(--primary-color, #4fa3ff); animation: fp-spin 4s linear infinite; }
  @keyframes fp-spin { to { transform: rotate(360deg); } }
  @keyframes fp-wiggle { 0%,100% { transform: rotate(-10deg); } 50% { transform: rotate(10deg); } }
  .badge.selected { outline:3px solid #ffd166; outline-offset:2px; }
  .gplate { position:absolute; transform:translate(-50%,-50%); pointer-events:none; z-index:1; }
  .stage.is3d .gplate { transform-origin:0 0;
        transform: translateZ(var(--lift,30px)) rotateZ(calc(-1 * var(--rot,0deg))) rotateX(calc(-1 * var(--tilt,50deg))) translate(-50%, calc(-50% - 19px)); }
  .gplate svg.goo { position:absolute; left:0; top:0; overflow:visible; }
  svg.goo g { fill: #3a4657; transition: fill .3s ease; }
  svg.goo g.active { fill: var(--primary-color, #4fa3ff); }
  .gplate > .badge, .stage.is3d .gplate > .badge, .gplate > .badge:hover, .stage.is3d .gplate > .badge:hover {
        margin:0; pointer-events:auto; transform-origin:50% 50%; transform: translate(-50%,-50%) scale(var(--gs,1));
        transition: background .2s ease, color .2s ease; }
  .gplate > .badge.in-group.hidden { pointer-events:none; }
  .badge.cluster { width:42px; height:42px; left:50%; top:50%; }
  .badge.cluster ha-icon { transition: transform .3s ease; }
  .badge.cluster .cnt { position:absolute; top:-5px; right:-5px; min-width:18px; height:18px; padding:0 4px; box-sizing:border-box;
                border-radius:9px; background:#e6e9ee; color:#1b2027; font:700 11px/18px system-ui, sans-serif; text-align:center;
                transition: transform .25s ease, opacity .25s ease; }
  .badge.cluster.open { background:rgba(32,39,48,.95); color:#e6e9ee; }
  .badge.cluster.open .cnt { transform:scale(0); opacity:0; }
  .badge.cluster.open ha-icon { transform: rotate(90deg); }
  .sel-toggle { position:absolute; top:8px; right:8px; width:36px; height:36px; border-radius:10px; cursor:pointer;
                border:1px solid rgba(255,255,255,.14); background:rgba(32,39,48,.88); color:#aab4c0;
                display:flex; align-items:center; justify-content:center; --mdc-icon-size:20px; }
  .stage.selecting .sel-toggle { background: #ffd166; color:#1b2027; }
  .selbar { position:absolute; left:8px; right:8px; bottom:8px; display:none; align-items:center; gap:6px; flex-wrap:wrap;
            padding:8px 10px; border-radius:14px; background:rgba(24,29,36,.95); box-shadow:0 6px 20px rgba(0,0,0,.5);
            color:#e6e9ee; font-size:.85rem; }
  .stage.selecting .selbar { display:flex; }
  .selbar .cnt { flex:1; min-width:100px; }
  .selbar button { font:inherit; font-size:.8rem; color:inherit; border:0; border-radius:10px; padding:6px 10px; cursor:pointer;
                   background:rgba(255,255,255,.1); }
  .selbar button.primary { background: var(--primary-color, #4fa3ff); color:#fff; }
  .badge.unavailable { opacity:.45; filter:grayscale(1); }
  .badge.muted { opacity:.6; box-shadow: inset 0 0 0 2px rgba(255,107,107,.7); }
  .badge.pulse::after { content:''; position:absolute; inset:-1px; border-radius:50%;
                        border:2px solid var(--primary-color, #4fa3ff); animation: fp-pulse 1.8s ease-out infinite; }
  @keyframes fp-pulse { from { transform:scale(1); opacity:.9; } to { transform:scale(1.9); opacity:0; } }
  .scene { position:relative; width:100%; }
  .walls3d { display:none; }
  .view-ctl { position:absolute; top:8px; left:8px; display:flex; gap:6px; z-index:2; }
  .view-ctl .v3d { display:none; gap:4px; padding:3px; border-radius:12px; background:rgba(24,29,36,.85); }
  .stage.is3d .view-ctl .v3d, .stage.istwin .view-ctl .v3d { display:flex; }
  .view-ctl .v-twin.on { background: var(--primary-color, #4fa3ff); color:#fff; border-color:transparent; }
  /* Digital twin: the three.js canvas under the badges, which follow the projected points. */
  .twin-host { display:none; }
  .stage.istwin { aspect-ratio: var(--ar); overflow:hidden; touch-action:none;
                  background: radial-gradient(ellipse at 50% 40%, #26303b, #14181d 75%); }
  @media (max-width: 600px) { .stage.istwin { aspect-ratio: 0.95; } }
  .stage.istwin .twin-host { display:block; position:absolute; inset:0; }
  .twin-host canvas { display:block; width:100%; height:100%; cursor:grab; }
  .twin-host canvas:active { cursor:grabbing; }
  .stage.istwin .scene { position:absolute; inset:0; pointer-events:none; }
  .stage.istwin .scene > svg, .stage.istwin .walls3d { display:none; }
  .stage.istwin .scene > .badge { pointer-events:auto; }
  .stage.istwin .badge.behind { display:none; }
  .twin-status { position:absolute; left:50%; bottom:12px; transform:translateX(-50%); padding:5px 12px; border-radius:12px;
                 background:rgba(20,24,30,.88); color:#cfd6de; font:500 12px system-ui, sans-serif; pointer-events:none; }
  .twin-status:empty { display:none; }
  .view-ctl button { font:600 12px system-ui, sans-serif; color:#cfd6de; border:1px solid rgba(255,255,255,.14);
                     background:rgba(32,39,48,.88); border-radius:10px; padding:6px 9px; cursor:pointer; }
  .view-ctl .v3d button { border:0; background:none; padding:5px 8px; border-radius:9px; }
  .view-ctl .v3d button.on { background: var(--primary-color, #4fa3ff); color:#fff; }
  .view-ctl .v-mode { min-width:40px; }
  .stage.is3d { aspect-ratio: var(--ar); overflow:hidden; perspective:1800px; perspective-origin:50% 50%; touch-action:none;
                background: radial-gradient(ellipse at 50% 40%, #232b35, #15191f 75%); cursor:grab; }
  .stage.is3d.dragging { cursor:grabbing; }
  @media (max-width: 600px) { .stage.is3d { aspect-ratio: 0.95; } }
  .stage.is3d .scene { position:absolute; left:0; top:var(--top,0); transform-style:preserve-3d; transform-origin:50% 50%;
                       transform: translate(var(--tx,0), var(--ty,0)) scale(var(--s,1)) rotateX(var(--tilt,50deg)) rotateZ(var(--rot,0deg)); }
  .stage.is3d svg.plan { background:transparent; overflow:visible; }
  .stage.is3d .walls3d { display:block; position:absolute; inset:0; transform-style:preserve-3d; pointer-events:none; }
  .face { position:absolute; transform-origin:0 0; }
  .face.side { --fc:#aeb8c3; background: var(--fc); }
  .face.top { background:#eef2f6; }
  .face.furn { background: var(--fc); }
  .face.furn.top { background: color-mix(in srgb, var(--fc), #fff 12%); }
  /* Side shading from the camera angle, all in CSS (same formula as faceShade in plan3d.js):
     no per-frame JS and no filter layers while orbiting. */
  .css-shade .face.side { background: color-mix(in srgb, var(--fc),
        #000 calc((0.45 - 0.4 * max(0, cos(var(--n, 0rad) + var(--rot, 0deg) + 135deg))) * 100%)); }
  .face.glass { background: rgba(127,178,229,.32); border-top:1px solid rgba(190,220,255,.5); }
  /* backdrop-filter would flatten the whole 3D scene in Chromium */
  .stage.is3d .badge { margin:-38px 0 0 -19px; transform-origin:50% 100%; backdrop-filter:none; -webkit-backdrop-filter:none;
                       transition: background .2s ease, color .2s ease;
                       transform: translateZ(var(--lift,30px)) rotateZ(calc(-1 * var(--rot,0deg))) rotateX(calc(-1 * var(--tilt,50deg))) scale(var(--bs,1)); }
  .stage.is3d .badge:hover { transform: translateZ(var(--lift,30px)) rotateZ(calc(-1 * var(--rot,0deg))) rotateX(calc(-1 * var(--tilt,50deg))) scale(calc(1.08 * var(--bs,1))); }
  .empty { padding:24px 16px; text-align:center; color: var(--secondary-text-color, #9aa4b1); }
  .mini { display:flex; flex-direction:column; gap:6px; padding:8px; }
  .mini:empty { display:none; }
  .mini .row { display:flex; align-items:center; gap:10px; padding:6px 8px 6px 6px; border-radius:14px;
               background: rgba(255,255,255,.05); }
  .mini .info { flex:1; min-width:0; display:flex; align-items:center; gap:10px; background:none; border:0;
                color: var(--primary-text-color, #e6e9ee); font:inherit; text-align:left; cursor:pointer; padding:0; }
  .mini .art { width:40px; height:40px; border-radius:8px; flex:none; background:#2b333e center/cover no-repeat;
               display:flex; align-items:center; justify-content:center; color:#7d8794; --mdc-icon-size:20px; }
  .mini .row.playing .art { box-shadow: 0 0 0 2px var(--primary-color, #4fa3ff); }
  .mini .txt { min-width:0; }
  .mini .t { font-size:.9rem; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .mini .s { font-size:.75rem; opacity:.65; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .mini button.pp, .mini button.nx { width:36px; height:36px; border-radius:50%; border:0; cursor:pointer; flex:none;
               display:flex; align-items:center; justify-content:center; color: var(--primary-text-color, #e6e9ee);
               background: rgba(255,255,255,.08); }
  .mini button.pp { background: var(--primary-color, #4fa3ff); color:#fff; }
  .error { padding:16px; color: var(--error-color, #ff6b6b); }
  .debug { position:absolute; left:8px; bottom:8px; padding:4px 10px; border-radius:8px; font:12px monospace;
           background:rgba(0,0,0,.7); color:#ffd166; pointer-events:none; }
`;

const POPUP_STYLE = `
  .fp-pop { position:fixed; z-index:9999; left:0; top:0; animation: fp-pop .14s ease-out; }
  .fp-dialog { position:relative; box-sizing:border-box; width:min(340px, calc(100vw - 16px));
               max-height:min(70vh, 480px); overflow:auto; padding:14px; border-radius:18px;
               background: var(--card-background-color, #1f252d); border:1px solid rgba(255,255,255,.08);
               box-shadow: 0 12px 40px rgba(0,0,0,.55); overscroll-behavior: contain; }
  .fp-arrow { position:absolute; width:14px; height:14px; background: var(--card-background-color, #1f252d);
              border:1px solid rgba(255,255,255,.08); transform: rotate(45deg); }
  .fp-pop.top .fp-arrow { bottom:-7px; left: calc(var(--arrow) - 7px); border-top:0; border-left:0; }
  .fp-pop.bottom .fp-arrow { top:-7px; left: calc(var(--arrow) - 7px); border-bottom:0; border-right:0; }
  .fp-pop.right .fp-arrow { left:-7px; top: calc(var(--arrow) - 7px); border-top:0; border-right:0; }
  .fp-pop.left .fp-arrow { right:-7px; top: calc(var(--arrow) - 7px); border-bottom:0; border-left:0; }
  .fp-pop.top .fp-arrow, .fp-pop.bottom .fp-arrow, .fp-pop.left .fp-arrow, .fp-pop.right .fp-arrow { z-index:1; }
  .fp-close { position:absolute; top:8px; right:8px; width:30px; height:30px; border-radius:50%; border:0; z-index:2;
              background:rgba(255,255,255,.06); color: var(--primary-text-color, #e6e9ee); cursor:pointer;
              display:flex; align-items:center; justify-content:center; --mdc-icon-size:18px; }
  .fp-pop.sheet { left:0 !important; right:0; top:auto !important; bottom:0; animation: fp-sheet .2s ease-out; }
  .fp-pop.sheet .fp-dialog { width:100vw; max-height:60vh; border-radius:20px 20px 0 0; padding:16px 16px 20px; }
  .fp-pop.sheet .fp-arrow { display:none; }
  .fp-pop.sheet .fp-dialog::before { content:''; display:block; width:40px; height:4px; border-radius:2px;
              background:rgba(255,255,255,.2); margin:-6px auto 10px; }
  @keyframes fp-pop { from { opacity:0; transform: scale(.96); } }
  @keyframes fp-sheet { from { transform: translateY(100%); } }
`;

class FloorplanCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._badges = new Map();
    this._popup = null;
  }

  static async getConfigElement() {
    await import('./floorplan-card-editor.js');
    return document.createElement('floorplan-card-editor');
  }

  static getStubConfig() {
    return { entities: [] };
  }

  setConfig(config) {
    if (!config) throw new Error('floorplan-card: brak konfiguracji');
    const entities = config.entities === undefined ? [] : config.entities;
    if (!Array.isArray(entities)) throw new Error('floorplan-card: "entities" musi być listą');
    entities.forEach((e, i) => {
      if (!e || !e.entity || typeof e.x !== 'number' || typeof e.y !== 'number') {
        throw new Error(`floorplan-card: encja #${i + 1} wymaga pól "entity", "x" i "y"`);
      }
    });
    const prev = this._config;
    this._config = { ...config, entities };
    this.maEntryId = config.ma_config_entry_id || null;
    const source = config.plan_data || config.plan || null;
    const prevSource = prev ? prev.plan_data || prev.plan || null : undefined;
    if (this._plan && source === prevSource) {
      this._render();
      return;
    }
    this._plan = null;
    this._load();
  }

  set hass(hass) {
    this._hass = hass;
    this._updateBadges();
    if (this._popup) this._popup.content.hass = hass;
  }

  get hass() {
    return this._hass;
  }

  getCardSize() {
    return 6;
  }

  async _load() {
    const config = this._config;
    this.shadowRoot.innerHTML = `<style>${CARD_STYLE}</style><ha-card><div class="stage"></div><div class="mini"></div></ha-card>`;
    this._miniKey = null;
    const card = this.shadowRoot.querySelector('ha-card');
    if (config.plan_data) {
      this._plan = config.plan_data;
      this._render();
      return;
    }
    if (!config.plan) {
      card.innerHTML = '<div class="empty">Wczytaj plan w edytorze karty (plik .sh3d z Sweet Home 3D).</div>';
      return;
    }
    const url = config.plan;
    let plan;
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      plan = await res.json();
    } catch (err) {
      if (this._config !== config) return;
      card.innerHTML = `<div class="error">Nie udało się wczytać planu: ${escapeHtml(url)} (${escapeHtml(err.message)})</div>`;
      return;
    }
    if (this._config.plan !== url || this._config.plan_data) return; // config changed meanwhile
    this._plan = plan;
    this._render();
  }

  _render() {
    const stage = this.shadowRoot.querySelector('.stage');
    this._clearGroups();
    this._twinShown = false;
    if (this._twin && this._twin.url !== this._config.twin) this._disposeTwin();
    this._vb = null;
    this._groupKey = null;
    const glows = this._config.entities
      .filter((c) => typeof moduleFor(c).glow === 'function')
      .map((c) => ({ id: c.entity, x: c.x, y: c.y }));
    stage.innerHTML = `<div class="scene">${renderPlanSvg(this._furniturePlan(), { glows, furniture: this._config.furniture !== false })}<div class="walls3d"></div></div>`;
    const scene = stage.querySelector('.scene');
    this._glows = [...stage.querySelectorAll('circle.glow')].map((circle) => {
      const grad = stage.querySelector(circle.getAttribute('fill').replace(/^url\((.*)\)$/, '$1'));
      const conf = this._config.entities.find((c) => c.entity === circle.dataset.entity);
      return { circle, conf, stops: grad ? [...grad.querySelectorAll('stop')] : [], entity: circle.dataset.entity };
    });
    const vb = viewBox(this._plan);
    this._fit = null;
    // Room names in 3D: upright tags standing on the floor (the flat SVG text would lie upside down).
    for (const lbl of stage.querySelectorAll('svg .room-label')) {
      const tag = document.createElement('div');
      tag.className = 'rlabel';
      tag.dataset.roomId = lbl.dataset.roomId;
      const room = this._plan.rooms.find((r) => r.id === lbl.dataset.roomId);
      tag.innerHTML = `<span class="n"></span><span class="t"></span>`;
      tag.firstChild.textContent = room ? room.name : lbl.textContent;
      tag.style.left = `${((Number(lbl.getAttribute('x')) - vb.x) / vb.w) * 100}%`;
      tag.style.top = `${((Number(lbl.getAttribute('y')) - vb.y) / vb.h) * 100}%`;
      tag.dataset.left = tag.style.left;
      tag.dataset.top = tag.style.top;
      tag.dataset.x = lbl.getAttribute('x');
      tag.dataset.y = lbl.getAttribute('y');
      scene.appendChild(tag);
    }
    this._badges.clear();
    for (const conf of this._config.entities) {
      const btn = document.createElement('button');
      btn.className = 'badge';
      btn.dataset.entity = conf.entity;
      btn.dataset.room = conf.room || roomAt(this._plan.rooms, conf.x, conf.y) || '';
      const { left, top } = toPercent(vb, conf.x, conf.y);
      btn.style.left = `${left}%`;
      btn.style.top = `${top}%`;
      btn.innerHTML = '<ha-icon></ha-icon>';
      this._bindTap(btn, conf);
      scene.appendChild(btn);
      this._badges.set(conf.entity, { btn, conf });
    }
    if (this._config.debug) this._bindDebug(stage);
    stage.addEventListener('click', (e) => {
      const target = e.target.closest ? e.target : null;
      const room = target && target.closest('path.room, .rlabel');
      if (this._roomPicker) {
        if (room) this._roomPicker(room.dataset.roomId);
        return;
      }
      const mode = this._viewState().mode;
      if (mode === 'twin' && room && room.classList.contains('rlabel')) {
        this._focusRoom(room.dataset.roomId);
        return;
      }
      if (mode !== '3d' || !target || target.closest('.badge, .view-ctl, .gplate, .sel-toggle, .selbar')) return;
      // 3D: tap a room to fly into it, tap outside the flat to fly back out.
      if (room) this._focusRoom(room.dataset.roomId);
      else if (this._focus) this._focusRoom(null);
    });
    this._selected = this._selected || new Set();
    this._bindSelection(stage);
    if (this._focus && !this._plan.rooms.some((r) => r.id === this._focus)) this._focus = null;
    this._setupView(stage, vb);
    this._updateBadges();
  }

  // ---- 2D / light 3D view ("Sims" walls: high / medium / low) ----

  _viewState() {
    if (!this._view) {
      let saved = {};
      try { saved = JSON.parse(localStorage.getItem('floorplan-card-view') || '{}'); } catch (e) { saved = {}; }
      const c = this._config;
      this._view = {
        mode: saved.mode || (['3d', 'twin'].includes(c.view) ? c.view : '2d'),
        level: saved.level || (WALL_LEVELS[c.walls] ? c.walls : 'medium'),
        rot: typeof saved.rot === 'number' ? saved.rot : -30,
        tilt: typeof saved.tilt === 'number' ? saved.tilt : 50,
      };
    }
    if (this._view.mode === 'twin' && !this._config.twin) this._view.mode = '3d';
    return this._view;
  }

  _saveView() {
    try { localStorage.setItem('floorplan-card-view', JSON.stringify(this._view)); } catch (e) { /* private mode */ }
  }

  _setupView(stage, vb) {
    this._vb = vb;
    // The tilted view is wider than tall: give 3D at least a 5:4 frame.
    stage.style.setProperty('--ar', `${Math.max(vb.w / vb.h, 1.25).toFixed(3)}`);
    const ctl = document.createElement('div');
    ctl.className = 'view-ctl';
    ctl.innerHTML = `<button class="v-mode" title="Widok 2D / 3D"></button>${this._config.twin ? '<button class="v-twin" title="Bliźniak: model 3D z Sweet Home">Bliźniak</button>' : ''}
      <span class="v3d">${Object.keys(WALL_LEVELS)
        .map((l) => `<button class="v-level" data-level="${l}" title="Ściany: ${LEVEL_NAMES[l].toLowerCase()}">${LEVEL_NAMES[l]}</button>`)
        .join('')}
        <button class="v-rot" data-dir="-1" title="Obróć w lewo">⟲</button><button class="v-rot" data-dir="1" title="Obróć w prawo">⟳</button></span>
        <button class="v-back" title="Pokaż całe mieszkanie">← Mieszkanie</button>`;
    stage.appendChild(ctl);
    ctl.querySelector('.v-mode').addEventListener('click', () => {
      const v = this._viewState();
      v.mode = v.mode === '2d' ? '3d' : '2d';
      this._zoom = null;
      this._camTween = null;
      this._saveView();
      this._applyView();
    });
    ctl.querySelector('.v-back').addEventListener('click', () => this._focusRoom(null));
    const twinBtn = ctl.querySelector('.v-twin');
    if (twinBtn) twinBtn.addEventListener('click', () => {
      const v = this._viewState();
      v.mode = v.mode === 'twin' ? '3d' : 'twin';
      this._saveView();
      this._applyView();
    });
    ctl.querySelectorAll('.v-level').forEach((b) => b.addEventListener('click', () => {
      this._viewState().level = b.dataset.level;
      this._saveView();
      this._wallsKey = null;
      if (this._twin && this._twin.api && this._viewState().mode === 'twin') this._twin.api.setLevel(b.dataset.level);
      this._applyView();
    }));
    ctl.querySelectorAll('.v-rot').forEach((b) => b.addEventListener('click', () => {
      const v = this._viewState();
      // Snap to the next 45° step in that direction, then tween there so that the
      // walls, their shading and the upright icons all turn together.
      const dir = Number(b.dataset.dir);
      if (v.mode === 'twin') {
        if (this._twin && this._twin.api) this._twin.api.rotate(dir * 45);
        return;
      }
      const from = this._rotTween ? this._rotTween.to : v.rot;
      const to = dir > 0 ? Math.floor(from / 45 + 1e-6) * 45 + 45 : Math.ceil(from / 45 - 1e-6) * 45 - 45;
      this._tweenRot(to);
    }));
    this._bindOrbit(stage);
    if (this._ro) this._ro.disconnect();
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => {
        const mode = this._viewState().mode;
        if (mode === '3d') this._applyView();
        else if (mode === 'twin') {
          if (this._twin && this._twin.api) this._twin.api.resize();
        } else this._layoutGroups();
        this._updateBadges();
      });
      this._ro.observe(stage);
    }
    this._wallsKey = null;
    this._applyView();
  }

  // ---- digital twin (three.js, loaded on demand from floorplan-twin.js) ----

  _twinScript() {
    return this._config.twin_script || new URL(`./floorplan-twin.js?v=${CARD_VERSION}`, import.meta.url).href;
  }

  _showTwin(stage) {
    let t = this._twin;
    if (!t) {
      const host = document.createElement('div');
      host.className = 'twin-host';
      const status = document.createElement('div');
      status.className = 'twin-status';
      status.textContent = 'Wczytywanie bliźniaka…';
      t = this._twin = { url: this._config.twin, host, status, api: null };
      const script = this._twinScript();
      import(/* @vite-ignore */ script).then((mod) => {
        if (this._twin !== t) return;
        t.api = mod.createTwin(host, {
          url: t.url,
          level: this._viewState().level,
          shadows: this._config.twin_shadows !== false,
          onFrame: () => this._placeTwinBadges(),
          onPick: (pt) => this._focusRoom(pt ? roomAt(this._plan.rooms, pt.x, pt.y, 0) : null),
          onStatus: (s) => {
            if (s.phase === 'models') status.textContent = `Modele mebli: ${s.done}/${s.total}`;
            else if (s.phase === 'download') status.textContent = 'Pobieranie modelu…';
            else if (s.phase === 'done') status.textContent = '';
          },
        });
        t.api.ready.catch((err) => {
          status.textContent = `Nie udało się wczytać bliźniaka: ${err.message}`;
        });
        t.api.setLevel(this._viewState().level);
        this._updateTwinLights();
        t.api.resize();
      }).catch((err) => {
        status.textContent = `Nie udało się wczytać ${script.split('?')[0].split('/').pop()}: ${err.message}`;
      });
    }
    if (t.host.parentNode !== stage) stage.insertBefore(t.host, stage.firstChild);
    if (t.status.parentNode !== stage) stage.appendChild(t.status);
    this._twinShown = true;
    if (t.api) {
      t.api.setLevel(this._viewState().level);
      t.api.resize();
    }
    this._placeTwinBadges();
  }

  // Badges stand on their entity's spot in the twin, a little above the floor.
  _placeTwinBadges() {
    const t = this._twin;
    if (!this._twinShown || !t || !t.api) return;
    for (const { btn, conf } of this._badges.values()) {
      const p = t.api.project(conf.x, conf.y, typeof conf.z === 'number' ? conf.z : 110);
      btn.classList.toggle('behind', !p);
      if (!p) continue;
      btn.style.left = `${p.x.toFixed(1)}px`;
      btn.style.top = `${p.y.toFixed(1)}px`;
    }
    const cut = (this._plan.wallHeight || 250) * (WALL_LEVELS[this._viewState().level] || 1);
    for (const tag of this.shadowRoot.querySelectorAll('.rlabel')) {
      const p = t.api.project(Number(tag.dataset.x), Number(tag.dataset.y), cut + 15);
      tag.classList.toggle('behind', !p);
      if (!p) continue;
      tag.style.left = `${p.x.toFixed(1)}px`;
      tag.style.top = `${p.y.toFixed(1)}px`;
    }
  }

  _hideTwin() {
    this._twinShown = false;
    const vb = this._vb;
    for (const { btn, conf } of this._badges.values()) {
      const { left, top } = toPercent(vb, conf.x, conf.y);
      btn.style.left = `${left}%`;
      btn.style.top = `${top}%`;
      btn.classList.remove('behind');
    }
    for (const tag of this.shadowRoot.querySelectorAll('.rlabel')) {
      tag.style.left = tag.dataset.left;
      tag.style.top = tag.dataset.top;
      tag.classList.remove('behind');
    }
  }

  // Room temperatures (room_temperatures: { room id: sensor / climate }): next to the room
  // name in 3D and the twin, under it on the 2D plan.
  _updateRoomTemps() {
    const map = this._config.room_temperatures || {};
    const root = this.shadowRoot;
    const text = (id) => (map[id] ? temperatureText(this._hass.states[map[id]]) || '' : '');
    for (const tag of root.querySelectorAll('.rlabel')) {
      const t = text(tag.dataset.roomId);
      if (tag.lastChild.textContent !== t) tag.lastChild.textContent = t;
    }
    for (const lbl of root.querySelectorAll('svg .room-label')) {
      const t = text(lbl.dataset.roomId);
      const next = lbl.nextElementSibling;
      let el = next && next.classList.contains('room-temp') ? next : null;
      if (!t) {
        if (el) el.remove();
        continue;
      }
      if (!el) {
        el = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        el.setAttribute('class', 'room-temp');
        const size = parseFloat(lbl.style.fontSize) || 20;
        const lines = Math.max(1, lbl.querySelectorAll('tspan').length);
        el.setAttribute('x', lbl.getAttribute('x'));
        el.setAttribute('y', String(Number(lbl.getAttribute('y')) + size * (0.6 * lines + 0.55)));
        el.style.fontSize = `${Math.round(size * 0.8)}px`;
        if (lbl.getAttribute('transform')) el.setAttribute('transform', lbl.getAttribute('transform'));
        lbl.after(el);
      }
      if (el.textContent !== t) el.textContent = t;
    }
  }

  // Lights that are on in Home Assistant light up the twin around their badge.
  _updateTwinLights() {
    const t = this._twin;
    if (!t || !t.api || !this._hass) return;
    const lights = [];
    for (const g of this._glows || []) {
      const glow = moduleFor(g.conf).glow(this._hass.states[g.entity]);
      if (!glow || !glow.opacity) continue;
      lights.push({ x: g.conf.x, y: g.conf.y, z: 200, color: glow.color, level: Math.min(1, glow.opacity / 0.4) });
    }
    t.api.setLights(lights);
  }

  _disposeTwin() {
    const t = this._twin;
    if (!t) return;
    this._twin = null;
    this._twinShown = false;
    if (t.api) t.api.dispose();
    t.host.remove();
    t.status.remove();
  }

  _tweenRot(to) {
    const v = this._viewState();
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (this._rotTween) cancelAnimationFrame(this._rotTween.raf);
    if (reduce || typeof requestAnimationFrame !== 'function') {
      v.rot = to;
      this._rotTween = null;
      this._saveView();
      this._applyView();
      return;
    }
    const t = { from: v.rot, to, start: performance.now(), raf: 0 };
    this._rotTween = t;
    const ease = (x) => 1 - Math.pow(1 - x, 3);
    const step = (now) => {
      const x = Math.min(1, (now - t.start) / 420);
      v.rot = t.from + (t.to - t.from) * ease(x);
      this._applyView();
      if (x < 1) t.raf = requestAnimationFrame(step);
      else {
        this._rotTween = null;
        this._saveView();
        this._layoutGroups();
      }
    };
    t.raf = requestAnimationFrame(step);
  }

  // Drag on the plan (not on an icon) orbits the camera in 3D.
  _bindOrbit(stage) {
    let start = null;
    const pts = new Map(); // pointers down on the stage (two = pinch zoom)
    let pinch = null;
    const mid = () => {
      const [a, b] = [...pts.values()];
      const r = stage.getBoundingClientRect();
      return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2 - r.left, y: (a.y + b.y) / 2 - r.top };
    };
    const swallowClick = () => stage.addEventListener('click', (ev) => ev.stopPropagation(), { capture: true, once: true });
    stage.addEventListener('wheel', (e) => {
      if (this._viewState().mode !== '3d') return;
      e.preventDefault();
      const r = stage.getBoundingClientRect();
      const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      this._zoomAt(Math.exp(-dy * 0.0015), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    stage.addEventListener('pointerdown', (e) => {
      if (this._viewState().mode !== '3d' || e.button > 0) return;
      if (e.target.closest('.view-ctl, .sel-toggle, .selbar')) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) {
        // Second finger: pinch to zoom (and move both to pan) instead of orbiting.
        if (start && start.moved) stage.classList.remove('dragging');
        start = null;
        pinch = mid();
        for (const id of pts.keys()) {
          try { stage.setPointerCapture(id); } catch (err) { /* already released */ }
        }
        return;
      }
      if (pts.size > 2 || e.target.closest('.badge')) return;
      if (this._rotTween) {
        cancelAnimationFrame(this._rotTween.raf);
        this._rotTween = null;
      }
      start = { x: e.clientX, y: e.clientY, rot: this._view.rot, tilt: this._view.tilt, moved: false, id: e.pointerId };
    });
    stage.addEventListener('pointermove', (e) => {
      if (pts.has(e.pointerId)) pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch && pts.size === 2) {
        const m = mid();
        this._zoomAt(m.d / (pinch.d || 1), m.x, m.y, m.x - pinch.x, m.y - pinch.y);
        pinch = m;
        pinch.used = true;
        return;
      }
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!start.moved && Math.hypot(dx, dy) < 6) return;
      if (!start.moved) {
        start.moved = true;
        stage.classList.add('dragging');
        stage.setPointerCapture(e.pointerId);
      }
      // Grab the floor: dragging right moves the near side right.
      this._view.rot = start.rot - dx * 0.4;
      this._view.tilt = Math.max(15, Math.min(70, start.tilt - dy * 0.25));
      this._applyView();
    });
    const end = (e) => {
      pts.delete(e.pointerId);
      if (pinch) {
        if (pinch.used) swallowClick();
        if (pts.size < 2) {
          pinch = null;
          this._layoutGroups();
        }
        return;
      }
      if (!start || e.pointerId !== start.id) return;
      if (start.moved) {
        stage.classList.remove('dragging');
        this._saveView();
        this._layoutGroups();
        // Swallow the click that ends a drag (room picking, debug).
        swallowClick();
      }
      start = null;
    };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
  }

  _applyView() {
    const stage = this.shadowRoot.querySelector('.stage');
    if (!stage || !this._vb) return;
    const v = this._viewState();
    const is3d = v.mode === '3d';
    const isTwin = v.mode === 'twin';
    stage.classList.toggle('is3d', is3d);
    stage.classList.toggle('istwin', isTwin);
    stage.classList.toggle('focused', !!this._focus && (is3d || isTwin));
    for (const { btn } of this._badges.values()) btn.classList.toggle('out', btn.dataset.room !== (this._focus || ''));
    const ctl = stage.querySelector('.view-ctl');
    ctl.querySelector('.v-mode').textContent = v.mode === '2d' ? '3D' : '2D';
    const twinBtn = ctl.querySelector('.v-twin');
    if (twinBtn) twinBtn.classList.toggle('on', isTwin);
    ctl.querySelectorAll('.v-level').forEach((b) => b.classList.toggle('on', b.dataset.level === v.level));
    if (isTwin) {
      this._layoutGroups();
      this._showTwin(stage);
      return;
    }
    if (this._twinShown) this._hideTwin();
    if (!is3d) {
      this._layoutGroups();
      return;
    }
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    if (!W || !H) return;
    const k = W / this._vb.w; // px per cm on the unscaled floor
    const sh = this._vb.h * k; // the scene keeps the plan's proportions, centred in the frame
    const key = `${v.level}|${Math.round(W)}`;
    if (key !== this._wallsKey) {
      this._wallsKey = key;
      this._buildWalls(stage.querySelector('.walls3d'), k, v.level);
    }
    const bar = 48; // keep the toolbar row free
    const fitKey = `${key}|${Math.round(H)}|${v.tilt.toFixed(1)}`;
    if (!this._fit || this._fit.key !== fitKey) {
      const zTop = (this._plan.wallHeight || 250) * (WALL_LEVELS[v.level] || 1) * k;
      const points = [];
      const at = (x, y) => [(x - this._vb.x) * k - W / 2, (y - this._vb.y) * k - sh / 2];
      for (const w of this._plan.walls || []) {
        for (const [x, y] of [at(w.x1, w.y1), at(w.x2, w.y2)]) points.push([x, y, 0], [x, y, zTop]);
      }
      for (const r of this._plan.rooms || []) for (const [x, y] of r.points) points.push([...at(x, y), 0]);
      // One fit for every angle: orbiting turns the flat in place, it does not zoom or slide.
      const fit = orbitFit({ W, H: H - bar, points, tilt: v.tilt, margin: 0.95 });
      fit.ty += bar / 2;
      this._fit = { key: fitKey, ...fit };
    }
    const fit = this._fit;
    // The camera: the whole flat or the focused room, times the user's zoom; eased between the two.
    let base = fit;
    const room = this._focus && this._plan.rooms.find((r) => r.id === this._focus);
    if (room) {
      const rk = `${fitKey}|${room.id}|${v.rot.toFixed(1)}`;
      if (!this._roomFitCache || this._roomFitCache.key !== rk) {
        const zTop = (this._plan.wallHeight || 250) * (WALL_LEVELS[v.level] || 1) * k;
        const pts = [];
        for (const [x, y] of room.points) {
          const px = (x - this._vb.x) * k - W / 2;
          const py = (y - this._vb.y) * k - sh / 2;
          pts.push([px, py, 0], [px, py, zTop]);
        }
        const rf = fitView({ W, H: H - bar, points: pts, rot: v.rot, tilt: v.tilt, margin: 0.8 });
        rf.ty += bar / 2;
        // Never zoom out past the whole flat, nor in so far the icons fill the screen.
        rf.s = Math.min(rf.s, fit.s * 4);
        this._roomFitCache = { key: rk, ...rf };
      }
      base = this._roomFitCache;
    }
    this._base = base;
    const z = this._zoom || { f: 1, x: 0, y: 0 };
    let cam = { s: base.s * z.f, tx: base.tx + z.x, ty: base.ty + z.y };
    const tw = this._camTween;
    if (tw) {
      const x = Math.min(1, (performance.now() - tw.start) / 650);
      const e = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
      cam = {
        s: tw.from.s + (cam.s - tw.from.s) * e,
        tx: tw.from.tx + (cam.tx - tw.from.tx) * e,
        ty: tw.from.ty + (cam.ty - tw.from.ty) * e,
      };
      if (x >= 1) this._camTween = null;
    }
    this._cam = cam;
    const st = stage.style;
    st.setProperty('--top', `${Math.round((H - sh) / 2)}px`);
    st.setProperty('--rot', `${v.rot}deg`);
    st.setProperty('--tilt', `${v.tilt}deg`);
    st.setProperty('--s', cam.s.toFixed(4));
    st.setProperty('--tx', `${cam.tx.toFixed(1)}px`);
    st.setProperty('--ty', `${cam.ty.toFixed(1)}px`);
    // Icons and room tags keep their screen size while the flat is zoomed.
    st.setProperty('--bs', (fit.s / cam.s).toFixed(4));
    // Room names float just above the wall tops, so no wall ever cuts through them.
    st.setProperty('--lab-lift', `${Math.round((this._plan.wallHeight || 250) * WALL_LEVELS[v.level] * k) + 3}px`);
    // ...and above the tallest furniture (it is never cut), or a wardrobe next door hides them.
    const furnTop = this._furnitureTop();
    if (furnTop > (this._plan.wallHeight || 250) * WALL_LEVELS[v.level]) st.setProperty('--lab-lift', `${Math.round(furnTop * k) + 3}px`);
    // Icons hover just above the cut walls and furniture (capped for high walls).
    st.setProperty('--lift', `${Math.round((Math.min(100, (this._plan.wallHeight || 250) * WALL_LEVELS[v.level]) + 8) * k)}px`);
    if (!this._cssShade) for (const f of this._faces || []) f.el.style.filter = `brightness(${faceShade(f.normal, v.rot).toFixed(2)})`;
    // Groups depend on what overlaps on screen: re-cluster once the camera stops.
    if (!this._rotTween && !this._camTween && !stage.classList.contains('dragging')) this._layoutGroups();
  }

  // Top (cm) of the tallest piece of furniture, capped at the wall height.
  _furnitureTop() {
    const key = `${this._config.furniture}`;
    if (this._furnTop && this._furnTop.key === key && this._furnTop.plan === this._plan) return this._furnTop.top;
    let top = 0;
    if (this._config.furniture !== false) {
      for (const b of furnitureBoxes(this._furniturePlan(), Infinity)) top = Math.max(top, b.z1);
    }
    top = Math.min(top, this._plan.wallHeight || 250);
    this._furnTop = { key, plan: this._plan, top };
    return top;
  }

  // Flies into a room (its devices appear) or, with null, back out to the whole flat.
  _focusRoom(id) {
    if ((id || null) === (this._focus || null)) return;
    this._focus = id || null;
    this._zoom = null;
    this._groupKey = null;
    const mode = this._viewState().mode;
    if (mode === 'twin') {
      const t = this._twin;
      const room = id && this._plan.rooms.find((r) => r.id === id);
      if (t && t.api) {
        if (room) t.api.focusRoom(room.points);
        else t.api.focusHome();
      }
      this._applyView();
      return;
    }
    this._startCamTween();
  }

  _startCamTween() {
    const stage = this.shadowRoot.querySelector('.stage');
    this._camTween = { from: this._cam || { s: 1, tx: 0, ty: 0 }, start: performance.now() };
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || typeof requestAnimationFrame !== 'function') this._camTween.start -= 1e6;
    const step = () => {
      this._applyView();
      if (this._camTween) requestAnimationFrame(step);
      else this._layoutGroups(true);
    };
    if (stage) step();
  }

  // Zoom by `f` keeping the screen point (px, py) (relative to the stage) where it is.
  _zoomAt(f, px, py, panX = 0, panY = 0) {
    const stage = this.shadowRoot.querySelector('.stage');
    if (!stage || !this._base || !this._cam) return;
    const z = this._zoom || { f: 1, x: 0, y: 0 };
    const nf = Math.max(1, Math.min(6, z.f * f));
    const g = nf / z.f;
    const cx = stage.clientWidth / 2;
    const cy = stage.clientHeight / 2;
    const T = { x: this._base.tx + z.x, y: this._base.ty + z.y };
    const nx = px - cx - g * (px - cx - T.x) + panX;
    const ny = py - cy - g * (py - cy - T.y) + panY;
    this._zoom = nf <= 1.001 ? null : { f: nf, x: nx - this._base.tx, y: ny - this._base.ty };
    this._camTween = null;
    this._applyView();
  }

  _buildWalls(host, k, level) {
    const vb = this._vb;
    const px = (v) => `${Math.round(v * k * 10) / 10}px`;
    const faces = [];
    const html = [];
    for (const p of wallPieces(this._plan, level)) {
      const { left, top } = toPercent(vb, p.x, p.y);
      const a = `rotateZ(${p.angle}rad)`;
      const pos = `left:${left}%;top:${top}%;`;
      const h = p.z1 - p.z0;
      if (p.glass) {
        html.push(`<div class="face glass" style="${pos}width:${px(p.length)};height:${px(h)};transform:${a} translateZ(${px(p.z0)}) rotateX(90deg)"></div>`);
        continue;
      }
      for (const side of [-1, 1]) {
        faces.push({ normal: p.angle + (side * Math.PI) / 2 });
        html.push(`<div class="face side" style="${pos}width:${px(p.length)};height:${px(h)};transform:${a} translateY(${px((side * p.thickness) / 2)}) translateZ(${px(p.z0)}) rotateX(90deg)"></div>`);
      }
      html.push(`<div class="face top" style="${pos}width:${px(p.length)};height:${px(p.thickness)};transform:${a} translateY(${px(-p.thickness / 2)}) translateZ(${px(p.z1)})"></div>`);
    }
    // Furniture keeps its full height at every wall level: only the walls are cut.
    if (this._config.furniture !== false) {
      for (const b of furnitureBoxes(this._furniturePlan(), Infinity)) this._boxFaces(b, px, faces, html);
    }
    host.innerHTML = html.join('');
    const els = host.querySelectorAll('.face.side');
    this._faces = faces.map((f, i) => ({ ...f, el: els[i] }));
    for (const f of this._faces) f.el.style.setProperty('--n', `${f.normal.toFixed(3)}rad`);
    if (this._cssShade === undefined) {
      this._cssShade = typeof CSS !== 'undefined' && CSS.supports
        && CSS.supports('width', 'calc(1px * cos(1rad + 1deg))')
        && CSS.supports('color', 'color-mix(in srgb, red, #000 10%)');
    }
    host.classList.toggle('css-shade', this._cssShade);
  }

  // furniture: boxes ignores the model shapes (lighter 3D on slow phones).
  _furniturePlan() {
    return this._config.furniture === 'boxes' && this._plan.shapes ? { ...this._plan, shapes: undefined } : this._plan;
  }

  // A piece of furniture as a box: four sides (shaded like walls) and a lid.
  _boxFaces(b, px, faces, html) {
    const vb = this._vb;
    const ca = Math.cos(b.angle);
    const sa = Math.sin(b.angle);
    const color = b.color || FURNITURE_COLORS[b.kind] || FURNITURE_COLORS.other;
    const h = b.z1 - b.z0;
    if (b.rings) return this._prismFaces(b, px, faces, html, color);
    // Two "walls" through the centre: along the width (thick by depth) and along the depth (thick by width).
    const runs = [
      { angle: b.angle, len: b.w, thick: b.d, x: b.x - (ca * b.w) / 2, y: b.y - (sa * b.w) / 2 },
      { angle: b.angle + Math.PI / 2, len: b.d, thick: b.w, x: b.x + (sa * b.d) / 2, y: b.y - (ca * b.d) / 2 },
    ];
    for (const r of runs) {
      const { left, top } = toPercent(vb, r.x, r.y);
      const pos = `left:${left}%;top:${top}%;--fc:${color};`;
      for (const side of [-1, 1]) {
        faces.push({ normal: r.angle + (side * Math.PI) / 2 });
        html.push(`<div class="face side furn" style="${pos}width:${px(r.len)};height:${px(h)};transform:rotateZ(${r.angle}rad) translateY(${px((side * r.thick) / 2)}) translateZ(${px(b.z0)}) rotateX(90deg)"></div>`);
      }
    }
    const r = runs[0];
    const { left, top } = toPercent(vb, r.x, r.y);
    html.push(`<div class="face top furn" style="left:${left}%;top:${top}%;--fc:${color};width:${px(r.len)};height:${px(r.thick)};transform:rotateZ(${r.angle}rad) translateY(${px(-r.thick / 2)}) translateZ(${px(b.z1)})"></div>`);
  }

  // A slice of a piece shaped like its Sweet Home model: one side face per outline
  // edge and a lid cut to the outline (clip-path on the piece's rectangle).
  _prismFaces(b, px, faces, html, color) {
    const vb = this._vb;
    const ca = Math.cos(b.angle);
    const sa = Math.sin(b.angle);
    const h = b.z1 - b.z0;
    const world = ([u, v]) => {
      const lx = u * b.w;
      const ly = v * b.d;
      return [b.x + lx * ca - ly * sa, b.y + lx * sa + ly * ca];
    };
    for (const ring of b.rings) {
      let area = 0;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) area += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
      const pts = ring.map(world);
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[(i + 1) % pts.length];
        const len = Math.hypot(x2 - x1, y2 - y1);
        if (len < 0.5) continue;
        const ang = Math.atan2(y2 - y1, x2 - x1);
        faces.push({ normal: ang + (area > 0 ? -Math.PI / 2 : Math.PI / 2) });
        const { left, top } = toPercent(vb, x1, y1);
        html.push(`<div class="face side furn" style="left:${left}%;top:${top}%;--fc:${color};width:${px(len)};height:${px(h)};transform:rotateZ(${ang}rad) translateZ(${px(b.z0)}) rotateX(90deg)"></div>`);
      }
      // Lid: the piece's rectangle (from its back-left corner) clipped to the ring.
      const [cx, cy] = world([-0.5, -0.5]);
      const { left, top } = toPercent(vb, cx, cy);
      const clip = ring.map(([u, v]) => `${((u + 0.5) * 100).toFixed(1)}% ${((v + 0.5) * 100).toFixed(1)}%`).join(',');
      html.push(`<div class="face top furn" style="left:${left}%;top:${top}%;--fc:${color};width:${px(b.w)};height:${px(b.d)};clip-path:polygon(${clip});transform:rotateZ(${b.angle}rad) translateZ(${px(b.z1)})"></div>`);
    }
  }

  _updateMini() {
    const host = this.shadowRoot.querySelector('.mini');
    if (!host || !this._hass) return;
    if (this._config.mini_player === false) {
      host.innerHTML = '';
      return;
    }
    const rows = miniPlayerRows(this._hass, this._config.entities);
    const key = JSON.stringify(rows);
    if (key === this._miniKey) return;
    this._miniKey = key;
    host.innerHTML = rows
      .map((r) => `<div class="row ${r.playing ? 'playing' : ''}" data-entity="${escapeHtml(r.entity)}">
          <button class="info" title="Otwórz">
            <span class="art" ${r.picture ? `style="background-image:url(&quot;${escapeHtml(r.picture)}&quot;)"` : ''}>${r.picture ? '' : '<ha-icon icon="mdi:music"></ha-icon>'}</span>
            <span class="txt"><div class="t">${escapeHtml(r.title)}${r.artist ? ` – ${escapeHtml(r.artist)}` : ''}</div>
              <div class="s">🔊 ${escapeHtml(r.speakers.join(', '))}</div></span>
          </button>
          <button class="pp" title="${r.playing ? 'Pauza' : 'Odtwórz'}"><ha-icon icon="${r.playing ? 'mdi:pause' : 'mdi:play'}"></ha-icon></button>
          <button class="nx" title="Następny"><ha-icon icon="mdi:skip-next"></ha-icon></button>
        </div>`)
      .join('');
    host.querySelectorAll('.row').forEach((row) => {
      const id = row.dataset.entity;
      const call = (service) => this._hass.callService('media_player', service, { entity_id: id });
      row.querySelector('.pp').addEventListener('click', () => call('media_play_pause'));
      row.querySelector('.nx').addEventListener('click', () => call('media_next_track'));
      row.querySelector('.info').addEventListener('click', () => {
        const badge = this._badges.get(id);
        if (badge) badge.btn.click();
      });
    });
  }

  _updateGlows() {
    for (const g of this._glows || []) {
      const glow = moduleFor(g.conf).glow(this._hass.states[g.entity]);
      g.circle.setAttribute('opacity', String(glow.opacity));
      g.circle.classList.toggle('pulse', !!glow.pulse);
      g.stops.forEach((stop) => stop.setAttribute('stop-color', glow.color));
    }
  }

  _updateBadges() {
    if (!this._hass) return;
    this._updateMini();
    this._updateGlows();
    this._updateTwinLights();
    this._updateRoomTemps();
    for (const { btn, conf } of this._badges.values()) {
      const stateObj = this._hass.states[conf.entity];
      const b = moduleFor(conf).badge(stateObj, conf, this._hass);
      const icon = btn.firstChild;
      if (icon.getAttribute('icon') !== b.icon) icon.setAttribute('icon', b.icon);
      btn.classList.toggle('active', !!b.active);
      btn.classList.toggle('pulse', !!b.pulse);
      btn.classList.toggle('unavailable', !!b.unavailable);
      btn.classList.toggle('muted', !!b.muted);
      btn.classList.toggle('colored', !!(b.active && b.color));
      btn.classList.toggle('anim-clean', b.anim === 'clean');
      btn.classList.toggle('anim-spin', b.anim === 'spin');
      btn.classList.toggle('flat', !!b.flat);
      btn.classList.toggle('selected', !!this._selected && this._selected.has(conf.entity));
      let lbl = btn.querySelector('.lbl');
      if (b.label) {
        if (!lbl) {
          lbl = document.createElement('span');
          lbl.className = 'lbl';
          btn.appendChild(lbl);
        }
        lbl.textContent = b.label;
        this._placeLabel(btn, conf, b.label);
      } else if (lbl) lbl.remove();
      if (b.color) btn.style.setProperty('--on-color', b.color);
      else btn.style.removeProperty('--on-color');
      const name = conf.name || (stateObj && stateObj.attributes.friendly_name) || conf.entity;
      btn.title = stateObj ? `${name}: ${stateObj.state}` : `${conf.entity}: nie znaleziono`;
    }
    this._updateGroupBadges();
  }

  // Puts a badge's small label on a side where it does not cover a wall.
  _placeLabel(btn, conf, text) {
    const scene = this.shadowRoot.querySelector('.scene');
    const W = scene && scene.clientWidth;
    if (!W || !this._vb) return;
    const key = `${String(text).length}|${W}`;
    if (btn._lblKey === key) return;
    btn._lblKey = key;
    const c = this._vb.w / W; // cm per px
    const side = badgeLabelSide({
      x: conf.x, y: conf.y, r: 19 * c, gap: 3 * c, w: (String(text).length * 6.6 + 12) * c, h: 17 * c,
    }, this._plan.walls, this._vb);
    for (const s of ['above', 'right', 'left']) btn.classList.toggle(`lbl-${s}`, side === s);
  }

  // ---- grouping of nearby badges: a liquid blob that splits into the members ----
  // A group is one "plate" anchored at the members' centroid: the blob (SVG goo),
  // the count button and, while grouped, the member badges themselves. In 3D the
  // plate faces the camera like every badge, so the same layout works in both views.

  _layoutGroups(force = false) {
    const stage = this.shadowRoot.querySelector('.stage');
    const scene = stage && stage.querySelector('.scene');
    if (!scene || !this._vb) return;
    const c = this._config;
    const v = this._viewState();
    const is3d = v.mode === '3d';
    const on = !!c.group && !this._selecting && v.mode !== 'twin';
    const W = scene.clientWidth;
    const H = scene.clientHeight;
    const key = !on || !W ? 'off'
      : is3d ? `3d|${stage.clientWidth}x${stage.clientHeight}|${v.rot.toFixed(1)}|${v.tilt.toFixed(1)}|${v.level}|${this._focus}|${this._zoom ? this._zoom.f.toFixed(2) : 1}`
        : `2d|${W}x${H}`;
    if (!force && key === this._groupKey) return;
    this._groupKey = key;
    this._clearGroups();
    if (key === 'off') return;
    // Where each badge's centre is on screen: clustering is about what the eye sees.
    const items = [...this._badges.values()].filter(({ btn }) => btn.offsetParent !== null || btn.getClientRects().length);
    const pts = items.map(({ conf, btn }) => {
      const r = btn.getBoundingClientRect();
      return { id: conf.entity, x: r.left + r.width / 2, y: r.top + r.height / 2, conf };
    });
    const byId = new Map(pts.map((p) => [p.id, p]));
    const groups = clusterPoints(pts, Number(c.group_distance) || 44).filter((g) => g.ids.length > 1);
    if (!groups.length) return;
    const NS = 'http://www.w3.org/2000/svg';
    const stageBox = stage.getBoundingClientRect();
    this._groups = groups.map((g, gi) => {
      const homes = g.ids.map((id) => byId.get(id));
      const r = ringRadius(g.ids.length);
      const S = Math.ceil(2 * (r + 46));
      const fx = homes.reduce((s, p) => s + p.conf.x, 0) / homes.length;
      const fy = homes.reduce((s, p) => s + p.conf.y, 0) / homes.length;
      const { left, top } = toPercent(this._vb, fx, fy);
      const plate = document.createElement('div');
      plate.className = 'gplate';
      plate.style.left = `${left}%`;
      plate.style.top = `${top}%`;
      plate.style.width = plate.style.height = `${S}px`;
      const fid = `fp-goo-${gi}-${Math.random().toString(36).slice(2, 7)}`;
      plate.innerHTML = `<svg class="goo" width="${S}" height="${S}" viewBox="${-S / 2} ${-S / 2} ${S} ${S}">
        <defs><filter id="${fid}" filterUnits="userSpaceOnUse" x="${-S / 2}" y="${-S / 2}" width="${S}" height="${S}" color-interpolation-filters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation="7"/>
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"/>
          <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000" flood-opacity=".45"/>
        </filter></defs><g filter="url(#${fid})"></g></svg>`;
      scene.appendChild(plate);
      const blobs = plate.querySelector('g');
      const circle = () => blobs.appendChild(document.createElementNS(NS, 'circle'));
      // Plate px per screen px (perspective in 3D), and where the plate's centre is on screen.
      const pr = plate.getBoundingClientRect();
      const f = pr.width / S || 1;
      const ox = pr.left + pr.width / 2;
      const oy = pr.top + pr.height / 2;
      const local = homes.map((p) => ({ x: (p.x - ox) / f, y: (p.y - oy) / f }));
      // Ring around the blob; in 2D slots that would leave the card slide back in.
      const ring = ringPositions(local, 0, 0, r).map((p) => {
        if (is3d) return p;
        const sx = ox + p.x * f - stageBox.left;
        const sy = oy + p.y * f - stageBox.top;
        const pad = 22;
        return {
          x: p.x + (Math.min(Math.max(sx, pad), stageBox.width - pad) - sx) / f,
          y: p.y + (Math.min(Math.max(sy, pad), stageBox.height - pad) - sy) / f,
        };
      });
      const btn = document.createElement('button');
      btn.className = 'badge cluster';
      btn.dataset.group = String(gi);
      btn.innerHTML = '<ha-icon></ha-icon><span class="cnt"></span>';
      btn.querySelector('.cnt').textContent = String(g.ids.length);
      plate.appendChild(btn);
      const group = {
        ids: g.ids, plate, S, btn, blobs, open: false, core: circle(),
        members: g.ids.map((id, i) => ({
          btn: this._badges.get(id).btn, ring: ring[i], delay: 0,
          s: { x: 0, y: 0, vx: 0, vy: 0 }, dot: circle(), necks: [circle(), circle(), circle()],
        })),
      };
      for (const m of group.members) {
        m.btn.classList.add('in-group');
        plate.appendChild(m.btn); // same plane as the blob: no 3D depth fights
      }
      plate.appendChild(btn);
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._toggleGroup(group, !group.open);
      });
      this._drawGroup(group);
      return group;
    });
    if (!this._groupOutside) {
      // A tap anywhere else on the plan closes open groups (popups live outside the stage).
      this._groupOutside = (e) => {
        if (!this._groups) return;
        const path = e.composedPath();
        for (const g of this._groups) {
          if (g.open && !path.includes(g.plate)) this._toggleGroup(g, false);
        }
      };
    }
    stage.addEventListener('pointerdown', this._groupOutside);
    this._updateGroupBadges();
  }

  _toggleGroup(group, open) {
    if (group.open === open) return;
    group.open = open;
    group.btn.classList.toggle('open', open);
    group.btn.setAttribute('aria-expanded', String(open));
    group.plate.classList.toggle('open', open);
    // Members leave one after another, like drops pulled out of the blob.
    group.members.forEach((m, i) => { m.delay = open ? i * 5 : (group.members.length - 1 - i) * 4; });
    if (!open && this._popup && group.members.some((m) => m.btn === this._popup.anchor)) this.closePopup();
    this._updateGroupBadges();
    this._animateGroups();
  }

  _animateGroups() {
    const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || typeof requestAnimationFrame !== 'function') {
      for (const g of this._groups || []) {
        for (const m of g.members) Object.assign(m.s, g.open ? m.ring : { x: 0, y: 0 }, { vx: 0, vy: 0 });
        this._drawGroup(g, true);
      }
      return;
    }
    if (this._raf) return;
    // The spring runs in fixed 60 Hz steps, as many as the time since the last frame
    // asks for: slow devices show fewer frames, not a slower animation.
    let last = null;
    const tick = (now) => {
      const steps = last === null ? 1 : Math.max(1, Math.min(8, Math.round((now - last) / (1000 / 60))));
      last = now;
      let moving = false;
      for (let k = 0; k < steps; k++) {
        moving = false;
        for (const g of this._groups || []) {
          for (const m of g.members) {
            if (m.delay > 0) {
              m.delay -= 1;
              moving = true;
              continue;
            }
            // Soft, slightly underdamped: the drop lags, stretches the neck, then wobbles in place.
            if (springStep(m.s, g.open ? m.ring : { x: 0, y: 0 }, 0.07, 0.84)) moving = true;
          }
        }
        if (!moving) break;
      }
      for (const g of this._groups || []) this._drawGroup(g, !moving);
      this._raf = moving ? requestAnimationFrame(tick) : null;
    };
    this._raf = requestAnimationFrame(tick);
  }

  // Positions the members, the count button and the blob circles for the current spring state.
  _drawGroup(g, settled = false) {
    const set = (el, x, y, r) => {
      el.setAttribute('cx', x.toFixed(1));
      el.setAttribute('cy', y.toFixed(1));
      el.setAttribute('r', Math.max(0, r).toFixed(1));
    };
    const half = g.S / 2;
    let spread = 0;
    for (const m of g.members) {
      const full = Math.hypot(m.ring.x, m.ring.y) || 1;
      const f = Math.hypot(m.s.x, m.s.y) / full; // 0 = inside the blob, 1 = on the ring
      const fc = Math.min(f, 1);
      spread += fc;
      const st = m.btn.style;
      st.left = `${(half + m.s.x).toFixed(1)}px`;
      st.top = `${(half + m.s.y).toFixed(1)}px`;
      m.btn.classList.toggle('hidden', !(g.open && f > 0.6));
      st.opacity = settled && g.open ? '' : String(Math.max(0, Math.min(1, (f - 0.2) * 1.6)));
      st.setProperty('--gs', settled && g.open ? '1' : (0.35 + 0.65 * fc).toFixed(3));
      // The drop swells in flight and hides under its badge once it has landed.
      set(m.dot, m.s.x, m.s.y, 11 + 7 * fc + 6 * Math.sin(Math.PI * fc));
      // Drops on the line to the centre stretch into a neck and snap as the member flies off.
      const neck = 17 * Math.max(0, 1 - f * 0.95);
      m.necks.forEach((n, i) => {
        const t = (i + 1) / (m.necks.length + 1);
        set(n, m.s.x * t, m.s.y * t, neck * (1 - 0.12 * Math.abs(i - 1)));
      });
    }
    spread /= g.members.length;
    set(g.core, 0, 0, 24 - 8 * spread);
    g.btn.style.setProperty('--gs', (1 - 0.22 * spread).toFixed(3));
  }

  _updateGroupBadges() {
    for (const g of this._groups || []) {
      const active = g.members.filter((m) => m.btn.classList.contains('active'));
      g.btn.classList.toggle('active', active.length > 0);
      g.blobs.classList.toggle('active', active.length > 0);
      const lead = (active[0] || g.members[0]).btn.querySelector('ha-icon');
      const icon = g.open ? 'mdi:close' : (lead && lead.getAttribute('icon')) || 'mdi:dots-horizontal';
      const el = g.btn.querySelector('ha-icon');
      if (el.getAttribute('icon') !== icon) el.setAttribute('icon', icon);
      g.btn.title = g.open ? 'Zwiń grupę'
        : `${g.members.length} urządzenia: ${g.members.map((m) => (m.btn.title || '').split(':')[0]).join(', ')}`;
    }
  }

  _clearGroups() {
    if (this._raf && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(this._raf);
    this._raf = null;
    const stage = this.shadowRoot && this.shadowRoot.querySelector('.stage');
    const scene = stage && stage.querySelector('.scene');
    if (stage && this._groupOutside) stage.removeEventListener('pointerdown', this._groupOutside);
    for (const g of this._groups || []) {
      for (const m of g.members) {
        m.btn.classList.remove('in-group', 'hidden');
        for (const p of ['opacity', '--gs']) m.btn.style.removeProperty(p);
        if (scene) scene.appendChild(m.btn);
      }
      g.plate.remove();
    }
    this._groups = null;
    if (this._vb) {
      for (const { btn, conf } of this._badges.values()) {
        const { left, top } = toPercent(this._vb, conf.x, conf.y);
        btn.style.left = `${left}%`;
        btn.style.top = `${top}%`;
      }
    }
  }

  _bindTap(btn, conf) {
    let timer = null;
    let held = false;
    const cancel = () => clearTimeout(timer);
    btn.addEventListener('pointerdown', () => {
      held = false;
      timer = setTimeout(() => {
        held = true;
        this.fireMoreInfo(conf.entity);
      }, HOLD_MS);
    });
    btn.addEventListener('pointerup', cancel);
    btn.addEventListener('pointerleave', cancel);
    btn.addEventListener('pointercancel', cancel);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (held) return;
      if (!this._hass) return;
      const stateObj = this._hass.states[conf.entity];
      if (this._selecting && moduleFor(conf) === lightModule) return this._toggleSelected(conf.entity);
      if (!stateObj) return this.fireMoreInfo(conf.entity);
      moduleFor(conf).tap({ hass: this._hass, conf, stateObj, card: this, anchor: btn });
    });
  }

  _lightIds() {
    return this._config.entities.filter((c) => moduleFor(c) === lightModule).map((c) => c.entity);
  }

  _bindSelection(stage) {
    if (this._lightIds().length < 2) return;
    const toggle = document.createElement('button');
    toggle.className = 'sel-toggle';
    toggle.title = 'Zaznacz kilka świateł';
    toggle.innerHTML = '<ha-icon icon="mdi:checkbox-multiple-marked-outline"></ha-icon>';
    toggle.addEventListener('click', () => this._setSelecting(!this._selecting));
    const bar = document.createElement('div');
    bar.className = 'selbar';
    bar.innerHTML = `<span class="cnt"></span>
      <button data-act="all">Wszystkie</button>
      <button data-act="turn_on">Wł.</button>
      <button data-act="turn_off">Wył.</button>
      <button data-act="control" class="primary">Steruj…</button>
      <button data-act="close" aria-label="Zakończ zaznaczanie">✕</button>`;
    bar.querySelectorAll('button').forEach((b) =>
      b.addEventListener('click', () => {
        const act = b.dataset.act;
        const ids = [...this._selected];
        if (act === 'close') return this._setSelecting(false);
        if (act === 'all') {
          this._selected = new Set(this._lightIds());
          return this._updateSelection();
        }
        if (!ids.length) return;
        if (act === 'control') {
          const el = document.createElement('floorplan-light-popup');
          el.conf = { entity: ids[0] };
          el.entities = ids;
          el.hass = this._hass;
          this.openPopup(el, b);
          return;
        }
        Promise.resolve(this._hass.callService('light', act, { entity_id: ids })).catch((err) =>
          console.warn('floorplan-card: light call failed', err));
      }),
    );
    stage.append(toggle, bar);
    this._updateSelection();
  }

  _setSelecting(on) {
    this._selecting = on;
    this._selected = new Set();
    if (!on) this.closePopup();
    this._updateSelection();
  }

  _toggleSelected(id) {
    if (this._selected.has(id)) this._selected.delete(id);
    else this._selected.add(id);
    this._updateSelection();
  }

  _updateSelection() {
    const stage = this.shadowRoot.querySelector('.stage');
    if (!stage) return;
    stage.classList.toggle('selecting', !!this._selecting);
    this._layoutGroups();
    const cnt = stage.querySelector('.selbar .cnt');
    if (cnt) cnt.textContent = `Zaznaczono: ${this._selected ? this._selected.size : 0}`;
    for (const { btn, conf } of this._badges.values()) {
      btn.classList.toggle('selected', !!this._selected && this._selected.has(conf.entity));
    }
  }

  _bindDebug(stage) {
    const svg = stage.querySelector('svg');
    const out = document.createElement('div');
    out.className = 'debug';
    out.textContent = 'debug: kliknij plan';
    stage.appendChild(out);
    svg.addEventListener('click', (e) => {
      const pt = svg.createSVGPoint();
      pt.x = e.clientX;
      pt.y = e.clientY;
      const p = pt.matrixTransform(svg.getScreenCTM().inverse());
      out.textContent = `x: ${Math.round(p.x)}, y: ${Math.round(p.y)}`;
      console.info('floorplan-card', out.textContent);
    });
  }

  fireMoreInfo(entityId) {
    this.dispatchEvent(
      new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId } }),
    );
  }

  // Opens `content` in a small popover next to `anchor` (bottom sheet on narrow screens).
  // Returns false when the popover for this anchor was already open (it is closed instead).
  openPopup(content, anchor = null) {
    if (this._popup && anchor && this._popup.anchor === anchor) {
      this.closePopup();
      return false;
    }
    this.closePopup();
    const host = document.createElement('div');
    host.className = 'fp-popup-host';
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${POPUP_STYLE}</style>
      <div class="fp-pop" role="dialog"><div class="fp-arrow"></div><div class="fp-dialog">
        <button class="fp-close" aria-label="Zamknij"><ha-icon icon="mdi:close"></ha-icon></button>
      </div></div>`;
    const pop = root.querySelector('.fp-pop');
    const dialog = root.querySelector('.fp-dialog');
    dialog.appendChild(content);
    root.querySelector('.fp-close').addEventListener('click', () => this.closePopup());
    const onKey = (e) => {
      if (e.key === 'Escape') this.closePopup();
    };
    const onDown = (e) => {
      const path = e.composedPath();
      if (path.includes(host) || (anchor && path.includes(anchor))) return;
      // While a popup picks rooms (vacuum), clicks on rooms of this plan keep it open.
      if (this._roomPicker && path.some((el) => el.classList && el.classList.contains('room') && el.dataset.roomId)) return;
      this.closePopup();
    };
    const place = () => {
      const sheet = window.innerWidth < 600 || !anchor;
      pop.classList.toggle('sheet', sheet);
      if (sheet) return;
      const p = placePopover(
        anchor.getBoundingClientRect(),
        { width: dialog.offsetWidth, height: dialog.offsetHeight },
        { width: window.innerWidth, height: window.innerHeight },
      );
      pop.classList.remove('top', 'bottom', 'left', 'right');
      pop.classList.add(p.side);
      pop.style.left = `${p.left}px`;
      pop.style.top = `${p.top}px`;
      pop.style.setProperty('--arrow', `${p.arrow}px`);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(place) : null;
    document.body.appendChild(host);
    place();
    if (ro) ro.observe(dialog);
    this._popup = { host, content, anchor, onKey, onDown, place, ro };
    return true;
  }

  // Rooms of the plan, for popups that work per room.
  get planRooms() {
    return (this._plan && this._plan.rooms) || [];
  }

  // Lets the open popup pick rooms by clicking them on the plan; `fn(roomId)` or null to stop.
  setRoomPicker(fn) {
    this._roomPicker = fn;
    const stage = this.shadowRoot.querySelector('.stage');
    if (stage) stage.classList.toggle('picking-rooms', !!fn);
  }

  highlightRooms(ids = []) {
    const set = new Set(ids);
    this.shadowRoot.querySelectorAll('path.room').forEach((p) => p.classList.toggle('vac-sel', set.has(p.dataset.roomId)));
  }

  closePopup() {
    const p = this._popup;
    if (!p) return;
    document.removeEventListener('keydown', p.onKey);
    document.removeEventListener('pointerdown', p.onDown, true);
    window.removeEventListener('resize', p.place);
    window.removeEventListener('scroll', p.place, true);
    if (p.ro) p.ro.disconnect();
    p.host.remove();
    this._popup = null;
    if (p.content && typeof p.content.onPopupClose === 'function') p.content.onPopupClose();
  }

  connectedCallback() {
    // Back on the page (dashboard view switch): the twin was released on disconnect.
    if (this._vb && this._config && this._viewState().mode === 'twin') this._applyView();
  }

  disconnectedCallback() {
    if (this._ro) this._ro.disconnect();
    this._disposeTwin();
    this.closePopup();
  }
}

if (!customElements.get('floorplan-card')) {
  console.info(`%c FLOORPLAN-CARD %c ${CARD_VERSION} `, 'background:#4fa3ff;color:#fff;font-weight:600', 'background:#232a33;color:#fff');
  customElements.define('floorplan-card', FloorplanCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'floorplan-card',
    name: 'Floorplan Card',
    description: 'Interaktywny plan mieszkania z klikalnymi encjami (Music Assistant, światła, …)',
  });
}
