// The „Pigment” look: full, matt colours. Every room has its own, and what is on turns light.
// Used under a theme with `home-look: pigment` (see look.js); each card adds its part to its own style sheet.
const P = ':host([look="pigment"])';

export const INK = '#101715';
// Room colour name → [the card, the light shade of what is on].
export const PIGMENTS = {
  teal: ['#17493b', '#bde8d4'], blue: ['#184468', '#bcdcf5'], pink: ['#7a2a48', '#f9cbda'], purple: ['#43346f', '#d9cdf8'],
  indigo: ['#2f3a78', '#cdd5fa'], cyan: ['#124c57', '#b9e6ee'], green: ['#24502b', '#c6e9c4'], orange: ['#6b3a1c', '#fad3b4'],
  amber: ['#5e431a', '#f3dcae'], red: ['#74302b', '#f9c9c2'], brown: ['#4f3a2a', '#e6d2bf'], grey: ['#343c3a', '#d8e0dc'],
};
// Any other CSS colour is mixed to the same depth.
export const pigmentOf = (name) => PIGMENTS[name] || (name ? [`color-mix(in srgb, ${name} 42%, #0d1211)`, `color-mix(in srgb, ${name} 32%, #ffffff)`] : PIGMENTS.grey);

export const BASE_PIGMENT = `
  ${P} { font-family: var(--home-font-family, 'Bricolage Grotesque', system-ui, sans-serif); --on: var(--look-on, var(--h-accent)); --ink: ${INK}; }
  ${P} .card { border:0; box-shadow:none; -webkit-backdrop-filter:none; backdrop-filter:none; }
`;

export const ROOM_PIGMENT = `
  ${P} .card { background: var(--deep); color:#fff; padding:0 16px 16px; gap:8px;
    --h-text:#fff; --h-muted: var(--tint); --look-on: var(--tint); --on: var(--tint); --home-tile: rgba(255,255,255,.09); }
  ${P} .card::before { display:none; }
  ${P} .head { display:grid; grid-template-columns: minmax(0,1fr) auto; gap:8px 12px; align-items:start; padding:20px 4px 0; }
  ${P} .head .dot { width:24px; height:24px; background:none; color:#fff; border-radius:0; }
  ${P} .head .dot ha-icon { --mdc-icon-size:24px; }
  ${P} .title { grid-row:2; }
  ${P} .title b { font-size:1.55em; line-height:1.08; letter-spacing:-.025em; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  ${P} .title small { font-size:.78em; margin-top:4px; }
  ${P} .clim { grid-area:1 / 2 / 3 / 3; }
  ${P} .clim b { font-size:2.3em; letter-spacing:-.045em; }
  ${P} .clim small { display:block; font-size:.78em; margin-top:5px; }
  ${P} .clim small[data-level] { color: var(--tint); font-weight:500; }
  /* the last day's temperature: a wave; below it the card is a shade darker */
  ${P} .graph, ${P} .graph:empty { display:block; height:44px; margin:-4px -16px 2px; }
  ${P} .graph:empty { height:10px; margin-bottom:6px; }
  ${P} .graph::after { content:''; position:absolute; left:0; right:0; top:100%; height:4000px; background: rgba(0,0,0,.2); pointer-events:none; }
  ${P} .graph .a { fill: rgba(0,0,0,.2); }
  ${P} .graph .t, ${P} .graph .h { display:none; }
  ${P} .chips { gap:8px; }
  ${P} .chip { height:44px; padding:0 14px; border-radius:14px; gap:8px; font-size:.84em; background: var(--home-tile); transition: background-color .2s, color .2s; }
  ${P} .chip .dot, ${P} .chip .dot.on { width:auto; height:auto; background:none; color:inherit; }
  ${P} .chip .dot ha-icon { --mdc-icon-size:19px; }
  ${P} .chip small { color:inherit; font-size:.92em; }
  ${P} .chip.on, ${P} .chip.confirm { background: var(--tint); color: var(--ink); }
  ${P} .chip.confirm small { color:inherit; }
  ${P} .err { color: var(--tint); }
`;

export const LIGHTS_PIGMENT = `
  ${P} .tile { transition: background-color .2s, color .2s; border-radius:18px; }
  ${P}([compact]) .tile { border-radius:18px; }
  ${P} .tile::before { display:none; }
  ${P} .tile.on { background: var(--on); color: var(--ink); --h-text: var(--ink); --h-muted: var(--ink); }
  ${P} .ic, ${P} .tile.on .ic { background:none; color:inherit; width:22px; height:22px; }
  ${P} .ic ha-icon { --mdc-icon-size:21px; }
  ${P} .top { align-items:center; }
  ${P} .pct { font-size:.78em; color:inherit; }
  ${P} .bar, ${P} .bar .fill { border-radius:3px; }
  ${P} .bar { height:6px; background: rgba(127,127,127,.3); }
  ${P} .bar::after { inset:-12px -4px -14px; }
  ${P} .bar .fill { background: currentColor; }
  ${P} .sub { color:inherit; }
`.replaceAll(`${P}([compact])`, ':host([look="pigment"][compact])') + `
  :host([look="pigment"][compact]) .grid { grid-template-columns: repeat(2, minmax(0,1fr)); }
  :host([look="pigment"][compact]) .tile:last-child:nth-child(odd) { grid-column: 1 / -1; }
  :host([look="pigment"][compact]) .tile { padding:13px 14px 14px; }
  :host([look="pigment"][compact]) .tile.on { background: var(--on); }
  :host([look="pigment"][compact]) .tile .ic { width:22px; height:22px; }
  :host([look="pigment"][compact]) .tile .ic ha-icon { --mdc-icon-size:21px; }
  :host([look="pigment"][compact]) .name { font-size:.88em; margin-top:8px; }
  :host([look="pigment"][compact]) .bar { height:6px; border-radius:3px; margin-top:9px; }
  :host([look="pigment"][compact]) .sub { font-size:.72em; margin-top:0; padding-top:0; min-height:15px; line-height:15px; }
`;

