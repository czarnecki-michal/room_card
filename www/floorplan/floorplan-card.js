// floorplan-card: interactive apartment plan for Home Assistant.
// Install: copy this folder to /config/www/floorplan and add
// /local/floorplan/floorplan-card.js as a "JavaScript module" dashboard resource.
import { renderPlanSvg, viewBox, toPercent, escapeHtml } from './plan-render.js';
import { moduleFor } from './modules/registry.js';
import { WALL_LEVELS, LEVEL_NAMES } from './plan3d.js';
import { CARD_VERSION } from './version.js';
import { badgeLabelSide } from './labels.js';
import { clusterPoints, ringPositions, ringRadius, springStep } from './cluster.js';
import { placePopover } from './popover.js';
import { roomAt, temperatureText, humidityText, linkObjectEntities, fixPoint } from './rooms.js';
import { loadModel, cachedModel, modelUrl, configModel, withRoomNames } from './model-loader.js';
import { daylightFromSun, sunSteps } from './daylight.js';
import { live, waiting } from './live.js';
import './press.js';
import { miniPlayerRows } from './mini-player.js';
import './modules/speaker.js';
import './media-card.js';
import './home/index.js';
import { lightModule } from './modules/light.js';
import { defaultModule } from './modules/default.js';
import './modules/vacuum.js';
import './modules/climate.js';
import './modules/air.js';
import './modules/appliance.js';
import './modules/camera.js';
import { followLook } from './look.js';
import { PLAN_PIGMENT } from './pigment.js';

const HOLD_MS = 500;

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
  /* Controls over the plan follow the dashboard's theme. */
  .stage { --fp-solid: var(--card-background-color, #1b2027); --fp-text: var(--primary-text-color, #e6e9ee);
           --fp-chip: color-mix(in srgb, var(--fp-solid) 92%, transparent); --fp-line: color-mix(in srgb, var(--fp-text) 12%, transparent);
           --fp-on-accent: var(--text-primary-color, #fff);
           --fp-day: color-mix(in srgb, var(--fp-solid) 90%, var(--primary-color, #4fa3ff)); }
  .stage.istwin .badge:not(.active) { background: var(--fp-chip); color: var(--fp-text); border-color: var(--fp-line); box-shadow:0 2px 8px rgba(0,0,0,.2); }
  .stage.istwin .badge .lbl { background: var(--fp-chip); color: var(--fp-text); }
  .badge { position:absolute; transform:translate(-50%,-50%); width:38px; height:38px; border-radius:50%;
           border:1px solid rgba(255,255,255,.14); background:rgba(32,39,48,.88); color:#aab4c0; padding:0;
           display:flex; align-items:center; justify-content:center; cursor:pointer;
           box-shadow:0 2px 8px rgba(0,0,0,.45); backdrop-filter: blur(4px); -webkit-tap-highlight-color: transparent;
           transition: background .2s ease, color .2s ease, transform .15s ease; touch-action: manipulation; }
  .badge:hover { transform:translate(-50%,-50%) scale(1.08); }
  .badge ha-icon { --mdc-icon-size:20px; pointer-events:none; }
  .badge.active { background: var(--primary-color, #4fa3ff); color:var(--home-on-accent, #fff); border-color: transparent; }
  .badge.active.colored { background: var(--on-color); color:#1b2027; box-shadow: 0 2px 8px rgba(0,0,0,.3); }
  .badge.wait ha-icon { animation: fp-wait 1.1s ease-in-out .5s infinite alternate; } /* sent, not confirmed yet */
  @keyframes fp-wait { to { opacity:.4; } }
  .badge .hit { position:absolute; inset:-3px; border-radius:50%; } /* 44 px to touch */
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
  /* Room tags in 3D: small, see-through, readings on the same line ("Sypialnia 21,6° 41%"). */
  .rlabel .t { margin-left:5px; font-weight:600; }
  .rlabel .t:empty { display:none; }
  .room-temp { fill:#ffcf9a; font-weight:600; white-space:pre; text-anchor:middle; dominant-baseline:middle; pointer-events:none; }
  /* 3D: the whole flat shows rooms (name, temperature); a tapped room zooms in and shows its devices. */
  /* Rooms you are not in (all of them on the whole flat): only devices that are on, as small icons
     without labels. The room you flew into shows every device at full size. */
  .stage.istwin .gplate { display:none; }
  /* While the 3D home is being built and the camera flies in, the icons and readings wait, then fade in. */
  .stage.istwin .scene > .badge { transition: opacity .5s ease, background .2s ease, color .2s ease, transform .15s ease; }
  .stage.istwin.twin-wait .scene > .badge, .stage.istwin.twin-wait .rlabel { opacity:0; pointer-events:none; }
  .stage.istwin:not(.focused) .scene > .badge:not(.active), .stage.istwin.focused .scene > .badge.out:not(.active) { display:none; }
  .stage.istwin:not(.focused) .scene > .badge, .stage.istwin.focused .scene > .badge.out { transform: translate(-50%,-50%) scale(.75); }
  .stage.istwin:not(.focused) .scene > .badge .hit, .stage.istwin.focused .scene > .badge.out .hit { inset:-10px; }
  /* Picking lights: every light at full size, nothing else. */
  .stage.istwin.selecting .scene > .badge:not(.light) { display:none; }
  .stage.istwin.selecting .scene > .badge.light:not(.behind) { display:flex; transform: translate(-50%,-50%); }
  .stage.istwin:not(.focused) .scene > .badge:hover, .stage.istwin.focused .scene > .badge.out:hover { transform: translate(-50%,-50%) scale(.8); }
  .stage.istwin:not(.focused) .scene > .badge .lbl, .stage.istwin.focused .scene > .badge.out .lbl { display:none; }
  .stage.istwin .rlabel { display:block; position:absolute; transform:translate(-50%,-100%); pointer-events:auto; cursor:pointer;
                          padding:2px 8px; border-radius:9px; background: var(--fp-chip); color: var(--fp-text);
                          border:1px solid var(--fp-line); font-family:inherit; font-size:13px; font-weight:600; line-height:1.45; white-space:nowrap; transition: opacity .2s; }
  @container (max-width: 520px) { .stage.istwin .rlabel { font-size:12px; padding:1px 6px; } }
  /* A device in the room does not answer. */
  .rlabel .w { display:none; color: color-mix(in srgb, #d98a2b 75%, var(--fp-text)); --mdc-icon-size:14px; vertical-align:-2px; }
  .rlabel.warn .w { display:inline-flex; }
  .rlabel.warn .t:not(:empty) + .w { margin-left:4px; }
  .stage.istwin .rlabel.behind { display:none; }
  /* 3D: no room names (rooms are plain to see), only the readings ("21,6° 41%"); a hint says
     rooms can be tapped. A room without sensors has no tag. */
  .stage.istwin .rlabel .n { display:none; }
  .stage.istwin .rlabel .t { margin-left:0; }
  .stage.istwin .rlabel.empty { display:none; }
  .room-hint { display:none; position:absolute; left:50%; bottom:14px; transform:translateX(-50%); z-index:2; pointer-events:none;
               padding:7px 14px; border-radius:999px; background: var(--fp-chip); color: var(--fp-text); white-space:nowrap; border:1px solid var(--fp-line);
               font-size:13px; font-weight:500; transition: opacity .6s ease, transform .6s ease; }
  .stage.istwin .room-hint { display:block; }
  .stage.selecting .room-hint { display:none; }
  .room-hint.gone { opacity:0; transform: translate(-50%, 8px); }
  /* A tag that would cover a bigger room's tag gives way (the room stays tappable on its floor). */
  .stage.istwin .rlabel.crowded { visibility:hidden; }
  .badge.anim-spin ha-icon { animation: fp-spin 1.4s linear infinite; }
  /* Air conditioner at work: waves of air blowing down from the icon, in the colour of what it does. */
  .badge.anim-ac::before, .badge.anim-ac::after { content:''; position:absolute; left:50%; top:calc(100% - 6px); width:24px; height:9px;
                margin-left:-12px; border:2px solid transparent; border-bottom-color: var(--on-color, #38bdf8);
                border-radius:0 0 50% 50% / 0 0 100% 100%; opacity:0; pointer-events:none; animation: fp-breeze 1.8s ease-out infinite; }
  .badge.anim-ac::after { animation-delay:.9s; }
  @keyframes fp-breeze { 0% { transform: translateY(-4px) scaleX(.55); opacity:0; } 25% { opacity:.95; }
                         100% { transform: translateY(11px) scaleX(1.35); opacity:0; } }
  @media (prefers-reduced-motion: reduce) { .badge.anim-ac::before, .badge.anim-ac::after { animation:none; } }
  .badge.anim-clean ha-icon { animation: fp-wiggle 1.1s ease-in-out infinite; }
  .badge.anim-clean::before { content:''; position:absolute; inset:-6px; border-radius:50%;
                border:2px dashed var(--primary-color, #4fa3ff); animation: fp-spin 4s linear infinite; }
  @keyframes fp-spin { to { transform: rotate(360deg); } }
  @keyframes fp-wiggle { 0%,100% { transform: rotate(-10deg); } 50% { transform: rotate(10deg); } }
  .badge.selected { outline:3px solid var(--home-accent, var(--primary-color, #4fa3ff)); outline-offset:2px; }
  .gplate { position:absolute; transform:translate(-50%,-50%); pointer-events:none; z-index:1; }
  .gplate svg.goo { position:absolute; left:0; top:0; overflow:visible; }
  svg.goo g { fill: #3a4657; transition: fill .3s ease; }
  svg.goo g.active { fill: var(--primary-color, #4fa3ff); }
  .gplate > .badge, .gplate > .badge:hover {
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
  .sel-toggle { width:36px; height:36px; border-radius:10px; cursor:pointer;
                border:1px solid rgba(255,255,255,.14); background:rgba(32,39,48,.88); color:#aab4c0;
                display:flex; align-items:center; justify-content:center; --mdc-icon-size:20px; }
  .stage.selecting .sel-toggle { background: var(--primary-color, #4fa3ff); color:var(--home-on-accent, #fff); }
  .stage.istwin .sel-toggle { display:none; } /* 3D: in the menu */
  .selbar { position:absolute; left:8px; right:8px; bottom:8px; display:none; align-items:center; gap:6px; flex-wrap:wrap;
            padding:8px 10px; border-radius:14px; background: var(--fp-chip); box-shadow:0 6px 20px rgba(0,0,0,.2); z-index:2;
            color: var(--fp-text); border:1px solid var(--fp-line); font-size:.85rem; }
  .stage.selecting .selbar { display:flex; }
  .selbar .cnt { flex:1; min-width:100px; }
  .selbar button { font:inherit; font-size:.8rem; color:inherit; border:0; border-radius:12px; padding:0 12px; min-height:40px; cursor:pointer;
  .selbar button:disabled { opacity:.4; }
                   background: color-mix(in srgb, var(--fp-text) 10%, transparent); }
  .selbar button.primary { background: var(--primary-color, #4fa3ff); color:var(--home-on-accent, #fff); }
  .badge.unavailable { opacity:.45; filter:grayscale(1); }
  .badge.muted { opacity:.6; box-shadow: inset 0 0 0 2px rgba(255,107,107,.7); }
  .badge.pulse::after { content:''; position:absolute; inset:-1px; border-radius:50%;
                        border:2px solid var(--primary-color, #4fa3ff); animation: fp-pulse 1.8s ease-out infinite; }
  @keyframes fp-pulse { from { transform:scale(1); opacity:.9; } to { transform:scale(1.9); opacity:0; } }
  .scene { position:relative; width:100%; }
  /* One toolbar row that wraps on a narrow card: view controls left, full screen / selection right. */
  .stage { container-type:inline-size; }
  .topbar { position:absolute; top:8px; left:8px; right:8px; display:flex; align-items:flex-start; gap:6px; z-index:2;
            pointer-events:none; }
  .topbar button { pointer-events:auto; }
  .view-ctl { display:flex; flex-wrap:wrap; gap:6px; flex:1 1 auto; min-width:0; align-items:center; }
  .ctl-right { display:flex; gap:6px; flex:none; margin-left:auto; }
  .topbar .tb { min-width:44px; height:44px; padding:0; border-radius:14px; cursor:pointer; box-sizing:border-box;
                display:inline-flex; align-items:center; justify-content:center; --mdc-icon-size:22px;
                font:inherit; font-size:14px; font-weight:600; color: var(--fp-text); background: var(--fp-chip); border:1px solid var(--fp-line); }
  .topbar .tb ha-icon { display:inline-flex; }
  .topbar .v-back { padding:0 14px 0 10px; gap:8px; max-width:100%; }
  .stage:not(.istwin) .topbar .v-back, .stage:not(.focused):not(.moved) .topbar .v-back { display:none; }
  .v-back .vt { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .v-back .vr { font-weight:500; opacity:.75; white-space:nowrap; }
  /* What is used now and then: walls, turning, picking lights. */
  .stage:not(.istwin) .v-more { display:none; }
  .v-menu { position:absolute; top:52px; right:0; width:min(264px, 100%); box-sizing:border-box; padding:12px; border-radius:18px; display:none;
            flex-direction:column; gap:10px; pointer-events:auto; color: var(--fp-text); background: var(--fp-solid); border:1px solid var(--fp-line);
            box-shadow:0 10px 30px rgba(20,25,50,.18); font-size:14px; }
  .stage.istwin .v-menu.open { display:flex; }
  .v-menu .mh { font-size:12px; font-weight:600; opacity:.7; margin-bottom:-4px; }
  .v-menu .seg { display:flex; gap:4px; }
  .v-menu button { flex:1 1 0; min-width:0; min-height:44px; padding:0 8px; border:0; border-radius:12px; cursor:pointer; font:inherit; font-size:13px; font-weight:600;
                   color: var(--fp-text); background: color-mix(in srgb, var(--fp-text) 8%, transparent);
                   display:flex; align-items:center; justify-content:center; gap:6px; --mdc-icon-size:18px; }
  .v-menu button.on { background: var(--primary-color, #4fa3ff); color: var(--fp-on-accent); }
  /* Digital twin: the three.js canvas under the badges, which follow the projected points. */
  .twin-host { display:none; }
  .stage.istwin { aspect-ratio: var(--ar); overflow:hidden; touch-action:none;
                  background: var(--fp-day); transition: background-color .6s ease; }
  .stage.istwin.night { background:#1c2130; }
  @media (max-width: 600px) { .stage.istwin { aspect-ratio: 0.95; } }
  .stage.istwin .twin-host { display:block; position:absolute; inset:0; }
  .twin-host canvas { display:block; width:100%; height:100%; cursor:grab; }
  .twin-host canvas:active { cursor:grabbing; }
  .stage.istwin .scene { position:absolute; inset:0; pointer-events:none; }
  .stage.istwin .scene > svg { display:none; }
  .stage.istwin .scene > .badge { pointer-events:auto; }
  .stage.istwin .badge.behind { display:none; }
  .twin-status { position:absolute; left:50%; bottom:12px; transform:translateX(-50%); padding:6px 14px; border-radius:14px; max-width:88%; box-sizing:border-box;
                 background: var(--fp-chip); color: var(--fp-text); border:1px solid var(--fp-line); font-size:13px; font-weight:500; text-align:center; pointer-events:none; }
  .twin-status:empty { display:none; }
  .retry { display:block; margin:8px auto 4px; min-height:44px; padding:0 18px; border:0; border-radius:14px; cursor:pointer; pointer-events:auto;
           font:inherit; font-weight:600; background: var(--primary-color, #4fa3ff); color: var(--text-primary-color, #fff); }
  .view-ctl .pv-note { font-size:12px; color: var(--fp-text); padding:4px 8px; border-radius:8px; background: var(--fp-chip); }
  /* Full screen: the card fills the screen (native fullscreen where the browser allows it). */
  /* Full screen: the card moves into a modal <dialog> (the browser's top layer, above everything
     Home Assistant draws); its popups open inside it. */
  .fs-dialog { padding:0; border:0; margin:0; width:100vw; height:100vh; height:100dvh; max-width:100vw; max-height:100vh;
               max-height:100dvh; background: var(--ha-card-background, #1b2027); color:inherit; overflow:hidden; }
  .fs-dialog::backdrop { background:#000; }
  /* Phones: keep clear of the status bar, notch and home bar (the app's own insets where it sets them),
     and on touch screens leave a finger's room at the top even when the system reports no inset. */
  .fs-dialog { box-sizing:border-box;
    padding: max(env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px))
             max(env(safe-area-inset-right, 0px), var(--safe-area-inset-right, 0px))
             max(env(safe-area-inset-bottom, 0px), var(--safe-area-inset-bottom, 0px))
             max(env(safe-area-inset-left, 0px), var(--safe-area-inset-left, 0px)); }
  @media (pointer: coarse) {
    .fs-dialog { padding-top: max(28px, env(safe-area-inset-top, 0px), var(--safe-area-inset-top, 0px)); }
  }
  /* A phone: the 3D card takes the screen's height under Home Assistant's header (mini player included). */
  @media (max-width: 600px) {
    ha-card.tall:not(.fs) { display:flex; flex-direction:column;
      height: calc(100vh - var(--header-height, 56px) - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 16px - var(--home-dock-space, 0px));
      height: calc(100dvh - var(--header-height, 56px) - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px) - 16px - var(--home-dock-space, 0px)); }
    ha-card.tall:not(.fs) .stage.istwin { flex:1; min-height:0; aspect-ratio:auto; }
  }
  /* A computer: the 2D plan is never taller than the screen either; narrower, centred. */
  @media (min-width: 601px) {
    ha-card:not(.fs) .stage:not(.istwin) > .scene {
      max-width: calc((100vh - var(--header-height, 56px) - 24px) * var(--plan-ar, 10));
      max-width: calc((100dvh - var(--header-height, 56px) - 24px) * var(--plan-ar, 10)); margin: 0 auto; }
  }
  /* A computer: the 3D view never grows taller than the screen (a wide panel view would need scrolling). */
  @media (min-width: 601px) {
    ha-card.tall:not(.fs) .stage.istwin {
      max-height: calc(100vh - var(--header-height, 56px) - 24px - var(--fp-mini, 0px) - var(--home-dock-space, 0px));
      max-height: calc(100dvh - var(--header-height, 56px) - 24px - var(--fp-mini, 0px) - var(--home-dock-space, 0px)); }
  }
  ha-card.fs { height:100%; border-radius:0; display:flex; flex-direction:column; margin:0; }
  ha-card.fs .stage { flex:1; min-height:0; aspect-ratio:auto; overflow:hidden; container-type:size; }
  ha-card.fs .stage:not(.istwin) .scene { position:absolute; left:50%; top:50%; transform:translate(-50%,-50%);
                                          width:min(100cqw, calc(100cqh * var(--plan-ar, 1))); }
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
  .mini button.pp { background: var(--primary-color, #4fa3ff); color:var(--home-on-accent, #fff); }
  .error { padding:16px; color: var(--error-color, #ff6b6b); }
  .loading { padding:40px 16px; text-align:center; color: var(--secondary-text-color, #9aa4b1); font-size:.9rem; }
  .debug { position:absolute; left:8px; bottom:8px; padding:4px 10px; border-radius:8px; font:12px monospace;
           background:rgba(0,0,0,.7); color:#ffd166; pointer-events:none; }
` + PLAN_PIGMENT;

const POPUP_STYLE = `
  .fp-pop { position:fixed; z-index:9999; left:0; top:0; animation: fp-pop .14s ease-out; }
  /* The dashboard card's own colours (copied from the plan: this sits in the page's body). */
  .fp-dialog { position:relative; box-sizing:border-box; width:min(340px, calc(100vw - 16px));
               max-height:min(72vh, 520px); overflow:auto; padding:14px; border-radius:20px;
               color: var(--primary-text-color, #e6e9ee); background: var(--card-background-color, #1b2027);
               border:1px solid color-mix(in srgb, var(--primary-text-color, #e6e9ee) 10%, transparent);
               box-shadow: 0 18px 50px rgba(15,20,45,.28); overscroll-behavior: contain; }
  .fp-dialog.wide { width:min(600px, calc(100vw - 16px)); max-height:min(88vh, 640px); }
  .fp-arrow { position:absolute; width:14px; height:14px; background: var(--card-background-color, #1b2027);
              border:1px solid color-mix(in srgb, var(--primary-text-color, #e6e9ee) 10%, transparent); transform: rotate(45deg); }
  .fp-pop.top .fp-arrow { bottom:-7px; left: calc(var(--arrow) - 7px); border-top:0; border-left:0; }
  .fp-pop.bottom .fp-arrow { top:-7px; left: calc(var(--arrow) - 7px); border-bottom:0; border-right:0; }
  .fp-pop.right .fp-arrow { left:-7px; top: calc(var(--arrow) - 7px); border-top:0; border-right:0; }
  .fp-pop.left .fp-arrow { right:-7px; top: calc(var(--arrow) - 7px); border-bottom:0; border-left:0; }
  .fp-pop.top .fp-arrow, .fp-pop.bottom .fp-arrow, .fp-pop.left .fp-arrow, .fp-pop.right .fp-arrow { z-index:1; }
  .fp-close { position:absolute; top:6px; right:6px; width:40px; height:40px; border-radius:50%; border:0; z-index:2;
              background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 7%, transparent); color: var(--primary-text-color, #e6e9ee); cursor:pointer;
              display:flex; align-items:center; justify-content:center; --mdc-icon-size:18px; }
  .fp-pop.sheet { left:0 !important; right:0; top:auto !important; bottom:0; animation: fp-sheet .2s ease-out; }
  .fp-pop.sheet .fp-dialog { width:100vw; max-height:60vh; border-radius:20px 20px 0 0; padding:16px 16px calc(20px + env(safe-area-inset-bottom, 0px)); }
  .fp-pop.sheet .fp-arrow { display:none; }
  .fp-pop.sheet .fp-dialog::before { content:''; display:block; width:40px; height:4px; border-radius:2px;
              background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 22%, transparent); margin:-6px auto 10px; }
  @keyframes fp-pop { from { opacity:0; transform: scale(.96); } }
  @keyframes fp-sheet { from { transform: translateY(100%); } }
`;

// 3D scenes kept for the page's lifetime, by model URL. Home Assistant (the mobile app above all)
// often re-creates the card, e.g. when it comes back from the background: a new card takes the
// built scene over instead of loading every furniture model again. Unused scenes go after 10 min.
const TWINS = new Map();
const TWIN_KEEP_MS = 10 * 60 * 1000;
let twinScriptFails = 0;

function dropTwin(t) {
  t.gone = true;
  clearTimeout(t.releaseTimer);
  if (TWINS.get(t.url) === t) TWINS.delete(t.url);
  if (t.api) t.api.dispose();
  t.host.remove();
  t.status.remove();
}

// The click that follows this press goes nowhere.
function swallowClick() {
  const stop = (e) => { if (e.detail !== 0) { e.preventDefault(); e.stopImmediatePropagation(); } done(); };
  const done = () => {
    window.removeEventListener('click', stop, true);
    window.removeEventListener('pointerdown', done, true);
  };
  window.addEventListener('click', stop, true);
  setTimeout(() => window.addEventListener('pointerdown', done, true)); // the next press is a new one
}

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
    return { mode: '2d', entities: [] };
  }

  setConfig(config) {
    if (!config) throw new Error('floorplan-card: brak konfiguracji');
    if (!Array.isArray(config.entities === undefined ? [] : config.entities)) throw new Error('floorplan-card: "entities" musi być listą');
    const entities = (config.entities || []).map(fixPoint);
    if (Array.isArray(config.objects)) config = { ...config, objects: config.objects.map(fixPoint) };
    entities.forEach((e, i) => {
      if (!e || !e.entity || typeof e.x !== 'number' || typeof e.y !== 'number') {
        throw new Error(`floorplan-card: encja #${i + 1} wymaga pól "entity", "x" i "y"`);
      }
    });
    const prev = this._config;
    // Entities linked to 3D objects stand on their object.
    this._config = { ...config, entities: linkObjectEntities(entities, config.objects) };
    this.maEntryId = config.ma_config_entry_id || null;
    const source = this._sourceKey(config);
    if (this._basePlan && prev && source === this._sourceKey(prev)) {
      // Same file: only names, entities or options changed.
      this._plan = withRoomNames(this._basePlan, this._config);
      this._render();
      return;
    }
    this._plan = null;
    this._basePlan = null;
    this._load();
  }

  // What the plan comes from: the Sweet Home file (model), or an older plan_data / plan.json.
  _sourceKey(config) {
    const model = configModel(config);
    if (model) return `model:${modelUrl(model)}`;
    return config.plan_data || config.plan || null;
  }

  set hass(hass) {
    followLook(this, hass);
    const prev = this._hass;
    this._hass = live(hass, this);
    hass = this._hass;
    if (this._popup) this._popup.content.hass = hass;
    // Home Assistant hands over a new hass on every state change in the house. Redraw only
    // when something this card shows changed (state objects are replaced only when they change).
    if (prev && this._watched && this._watched.every((id) => prev.states[id] === hass.states[id])) return;
    this._updateBadges();
  }

  // Entities whose state the card shows.
  _watchList() {
    const c = this._config;
    const ids = new Set(['sun.sun']);
    for (const e of c.entities) {
      ids.add(e.entity);
      if (e.power_entity) ids.add(e.power_entity);
      for (const r of [].concat(e.related || [])) if (typeof r === 'string') ids.add(r);
    }
    for (const id of Object.values(c.room_temperatures || {})) ids.add(id);
    for (const id of Object.values(c.room_humidities || {})) ids.add(id);
    // Speakers grouped with ours show in the mini player.
    for (const id of [...ids]) {
      const st = this._hass && this._hass.states[id];
      for (const m of (st && st.attributes && st.attributes.group_members) || []) ids.add(m);
    }
    return [...ids];
  }

  _state(id) {
    return this._hass && this._hass.states[id];
  }

  get hass() {
    return this._hass;
  }

  getCardSize() {
    return 6;
  }

  async _load() {
    const config = this._config;
    const key = this._sourceKey(config);
    this.shadowRoot.innerHTML = `<style>${CARD_STYLE}</style><ha-card><div class="stage"></div><div class="mini"></div></ha-card>`;
    this._miniKey = null;
    const card = this.shadowRoot.querySelector('ha-card');
    if (this._fs) {
      // The view is rebuilt from scratch: leave full screen with it.
      this._fs = false;
      this._fsDialog = null;
      if (this._fsNative && document.fullscreenElement) document.exitFullscreen().catch(() => {});
      this._fsNative = false;
    }
    const fail = (msg) => {
      if (this._sourceKey(this._config) !== key) return;
      this._loadFailed = true;
      card.innerHTML = `<div class="error">${escapeHtml(msg)}<button class="retry">Spróbuj ponownie</button></div>`;
      card.querySelector('.retry').addEventListener('click', () => this._load());
    };
    this._loadFailed = false;
    let base = null;
    const model = configModel(config);
    if (model) {
      const stage = card.querySelector('.stage');
      // Show what the browser already knows at once; check the file in the background.
      const quick = cachedModel(model);
      if (quick) {
        this._model = quick;
        this._basePlan = quick.plan;
        this._plan = withRoomNames(quick.plan, this._config);
        this._render();
        loadModel(model).then((m) => {
          if (this._sourceKey(this._config) !== key) return;
          const changed = m.sig !== quick.sig;
          this._model = m;
          if (changed) {
            this._disposeTwin();
            this._basePlan = m.plan;
            this._plan = withRoomNames(m.plan, this._config);
            this._render();
          }
        }).catch((err) => console.warn('floorplan-card: model check failed', err));
        return;
      }
      stage.innerHTML = '<div class="loading">Wczytywanie modelu Sweet Home…</div>';
      try {
        this._model = await loadModel(model, {
          onProgress: (i, n) => { stage.firstChild.textContent = `Pierwsze wczytanie modelu: meble ${i}/${n}…`; },
        });
      } catch (err) {
        fail(err.message);
        return;
      }
      base = this._model.plan;
    } else if (config.plan_data) {
      this._model = null;
      base = config.plan_data;
    } else if (config.plan) {
      this._model = null;
      try {
        const res = await fetch(config.plan, { cache: 'no-cache' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        base = await res.json();
      } catch (err) {
        fail(`Nie udało się wczytać planu: ${config.plan} (${err.message})`);
        return;
      }
    } else {
      card.innerHTML = '<div class="empty">Podaj w edytorze karty plik modelu Sweet Home 3D (.sh3d).</div>';
      return;
    }
    if (config.mode === '3d' && !model) {
      card.innerHTML = '<div class="empty">Karta 3D potrzebuje pliku modelu Sweet Home 3D (.sh3d): podaj go w edytorze karty.</div>';
      return;
    }
    if (this._sourceKey(this._config) !== key) return; // config changed meanwhile
    this._basePlan = base;
    this._plan = withRoomNames(base, this._config);
    this._render();
  }

  _render() {
    const stage = this.shadowRoot.querySelector('.stage');
    this._clearGroups();
    this._twinShown = false;
    if (this._twin && (!this._model || this._twin.url !== this._model.url)) this._disposeTwin();
    this._vb = null;
    this._groupKey = null;
    const glows = this._config.entities
      .filter((c) => typeof moduleFor(c).glow === 'function')
      .map((c) => ({ id: c.entity, x: c.x, y: c.y }));
    stage.innerHTML = `<div class="scene">${renderPlanSvg(this._furniturePlan(), { glows, furniture: this._config.furniture !== false })}</div>`;
    const scene = stage.querySelector('.scene');
    this._drawObjects(stage.querySelector('svg.plan'));
    this._glows = [...stage.querySelectorAll('circle.glow')].map((circle) => {
      const grad = stage.querySelector(circle.getAttribute('fill').replace(/^url\((.*)\)$/, '$1'));
      const conf = this._config.entities.find((c) => c.entity === circle.dataset.entity);
      return { circle, conf, stops: grad ? [...grad.querySelectorAll('stop')] : [], entity: circle.dataset.entity };
    });
    const vb = viewBox(this._plan);
    // Room names in 3D: tags over the model (the flat SVG text is for 2D).
    for (const lbl of stage.querySelectorAll('svg .room-label')) {
      const tag = document.createElement('div');
      tag.className = 'rlabel empty';
      this._roomAreas = null;
      tag.dataset.roomId = lbl.dataset.roomId;
      const room = this._plan.rooms.find((r) => r.id === lbl.dataset.roomId);
      tag.innerHTML = '<span class="n"></span><span class="t"></span><span class="w" title="Urządzenie nie odpowiada"><ha-icon icon="mdi:alert-circle-outline"></ha-icon></span>';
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
      btn.innerHTML = '<ha-icon></ha-icon><i class="hit"></i>';
      btn.classList.toggle('light', moduleFor(conf) === lightModule);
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
      // 3D: a room tag flies into the room (taps on the model itself come through onPick).
      if (this._viewState().mode === '3d' && room && room.classList.contains('rlabel')) this._focusRoom(room.dataset.roomId);
    });
    this._selected = this._selected || new Set();
    this._bindSelection(stage);
    if (this._focus && !this._plan.rooms.some((r) => r.id === this._focus)) this._focus = null;
    this._setupView(stage, vb);
    this._updateBadges();
  }

  // ---- views: the 2D plan and the 3D twin ----

  _viewState() {
    if (!this._view) {
      let saved = {};
      try { saved = JSON.parse(localStorage.getItem('floorplan-card-view') || '{}'); } catch (e) { saved = {}; }
      const c = this._config;
      const mode = saved.mode || c.view;
      this._view = {
        mode: mode === '3d' || mode === 'twin' ? '3d' : '2d',
        level: saved.level || (WALL_LEVELS[c.walls] ? c.walls : 'medium'),
      };
    }
    const kind = this._cardMode();
    if (kind !== 'both') this._view.mode = kind; // a 2D card or a 3D card
    if (this._view.mode === '3d' && (!this._model || this._inPreview())) this._view.mode = '2d';
    return this._view;
  }

  // The card's preview in Home Assistant's card editor. It shows the 2D plan only: the dashboard card
  // behind the dialog keeps its 3D scene, and a phone runs out of graphics memory with two of them
  // (each move of an icon in the editor would also rebuild the preview's lights and shadows).
  _inPreview() {
    if (this.preview === true) return true;
    if (this._previewChecked !== undefined && this.isConnected) return this._previewChecked;
    let n = this;
    let found = false;
    for (let i = 0; i < 60 && n; i++) {
      if (/^hui-(dialog-edit-card|card-preview|section-preview|dialog-create-card|card-picker)$/.test(n.localName || '')) {
        found = true;
        break;
      }
      n = n.parentNode || n.host;
    }
    if (this.isConnected) this._previewChecked = found;
    return found;
  }

  // What this card shows: '2d', '3d', or 'both' (older configs: a 2D/3D switch).
  _cardMode() {
    const m = this._config && this._config.mode;
    return m === '2d' || m === '3d' ? m : 'both';
  }

  _saveView() {
    try { localStorage.setItem('floorplan-card-view', JSON.stringify(this._view)); } catch (e) { /* private mode */ }
  }

  _setupView(stage, vb) {
    this._vb = vb;
    // The 3D view gets at least a 5:4 frame.
    stage.style.setProperty('--ar', `${Math.max(vb.w / vb.h, 1.25).toFixed(3)}`);
    stage.style.setProperty('--plan-ar', `${(vb.w / vb.h).toFixed(3)}`);
    stage.style.setProperty('--plan-ar', `${(vb.w / vb.h).toFixed(4)}`);
    const topbar = document.createElement('div');
    topbar.className = 'topbar';
    const right = document.createElement('div');
    right.className = 'ctl-right';
    const fsBtn = document.createElement('button');
    fsBtn.className = 'tb fs-btn';
    fsBtn.addEventListener('click', () => this._setFullscreen(!this._fs));
    right.appendChild(fsBtn);
    const sel = stage.querySelector('.sel-toggle');
    if (sel) {
      sel.classList.add('tb');
      right.appendChild(sel);
    }
    const ctl = document.createElement('div');
    ctl.className = 'view-ctl';
    // 3D is the twin built from the Sweet Home file; without the file there is only the plan.
    const kind = this._cardMode();
    const has3d = !!this._model && kind !== '2d' && !this._inPreview();
    ctl.innerHTML = has3d ? `${kind === 'both' ? '<button class="tb v-mode" title="Widok 2D / 3D"></button>' : ''}
        <button class="tb v-back" title="Pokaż całe mieszkanie"><ha-icon icon="mdi:arrow-left"></ha-icon><span class="vt"></span><span class="vr"></span></button>`
      : this._model && kind !== '2d' ? '<span class="pv-note">Podgląd 2D · model 3D zobaczysz na pulpicie</span>' : '';
    if (has3d) {
      const more = document.createElement('button');
      more.className = 'tb v-more';
      more.title = 'Więcej';
      more.setAttribute('aria-label', 'Więcej');
      more.setAttribute('aria-expanded', 'false');
      more.innerHTML = '<ha-icon icon="mdi:dots-horizontal"></ha-icon>';
      right.appendChild(more);
      const menu = document.createElement('div');
      menu.className = 'v-menu';
      menu.innerHTML = `<div class="mh">Ściany</div>
        <div class="seg">${Object.keys(WALL_LEVELS).map((l) => `<button class="v-level" data-level="${l}">${LEVEL_NAMES[l]}</button>`).join('')}</div>
        <div class="mh">Obrót</div>
        <div class="seg"><button class="v-rot" data-dir="-1"><ha-icon icon="mdi:rotate-left"></ha-icon>W lewo</button><button class="v-rot" data-dir="1"><ha-icon icon="mdi:rotate-right"></ha-icon>W prawo</button></div>
        ${this._lightIds().length > 1 ? '<button class="m-select"><ha-icon icon="mdi:checkbox-multiple-marked-outline"></ha-icon>Zaznacz kilka świateł</button>' : ''}`;
      topbar.appendChild(menu);
      const open = (on) => {
        menu.classList.toggle('open', on);
        more.setAttribute('aria-expanded', String(on));
      };
      more.addEventListener('click', () => open(!menu.classList.contains('open')));
      stage.addEventListener('pointerdown', (e) => { if (!e.composedPath().some((n) => n === menu || n === more)) open(false); });
      const pick = menu.querySelector('.m-select');
      if (pick) pick.addEventListener('click', () => { open(false); this._setSelecting(true); });
    }
    topbar.append(ctl, right);
    stage.appendChild(topbar);
    this._syncFullscreenButton();
    if (has3d) {
      if (kind === 'both') ctl.querySelector('.v-mode').addEventListener('click', () => {
        const v = this._viewState();
        v.mode = v.mode === '2d' ? '3d' : '2d';
        this._saveView();
        this._applyView();
      });
      ctl.querySelector('.v-back').addEventListener('click', () => this._goHome());
      topbar.querySelectorAll('.v-level').forEach((b) => b.addEventListener('click', () => {
        this._viewState().level = b.dataset.level;
        this._saveView();
        if (this._twin && this._twin.api) this._twin.api.setLevel(b.dataset.level);
        this._applyView();
      }));
      topbar.querySelectorAll('.v-rot').forEach((b) => b.addEventListener('click', () => {
        if (this._twin && this._twin.api) this._twin.api.rotate(Number(b.dataset.dir) * 45);
      }));
    }
    if (this._ro) this._ro.disconnect();
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => {
        if (this._viewState().mode === '3d') {
          if (this._twin && this._twin.api) this._twin.api.resize();
        } else this._layoutGroups();
        this._updateBadges();
      });
      this._ro.observe(stage);
    }
    this._applyView();
  }

  _applyView() {
    const stage = this.shadowRoot.querySelector('.stage');
    if (!stage || !this._vb) return;
    const v = this._viewState();
    const is3d = v.mode === '3d';
    stage.classList.toggle('istwin', is3d);
    const haCard = this.shadowRoot.querySelector('ha-card');
    if (haCard) haCard.classList.toggle('tall', is3d && this._config.full_height !== false && !this._inPreview());
    // Icons wait until the home stands and the camera has flown in.
    const t = this._twin;
    stage.classList.toggle('twin-wait', is3d && !(t && t.api && t.api.shown && t.api.shown()));
    stage.classList.toggle('focused', !!this._focus && is3d);
    for (const { btn } of this._badges.values()) btn.classList.toggle('out', btn.dataset.room !== (this._focus || ''));
    const ctl = stage.querySelector('.view-ctl');
    const modeBtn = ctl && ctl.querySelector('.v-mode');
    if (modeBtn) modeBtn.textContent = is3d ? '2D' : '3D';
    stage.querySelectorAll('.v-level').forEach((b) => b.classList.toggle('on', b.dataset.level === v.level));
    this._updateBack();
    this._layoutGroups();
    if (is3d) {
      const entering = !this._twinShown;
      this._showTwin(stage);
      if (entering && !this._focus && this._twin && this._twin.loaded) this._showRoomHint(stage);
    } else if (this._twinShown) this._hideTwin();
  }

  // A short hint when the whole flat appears in 3D: tap a room to see its devices.
  _showRoomHint(stage, text = 'Dotknij pokoju, żeby zobaczyć urządzenia') {
    let hint = stage.querySelector('.room-hint');
    if (!hint) {
      hint = document.createElement('div');
      hint.className = 'room-hint';
      stage.appendChild(hint);
    }
    hint.textContent = text;
    hint.classList.remove('gone');
    clearTimeout(this._hintTimer);
    this._hintTimer = setTimeout(() => hint.classList.add('gone'), 3500);
  }

  // The way back: from a room (its name and readings on the button), or after moving the camera.
  _goHome() {
    const t = this._twin;
    if (t) t.moved = false;
    if (this._focus) this._focusRoom(null);
    else {
      if (t && t.api) t.api.focusHome();
      this._applyView();
    }
  }

  _updateBack() {
    const stage = this.shadowRoot.querySelector('.stage');
    const b = stage && stage.querySelector('.v-back');
    if (!b) return;
    stage.classList.toggle('moved', !!(this._twin && this._twin.moved));
    const room = this._focus && this._plan.rooms.find((r) => r.id === this._focus);
    const tag = room && [...stage.querySelectorAll('.rlabel')].find((x) => x.dataset.roomId === room.id);
    const set = (sel, text) => {
      const el = b.querySelector(sel);
      if (el.textContent !== text) el.textContent = text;
    };
    set('.vt', (room && room.name) || 'Całe mieszkanie');
    set('.vr', tag ? tag.querySelector('.t').textContent : '');
  }

  // Flies into a room (its devices appear) or, with null, back out to the whole flat.
  _focusRoom(id) {
    if ((id || null) === (this._focus || null)) return;
    this._focus = id || null;
    this._focusedAt = performance.now();
    if (this._twin) {
      this._twin.focus = this._focus;
      if (!id) this._twin.moved = false;
    }
    const hint = this.shadowRoot.querySelector('.room-hint');
    if (hint) hint.classList.add('gone');
    const t = this._twin;
    const room = id && this._plan.rooms.find((r) => r.id === id);
    if (t && t.api) {
      if (room) t.api.focusRoom(room.points);
      else t.api.focusHome();
    }
    this._applyView();
  }

  // ---- digital twin (three.js, loaded on demand from floorplan-twin.js) ----

  _twinScript() {
    return this._config.twin_script || new URL(`./floorplan-twin.js?v=${CARD_VERSION}`, import.meta.url).href;
  }

  _showTwin(stage) {
    let t = this._twin;
    if (!t) {
      // A scene another (earlier) card built for the same file: take it over.
      let kept = TWINS.get(this._model.url);
      // One that failed, or whose graphics the system took away for good, is built anew.
      if (kept && (!kept.owner || !kept.owner.isConnected) && (kept.failed || (kept.api && kept.api.lost()))) {
        dropTwin(kept);
        kept = null;
      }
      if (kept && (!kept.owner || !kept.owner.isConnected || kept.owner === this)) {
        clearTimeout(kept.releaseTimer);
        t = this._twin = kept;
        t.owner = this;
        if (t.focus && this._plan.rooms.some((r) => r.id === t.focus)) this._focus = t.focus;
        else if (t.api && t.focus) t.api.focusHome();
        t.focus = this._focus || null;
        t.daylightKey = null;
        stage.classList.toggle('focused', !!this._focus);
        for (const { btn } of this._badges.values()) btn.classList.toggle('out', btn.dataset.room !== (this._focus || ''));
      }
    }
    if (!t) {
      const host = document.createElement('div');
      host.className = 'twin-host';
      const status = document.createElement('div');
      status.className = 'twin-status';
      status.textContent = 'Wczytywanie modelu 3D…';
      t = this._twin = { url: this._model.url, host, status, api: null, owner: this, focus: null };
      TWINS.set(t.url, t);
      let script = this._twinScript();
      // Browsers remember a module that failed to load: ask for it under a new address.
      if (twinScriptFails) script += `${script.includes('?') ? '&' : '?'}try=${twinScriptFails}`;
      const failed = (msg) => {
        if (t.gone) return;
        t.failed = true;
        status.innerHTML = `${escapeHtml(msg)}<button class="retry">Spróbuj ponownie</button>`;
        status.querySelector('.retry').addEventListener('click', () => t.owner && t.owner._rebuildTwin());
      };
      const model = this._model;
      const conf = this._config;
      const level = this._viewState().level;
      import(/* @vite-ignore */ script).then((mod) => {
        // Built even when the card has left meanwhile: whoever comes next takes it over.
        // Callbacks go to whichever card shows the scene now.
        if (t.gone) return;
        t.api = mod.createTwin(host, {
          url: t.url,
          buffer: model.buffer || undefined,
          level,
          shadows: conf.twin_shadows !== false,
          intro: conf.intro !== false,
          // The same top view on every screen: a small tilt from straight down.
          tilt: conf.tilt ?? 18,
          rotation: conf.rotation || 0,
          onFrame: () => t.owner && t.owner._placeTwinBadges(),
          onPick: (pt) => {
            const o = t.owner;
            if (!o || performance.now() - (o._outsideAt || -1e4) < 700) return; // that tap closed a popup
            const id = pt ? roomAt(o._plan.rooms, pt.x, pt.y, 0) : null;
            if (o._roomPicker) {
              if (id) o._roomPicker(id); // the vacuum's popup: a tap picks the room
            } else if (!o._selecting) o._focusRoom(id);
          },
          onMove: () => {
            t.moved = true;
            if (t.owner) t.owner._updateBack();
          },
          // Usually the graphics come back by themselves in a moment; if not, build the scene again.
          onLost: () => setTimeout(() => {
            if (!t.gone && t.owner && t.api.lost() && document.visibilityState !== 'hidden') t.owner._rebuildTwin();
          }, 3000),
          onStatus: (s) => {
            if (s.phase === 'models') status.textContent = `Modele mebli: ${s.done}/${s.total}`;
            else if (s.phase === 'download') status.textContent = 'Pobieranie modelu…';
            else if (s.phase === 'done') {
              status.textContent = '';
              t.loaded = true;
              const o = t.owner;
              const st = o && o.shadowRoot.querySelector('.stage');
              if (o && st && !o._focus && o._viewState().mode === '3d') o._showRoomHint(st);
            }
            else if (s.phase === 'objects') status.textContent = `Obiekty 3D: ${s.errors.join('; ')}`;
          },
        });
        t.api.ready.catch((err) => {
          failed(`Nie udało się wczytać modelu 3D: ${err.message}`);
        });
        const o = t.owner;
        if (!o) return;
        t.api.setLevel(o._viewState().level);
        o._syncTwinObjects();
        o._updateTwinLights();
        o._updateDaylight();
        t.api.resize();
      }).catch((err) => {
        twinScriptFails += 1;
        failed(`Nie udało się wczytać ${script.split('?')[0].split('/').pop()}: ${err.message}`);
      });
    }
    if (t.host.parentNode !== stage) stage.insertBefore(t.host, stage.firstChild);
    if (t.status.parentNode !== stage) stage.appendChild(t.status);
    this._twinShown = true;
    if (t.api) {
      t.api.setLevel(this._viewState().level);
      t.api.resize();
      this._syncTwinObjects();
    }
    this._placeTwinBadges();
  }

  // Objects added in the card (config `objects`), placed in the twin from their model files.
  _syncTwinObjects() {
    const t = this._twin;
    if (!t || !t.api || !t.api.setObjects) return;
    const list = (this._config.objects || [])
      .filter((o) => o && o.model)
      .map((o) => ({ ...o, url: modelUrl(o.model) }));
    t.api.setObjects(list).then(() => {
      if (t.status.textContent.startsWith('Obiekty 3D') && !t.api.info().objectErrors.length) t.status.textContent = '';
    });
  }

  // Badges stand on their entity's spot in the twin, a little above the floor.
  _placeTwinBadges() {
    const t = this._twin;
    if (!this._twinShown || !t || !t.api) return;
    const stage = this.shadowRoot.querySelector('.stage');
    if (stage) stage.classList.toggle('twin-wait', !!(t.api.shown && !t.api.shown()));
    for (const { btn, conf } of this._badges.values()) {
      // On a 3D object: a little above its top; otherwise at conf.z (110 cm by default).
      const top = conf.object && t.api.objectTop ? t.api.objectTop(conf.object) : null;
      const z = top !== null ? top + 25 : typeof conf.z === 'number' ? conf.z : 110;
      const p = t.api.project(conf.x, conf.y, z);
      btn.classList.toggle('behind', !p);
      if (!p) continue;
      btn.style.left = `${p.x.toFixed(1)}px`;
      btn.style.top = `${p.y.toFixed(1)}px`;
    }
    // Room readings float just above the walls, over the room's middle.
    const cut = (this._plan.wallHeight || 250) * (WALL_LEVELS[this._viewState().level] || 1);
    for (const tag of this.shadowRoot.querySelectorAll('.rlabel:not(.empty)')) {
      const p = t.api.project(Number(tag.dataset.x), Number(tag.dataset.y), cut + 15);
      tag.classList.toggle('behind', !p);
      if (!p) continue;
      tag.style.left = `${p.x.toFixed(1)}px`;
      tag.style.top = `${p.y.toFixed(1)}px`;
    }
    this._declutterTags();
  }

  // Room tags never cover each other: bigger rooms first; a smaller room's tag moves up or down
  // a little, or hides when there is no room for it.
  _declutterTags() {
    const tags = [...this.shadowRoot.querySelectorAll('.stage.istwin .rlabel:not(.behind):not(.empty)')];
    if (!tags.length) return;
    if (!this._roomAreas) {
      this._roomAreas = new Map((this._plan.rooms || []).map((r) => {
        let a = 0;
        r.points.forEach(([x1, y1], i) => {
          const [x2, y2] = r.points[(i + 1) % r.points.length];
          a += x1 * y2 - x2 * y1;
        });
        return [r.id, Math.abs(a / 2)];
      }));
    }
    tags.sort((a, b) => (this._roomAreas.get(b.dataset.roomId) || 0) - (this._roomAreas.get(a.dataset.roomId) || 0));
    const placed = [];
    const hits = (r) => placed.some((q) => r.left < q.right + 2 && q.left < r.right + 2 && r.top < q.bottom + 1 && q.top < r.bottom + 1);
    for (const tag of tags) {
      tag.classList.remove('crowded');
      tag.style.marginTop = '';
      const base = tag.getBoundingClientRect();
      let rect = null;
      for (const dy of [0, -(base.height + 2), base.height + 2]) {
        const r = { left: base.left, right: base.right, top: base.top + dy, bottom: base.bottom + dy };
        if (!hits(r)) {
          rect = r;
          if (dy) tag.style.marginTop = `${dy}px`;
          break;
        }
      }
      if (rect) placed.push(rect);
      else tag.classList.add('crowded');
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
      tag.style.marginTop = '';
      tag.classList.remove('behind', 'crowded');
    }
  }

  // Room readings (room_temperatures / room_humidities: { room id: entity }) with their units,
  // under the room name on the 2D plan and on the room tags in 3D.
  _updateRoomTemps() {
    const temps = this._config.room_temperatures || {};
    const hums = this._config.room_humidities || {};
    const root = this.shadowRoot;
    const st = (id) => id && this._hass.states[id];
    const text = (room) => [temperatureText(st(temps[room])), humidityText(st(hums[room]))].filter(Boolean).join('  ·  ');
    for (const tag of root.querySelectorAll('.rlabel')) {
      // Short form on the 3D tags: "21,6° 41%".
      const t = text(tag.dataset.roomId).replace(/ °C/g, '°').replace(/ %/g, '%').replace(/\s+·\s+/g, ' ');
      const warn = [...this._badges.values()].some(({ btn, conf }) => {
        if (btn.dataset.room !== tag.dataset.roomId) return false;
        const s = st(conf.entity);
        return !s || s.state === 'unavailable';
      });
      const el = tag.querySelector('.t');
      if (el.textContent !== t || tag.classList.contains('warn') !== warn) {
        el.textContent = t;
        tag.classList.toggle('warn', warn);
        tag.classList.toggle('empty', !t && !warn);
        if (this._twinShown) this._placeTwinBadges();
      }
    }
    this._updateBack();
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
        el.style.fontSize = `${Math.round(size * 0.72)}px`;
        if (lbl.getAttribute('transform')) el.setAttribute('transform', lbl.getAttribute('transform'));
        lbl.after(el);
      }
      if (el.textContent !== t) el.textContent = t;
    }
  }

  // Outdoor light in the twin: from sun.sun (dim at night, so lamps that are on light the rooms).
  // `daylight: false` keeps it always day.
  _updateDaylight() {
    const sunState = this._hass && this._hass.states['sun.sun'];
    const night = this._config.night_brightness;
    const sun = this._config.daylight === false ? { level: 1, azimuth: null, elevation: null }
      : daylightFromSun(sunState, night != null ? Number(night) / 100 : undefined);
    const d = sunSteps(sun);
    const stage = this.shadowRoot.querySelector('.stage');
    if (stage) stage.classList.toggle('night', this._config.daylight !== false && typeof sun.elevation === 'number' && sun.elevation < 0);
    const t = this._twin;
    if (!t || !t.api || !t.api.setDaylight) return;
    const key = `${d.level}|${d.azimuth}|${d.elevation}`;
    if (t.daylightKey === key) return;
    t.daylightKey = key;
    t.api.setDaylight(d);
  }

  // Full screen: the card moves into a modal <dialog> (top layer: above Home Assistant's header,
  // sidebar and anything with a z-index), and the page asks the browser for full screen too.
  _setFullscreen(on) {
    const card = this.shadowRoot.querySelector('ha-card');
    if (!card || on === !!this._fs) return;
    this._fs = on;
    const doc = document;
    if (on) {
      const dlg = doc.createElement('dialog');
      dlg.className = 'fs-dialog';
      this.shadowRoot.appendChild(dlg);
      dlg.appendChild(card);
      dlg.addEventListener('cancel', (e) => {
        e.preventDefault(); // Esc: close a popup first, then full screen
        if (this._popup) this.closePopup();
        else if (!(this._popupClosedAt > performance.now() - 300)) this._setFullscreen(false);
      });
      if (typeof dlg.showModal === 'function') dlg.showModal();
      else dlg.setAttribute('open', '');
      this._fsDialog = dlg;
      card.classList.add('fs');
      if (!this._fsBound) {
        this._fsBound = true;
        doc.addEventListener('fullscreenchange', () => {
          if (this._fs && this._fsNative && !doc.fullscreenElement) {
            this._fsNative = false;
            this._setFullscreen(false);
          }
        });
      }
      // The whole page, not the card: Home Assistant's own dialogs keep working.
      const root = doc.documentElement;
      if (!doc.fullscreenElement && typeof root.requestFullscreen === 'function') {
        root.requestFullscreen().then(() => { this._fsNative = true; }).catch(() => { this._fsNative = false; });
      }
    } else {
      card.classList.remove('fs');
      const dlg = this._fsDialog;
      this._fsDialog = null;
      if (this._popup && dlg && dlg.contains(this._popup.host)) this.closePopup();
      if (dlg) {
        this.shadowRoot.insertBefore(card, dlg);
        if (dlg.open && typeof dlg.close === 'function') dlg.close();
        dlg.remove();
      }
      if (this._fsNative && doc.fullscreenElement) doc.exitFullscreen().catch(() => {});
      this._fsNative = false;
    }
    this._syncFullscreenButton();
    this._groupKey = null;
    if (this._twin && this._twin.api) this._twin.api.resize();
  }

  _syncFullscreenButton() {
    const b = this.shadowRoot.querySelector('.fs-btn');
    if (!b) return;
    b.innerHTML = `<ha-icon icon="${this._fs ? 'mdi:close' : 'mdi:fullscreen'}"></ha-icon>`;
    b.setAttribute('aria-label', this._fs ? 'Zamknij pełny ekran' : 'Pełny ekran');
    b.title = this._fs ? 'Zamknij pełny ekran' : 'Pełny ekran';
  }

  // Lights that are on in Home Assistant light up the twin around their badge.
  _updateTwinLights() {
    const t = this._twin;
    if (!t || !t.api || !this._hass) return;
    const lights = [];
    for (const g of this._glows || []) {
      const glow = moduleFor(g.conf).glow(this._state(g.entity));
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
    dropTwin(t);
  }

  // After a failed download or lost graphics: the same view, from the start.
  _rebuildTwin() {
    this._disposeTwin();
    if (this._viewState().mode === '3d') {
      this._applyView();
      this._updateBadges();
    }
  }

  // Back on screen (the app from the background, the network again): repair what broke meanwhile.
  _wake() {
    if (document.visibilityState === 'hidden' || !this.isConnected || !this._config) return;
    const t = this._twin;
    if (this._loadFailed) this._load();
    else if (t && t.owner === this && (t.failed || (t.api && t.api.lost()))) this._rebuildTwin();
  }

  // The card leaves the page: keep its scene for a while, a new card may take it over.
  _releaseTwin() {
    const t = this._twin;
    if (!t) return;
    this._twin = null;
    this._twinShown = false;
    t.focus = this._focus || null;
    t.owner = null;
    clearTimeout(t.releaseTimer);
    t.releaseTimer = setTimeout(() => {
      if (!t.owner) dropTwin(t);
    }, TWIN_KEEP_MS);
  }

  // Objects added in the card, seen from above on the 2D plan (a box with the object's name).
  _drawObjects(svg) {
    const list = (this._config.objects || []).filter((o) => o && typeof o.x === 'number' && typeof o.y === 'number');
    if (!svg || !list.length) return;
    const NS = 'http://www.w3.org/2000/svg';
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'objects');
    for (const o of list) {
      const w = Number(o.width) || 40;
      const d = Number(o.depth) || 40;
      const item = document.createElementNS(NS, 'g');
      item.setAttribute('class', 'furn obj');
      item.setAttribute('transform', `translate(${o.x} ${o.y}) rotate(${Number(o.angle) || 0})`);
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('class', 'f-base');
      r.setAttribute('x', String(-w / 2));
      r.setAttribute('y', String(-d / 2));
      r.setAttribute('width', String(w));
      r.setAttribute('height', String(d));
      r.setAttribute('rx', '4');
      item.appendChild(r);
      g.appendChild(item);
    }
    const labels = svg.querySelector('g.labels');
    svg.insertBefore(g, labels);
  }

  _furniturePlan() {
    return this._config.furniture === 'boxes' && this._plan.shapes ? { ...this._plan, shapes: undefined } : this._plan;
  }

  _updateMini() {
    const host = this.shadowRoot.querySelector('.mini');
    if (!host || !this._hass) return;
    if (this._config.mini_player === false) {
      host.innerHTML = '';
      return;
    }
    const rows = miniPlayerRows(this._hass, this._config.entities);
    const next = this._miniNext && rows.find((r) => r.entity === this._miniNext.id);
    if (next && next.title === this._miniNext.from) Object.assign(next, { title: 'Następny utwór…', artist: '' });
    else this._miniNext = null;
    const key = JSON.stringify(rows);
    if (key === this._miniKey) return;
    this._miniKey = key;
    const card = this.shadowRoot.querySelector('ha-card');
    if (card) card.style.setProperty('--fp-mini', rows.length ? `${10 + rows.length * 58}px` : '0px');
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
      row.querySelector('.pp').addEventListener('click', () => call(row.classList.contains('playing') ? 'media_pause' : 'media_play'));
      row.querySelector('.nx').addEventListener('click', () => {
        const from = (this._hass.states[id].attributes || {}).media_title || 'Bez tytułu';
        const wait = { id, from };
        this._miniNext = wait;
        setTimeout(() => { if (this._miniNext === wait) { this._miniNext = null; this._updateMini(); } }, 6000);
        this._updateMini();
        call('media_next_track');
      });
      row.querySelector('.info').addEventListener('click', () => {
        const badge = this._badges.get(id);
        if (badge) this._tap(badge.btn, badge.conf);
      });
    });
  }

  _updateGlows() {
    for (const g of this._glows || []) {
      const glow = moduleFor(g.conf).glow(this._state(g.entity));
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
    this._updateDaylight();
    this._updateRoomTemps();
    this._watched = this._watchList();
    for (const { btn, conf } of this._badges.values()) {
      const stateObj = this._state(conf.entity);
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
      btn.classList.toggle('anim-ac', b.anim === 'ac');
      btn.classList.toggle('flat', !!b.flat);
      btn.classList.toggle('wait', waiting(conf.entity, 'state'));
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
    const on = !!c.group && !this._selecting && v.mode === '2d';
    const W = scene.clientWidth;
    const H = scene.clientHeight;
    const key = !on || !W ? 'off' : `2d|${W}x${H}`;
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
      // Plate px per screen px, and where the plate's centre is on screen.
      const pr = plate.getBoundingClientRect();
      const f = pr.width / S || 1;
      const ox = pr.left + pr.width / 2;
      const oy = pr.top + pr.height / 2;
      const local = homes.map((p) => ({ x: (p.x - ox) / f, y: (p.y - oy) / f }));
      // Ring around the blob; slots that would leave the card slide back in.
      const ring = ringPositions(local, 0, 0, r).map((p) => {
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
    let from = null;
    let dragged = false;
    btn.addEventListener('pointermove', (e) => {
      // A finger always moves a little; a mouse does not.
      if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) <= (e.pointerType === 'touch' ? 15 : 6)) return;
      dragged = true; // the start of a drag, not a tap
      cancel();
    });
    btn.addEventListener('pointerdown', (e) => {
      held = false;
      dragged = false;
      from = { x: e.clientX, y: e.clientY };
      timer = setTimeout(() => {
        held = true;
        if (navigator.vibrate) navigator.vibrate(15);
        // A module may have its own hold (lights: the popup); otherwise the Home Assistant dialog.
        const mod = moduleFor(conf);
        const stateObj = this._hass && this._hass.states[conf.entity];
        if (mod.hold && stateObj && mod.hold({ hass: this._hass, conf, stateObj, card: this, anchor: btn }) !== false) return;
        this.fireMoreInfo(conf.entity);
      }, HOLD_MS);
    });
    btn.addEventListener('pointerup', cancel);
    btn.addEventListener('pointerleave', cancel);
    btn.addEventListener('pointercancel', cancel);
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (held || (dragged && e.detail !== 0)) return;
      if (!this._hass) return;
      if (this._selecting && moduleFor(conf) === lightModule) return this._toggleSelected(conf.entity);
      if (this._viewState().mode === '3d') {
        // On the whole flat (and in the other rooms) an icon is a way into its room; only the
        // room you are in switches devices, and not by the second tap of a double tap.
        const room = btn.dataset.room;
        if (room && room !== this._focus && this._plan.rooms.some((r) => r.id === room)) return this._focusRoom(room);
        if (this._focusedAt && performance.now() - this._focusedAt < 600) return;
      }
      this._tap(btn, conf);
    });
  }

  _tap(btn, conf) {
    const stateObj = this._hass.states[conf.entity];
    if (!stateObj) return this.fireMoreInfo(conf.entity);
    const mod = moduleFor(conf);
    if (stateObj.state === 'unavailable' && (mod === lightModule || mod === defaultModule)) {
      const stage = this.shadowRoot.querySelector('.stage');
      const name = conf.name || stateObj.attributes.friendly_name || conf.entity;
      if (this._viewState().mode === '3d') this._showRoomHint(stage, `${name}: nie odpowiada`);
      else this.fireMoreInfo(conf.entity);
      return;
    }
    mod.tap({ hass: this._hass, conf, stateObj, card: this, anchor: btn });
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
    stage.querySelectorAll('.selbar [data-act^="turn"], .selbar [data-act="control"]').forEach((b) => { b.disabled = !(this._selected && this._selected.size); });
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
    // Home Assistant's dialog opens outside the card: leave full screen so it can be used.
    if (this._fs) this._setFullscreen(false);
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
    // The view's theme does not reach the page's body: take its colours along.
    const look = getComputedStyle(this);
    for (const v of ['--primary-text-color', '--secondary-text-color', '--card-background-color', '--primary-color', '--text-primary-color',
      '--divider-color', '--home-accent', '--home-on-accent', '--error-color']) {
      const val = look.getPropertyValue(v).trim();
      if (val) host.style.setProperty(v, val);
    }
    if (this.hasAttribute('look')) host.style.fontFamily = look.fontFamily;
    const pop = root.querySelector('.fp-pop');
    const dialog = root.querySelector('.fp-dialog');
    dialog.appendChild(content);
    // A camera wants room for its picture.
    if (content.wide) dialog.classList.add('wide');
    root.querySelector('.fp-close').addEventListener('click', () => this.closePopup());
    const onKey = (e) => {
      if (e.key === 'Escape') this.closePopup();
    };
    const onDown = (e) => {
      const path = e.composedPath();
      if (path.includes(host) || (anchor && path.includes(anchor))) return;
      // While a popup picks rooms (vacuum), clicks on rooms of this plan keep it open.
      if (this._roomPicker && path.some((el) => el.classList && ((el.dataset && el.dataset.roomId) || el.classList.contains('twin-canvas')))) return;
      this.closePopup();
      // The tap closed the popup and does nothing more: what lies under it stays as it was.
      // With a mouse, another icon that only opens its own popup may take over at once.
      const other = [...this._badges.values()].find((b) => path.includes(b.btn));
      if (other && !pop.classList.contains('sheet') && ![lightModule, defaultModule].includes(moduleFor(other.conf))) return;
      this._outsideAt = performance.now();
      swallowClick();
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
    // In full screen the card is a modal dialog: its popups must open inside it.
    (this._fsDialog || document.body).appendChild(host);
    place();
    if (ro) ro.observe(dialog);
    this._popup = { host, content, anchor, onKey, onDown, place, ro };
    return true;
  }

  // Rooms of the plan, for popups that work per room.
  get planBounds() {
    return this._plan ? this._plan.bounds : null;
  }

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
    const t = this._twin;
    if (t && t.api) t.api.highlight(ids, getComputedStyle(this).getPropertyValue('--primary-color').trim() || undefined);
    this.shadowRoot.querySelectorAll('path.room').forEach((p) => p.classList.toggle('vac-sel', set.has(p.dataset.roomId)));
  }

  closePopup() {
    if (this._popup) this._popupClosedAt = performance.now();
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
    // Back on the page (dashboard view switch, app back from the background).
    const stage = this.shadowRoot.querySelector('.stage');
    if (this._ro && stage) this._ro.observe(stage);
    this._onWake = this._onWake || (() => this._wake());
    document.addEventListener('visibilitychange', this._onWake);
    window.addEventListener('online', this._onWake);
    if (this._loadFailed) this._load();
    else if (this._vb && this._config && this._viewState().mode === '3d') this._applyView();
  }

  disconnectedCallback() {
    this._previewChecked = undefined;
    if (this._onWake) {
      document.removeEventListener('visibilitychange', this._onWake);
      window.removeEventListener('online', this._onWake);
    }
    if (this._fs) this._setFullscreen(false);
    if (this._ro) this._ro.disconnect();
    this._releaseTwin();
    this.closePopup();
  }
}

if (!customElements.get('floorplan-card')) {
  console.info(`%c FLOORPLAN-CARD %c ${CARD_VERSION} `, 'background:#4fa3ff;color:#fff;font-weight:600', 'background:#232a33;color:#fff');
  customElements.define('floorplan-card', FloorplanCard);
  // The same card set up as 3D: one entry each in "Add card".
  class Floorplan3dCard extends FloorplanCard {
    static getStubConfig() {
      return { mode: '3d', entities: [] };
    }

    setConfig(config) {
      super.setConfig({ mode: '3d', ...config });
    }
  }
  customElements.define('floorplan-3d-card', Floorplan3dCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'floorplan-card',
    name: 'Floorplan Card – plan 2D',
    description: 'Plan mieszkania z Sweet Home 3D z klikalnymi encjami (Music Assistant, światła, …)',
  }, {
    type: 'floorplan-3d-card',
    name: 'Floorplan Card – model 3D',
    description: 'Mieszkanie w 3D prosto z pliku Sweet Home 3D: pokoje, temperatury, światła według słońca',
  });
}