export const CLIMATE_PIGMENT = `
  ${P} .row { border-radius:18px; border:0; box-shadow:none; transition: background-color .2s, color .2s; }
  ${P} .row::before { display:none; }
  ${P} .row, ${P} .row[data-tone] { --tone: currentColor; --tone-text: inherit; }
  ${P} .row.active[data-tone="heat"] { background:#ffc9ae; }
  ${P} .row.active[data-tone="cool"] { background:#bfddf7; }
  ${P} .row.active[data-tone="heat"], ${P} .row.active[data-tone="cool"] { color: var(--ink); --h-text: var(--ink); --h-muted: var(--ink); }
  ${P} .row .dot, ${P} .row:not(.off) .dot, ${P} .row.active .dot { background:none; color:inherit; width:28px; }
  ${P} .row .dot ha-icon { --mdc-icon-size:22px; }
  ${P} .nm b { font-size:.88em; }
  ${P} .nm small, ${P} .row.active .nm small { font-size:.74em; color:inherit; }
  ${P} .step button { border-radius:13px; background: rgba(127,127,127,.24); }
  ${P} .row .step span { font-weight:600; }
  ${P} .row.off .step span { color:inherit; }
  ${P} .bar { height:6px; border-radius:3px; background: rgba(127,127,127,.3); }
  ${P} .row .bar .fill, ${P} .row.active .bar .fill { background: currentColor; }
  ${P} .bar .now { background: currentColor; box-shadow:none; top:-4px; bottom:-4px; }
`;

export const WEATHER_PIGMENT = `
  ${P} .card { background:#bcdcf5; color: var(--ink); --h-text: var(--ink); --h-muted:#2b3d49; --home-sun: var(--ink); --home-tile: transparent; --h-accent:#184468; }
  ${P} .temp { font-weight:500; letter-spacing:-.06em; }
  ${P} .card.today .temp { font-size:2.75em; line-height:.85; }
  ${P} .now .big, ${P} .hour ha-icon, ${P} .day ha-icon { color: var(--ink) !important; }
  ${P} .facts span { background: rgba(16,23,21,.08); }
  ${P} .card.today .facts span { background:none; }
  ${P} .card.today .hours { padding:7px 0 2px; }
  ${P} .hour .t { font-weight:600; }
`;

export const ALERTS_PIGMENT = `
  ${P} .chip { border:0; border-radius:20px; padding:5px 16px 5px 8px; -webkit-backdrop-filter:none; backdrop-filter:none; }
  ${P} .chip .dot { background:none; color:inherit; width:30px; }
  ${P} .chip.small { border-radius:14px; padding:0 8px 0 5px; }
  ${P} .chip.small .dot { width:18px; }
  ${P} .chip.warn { background:#f3dcae; color: var(--ink); }
  ${P} .chip.bad { background:#ffc9ae; color: var(--ink); }
`;

export const COMMUTE_PIGMENT = `
  ${P} .box { border:0; box-shadow:none; border-radius:20px; -webkit-backdrop-filter:none; backdrop-filter:none; }
  ${P} .box.go { background:#cfea7c; } ${P} .box.care { background:#f3dcae; } ${P} .box.no { background:#ffc9ae; }
  ${P} .box.go, ${P} .box.care, ${P} .box.no { color: var(--ink); --h-text: var(--ink); --h-muted:#36423c; --home-tile: rgba(16,23,21,.08); --c: var(--ink); }
  ${P} .top .dot { background:none; color:inherit; width:36px; height:40px; }
  ${P} .box.go, ${P} .box.care, ${P} .box.no { --h-accent: var(--ink); --h-accent-text: var(--ink); }
  ${P} .box .radar { --h-accent:#cfea7c; --h-text:#f1f5f2; --h-muted:#a3afa9; }
  ${P} .ride.dry, ${P} .ride.wet, ${P} .ride.bad { --c: var(--ink); }
`;

export const PRINTER_PIGMENT = `
  ${P} .card::before { display:none; }
  ${P} .view { background:#232d2a; }
  ${P} .pct { font-size:3.6em; font-weight:500; letter-spacing:-.06em; line-height:.9; }
  ${P} .pct small { font-size:.4em; color:inherit; }
  ${P} .ib { border-radius:14px; background:#232d2a; }
  ${P} .ib.on { background: var(--h-accent); color: var(--ink); }
  ${P} .ticks i.on, ${P} .ticks i.now { border-radius:3px; }
  ${P} .t, ${P} .sp.one { background:#232d2a; }
  ${P} .t .tb i { background:#ff8a5c; }
  ${P} .btn { border-radius:16px; background:#232d2a; }
  ${P} .btn.primary { background: var(--h-accent); }
  ${P} .btn.stop.confirm { background:#ffc9ae; color: var(--ink); }
  ${P} .speed { border-radius:16px; background:#232d2a; }
  ${P} .speed button.on { background:#f1f5f2; color: var(--ink); box-shadow:none; }
`;

export const PROXMOX_PIGMENT = `
  ${P} .m { background:#232d2a; }
  ${P} .m b { font-weight:600; }
  ${P} .m .l { stroke:#f1f5f2; } ${P} .m .f { fill:#f1f5f2; }
  ${P} .bar i { background:#f1f5f2; }
  ${P} .bar.warn i, ${P} .bar.bad i { background:#ff8a5c; }
`;

export const DOCK_PIGMENT = `
  ${P} { font-family: var(--home-font-family, 'Bricolage Grotesque', system-ui, sans-serif); }
  ${P} nav, ${P} .menu { background: var(--home-dock-background, #232d2a); border:0; box-shadow: 0 10px 30px rgba(0,0,0,.45); -webkit-backdrop-filter:none; backdrop-filter:none; }
  ${P} button { color:#f1f5f2; }
  ${P} nav span { font-size:12px; letter-spacing:0; }
  ${P} button.on { background:#f1f5f2; color:${INK}; }
`;
export const TABS_PIGMENT = `
  ${P} { font-family: var(--home-font-family, 'Bricolage Grotesque', system-ui, sans-serif); }
  ${P} .switch { border:0; background:#232d2a; }
  ${P} button.on { background:#f1f5f2; color:${INK}; }
`;

export const PLAN_PIGMENT = `
  ${P} { font-family: var(--home-font-family, 'Bricolage Grotesque', system-ui, sans-serif); }
  ${P} svg.plan { background:#18201e; }
  ${P} .room { fill:#232d2a; stroke:#2b3633; }
  ${P} .door { stroke:#18201e; }
`;

export const MEDIA_PIGMENT = `
  ${P} { font-family: var(--home-font-family, 'Bricolage Grotesque', system-ui, sans-serif); }
  ${P} ha-card { background:#18201e !important; border:0; box-shadow:none; --mh-mark: var(--mh-accent); --mh-on-mark:${INK}; }
  ${P} ha-card::after { display:none; }
  ${P} .art { border-radius:18px; box-shadow:none; }
  ${P} .title { font-size:1.3em; font-weight:600; letter-spacing:-.025em; line-height:1.12; }
  ${P} .speaker-btn { height:28px; border-radius:10px; background:#232d2a; color:#f1f5f2; }
  ${P} .controls .play { width:58px; border-radius:17px; background: var(--mh-accent); color:${INK}; }
  ${P} .controls .play:hover { background: var(--mh-accent); }
  ${P} .bar, ${P} .bar .fill { border-radius:3px; }
  ${P} .bar { height:6px; background:#232d2a; }
  ${P} .bar .fill { background:#f1f5f2; }
  ${P} .volume input { --fill:#a3afa9; --rest:#2b3633; }
  ${P} .speakers { background:#101715; -webkit-backdrop-filter:none; backdrop-filter:none; }
  ${P} .sp.current { background:#232d2a; }
  ${P} .tab.on { background:#f1f5f2; color:${INK}; }
  ${P} .tile { background:#232d2a; border:0; border-radius:14px; -webkit-backdrop-filter:none; backdrop-filter:none; }
  ${P} .tile .cover { box-shadow:none; }
  ${P} .tile .cover.plain { background:#101715; }
  ${P} .tile.on, ${P} .tile.starting { background: var(--mh-accent); color:${INK}; }
  ${P} .tile.on .ts, ${P} .tile.starting .ts, ${P} .tile.on .badge, ${P} .tile.starting .badge { color:${INK}; }
`;

export const SHORTCUTS_PIGMENT = `
  ${P} button { border:0; box-shadow:none; -webkit-backdrop-filter:none; backdrop-filter:none; background: var(--deep); color:#fff; }
  ${P} button ha-icon { color: var(--tint); }
  ${P} button i { background: var(--tint); }
`;

export const SHOPPING_PIGMENT = `
  ${P} { --ring-in:#0d1211; }
  ${P} .find, ${P} .rail, ${P} .side, ${P} .group, ${P} .empty { border:0; box-shadow:none; -webkit-backdrop-filter:none; backdrop-filter:none; }
  ${P} .group { background: var(--deep); color:#fff; --plate: rgba(255,255,255,.1); }
  ${P} .group h2 { color: var(--tint); font-weight:500; }
  ${P} .basket { background: var(--card-background-color); color: var(--h-text); }
  ${P} .basket h2 { color: var(--h-text); }
`;
