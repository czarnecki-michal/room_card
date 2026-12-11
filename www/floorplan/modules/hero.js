// The big round gauge at the top of a device popup: a ring for the main reading (PM2.5, humidity,
// battery, programme progress) with an animated icon, and the key facts next to it.
import { escapeHtml } from '../plan-render.js';

export const HERO_STYLE = `
  .hero { display:flex; align-items:center; gap:16px; margin:12px 0 4px; }
  .ring { position:relative; width:112px; height:112px; flex:none; }
  .ring svg { width:100%; height:100%; transform: rotate(-90deg); overflow:visible; }
  .ring .track { fill:none; stroke: rgba(255,255,255,.08); stroke-width:9; }
  .ring .val { fill:none; stroke: var(--ring, #4fa3ff); stroke-width:9; stroke-linecap:round;
               transition: stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1), stroke .6s ease;
               filter: drop-shadow(0 0 6px var(--ring, #4fa3ff)); }
  .ring .mid { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center;
               text-align:center; line-height:1.05; }
  .ring .mid ha-icon { --mdc-icon-size:22px; color: var(--ring, #4fa3ff); margin-bottom:2px; }
  .ring .big { font-size:1.55rem; font-weight:600; letter-spacing:-.02em; }
  .ring .big small { font-size:.7rem; font-weight:500; opacity:.7; margin-left:1px; }
  .ring .cap { font-size:.62rem; text-transform:uppercase; letter-spacing:.08em; opacity:.6; margin-top:2px; }
  .facts { flex:1; min-width:0; display:flex; flex-direction:column; gap:6px; }
  .fact { display:flex; align-items:center; gap:8px; font-size:.82rem; min-width:0; }
  .fact ha-icon { --mdc-icon-size:16px; opacity:.7; flex:none; }
  .fact span { opacity:.7; flex:1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .fact b { font-weight:600; white-space:nowrap; }
  .fact.warn { color:#fbbf24; }
  .fact.warn span { opacity:1; }
  /* Glow behind the ring while the device works. */
  .ring.live::before { content:''; position:absolute; inset:8px; border-radius:50%; background: var(--ring, #4fa3ff);
                       opacity:.14; filter: blur(14px); animation: hero-breathe 3s ease-in-out infinite; }
  @keyframes hero-breathe { 50% { opacity:.28; transform: scale(1.06); } }
  /* Particles: air rising (purifier), bubbles (dishwasher), drops (humidifier). */
  .fx { position:absolute; inset:14px; border-radius:50%; overflow:hidden; pointer-events:none; }
  .fx i { position:absolute; bottom:-8px; width:5px; height:5px; border-radius:50%; background: var(--ring, #4fa3ff);
          opacity:0; animation: hero-rise 2.8s linear infinite; }
  .fx.bubbles i { width:8px; height:8px; background:none; border:1.5px solid var(--ring, #4fa3ff); }
  .fx.drops i { width:4px; height:7px; border-radius:50% 50% 50% 50% / 60% 60% 40% 40%; }
  .fx.snow i { top:-8px; bottom:auto; width:6px; height:6px; background:#e0f2fe; box-shadow:0 0 6px var(--ring, #4fa3ff);
               animation-name: hero-fall; animation-duration:3.2s; }
  @keyframes hero-fall { 0% { transform: translate(0, 0) scale(.6); opacity:0; } 20% { opacity:.85; }
                         100% { transform: translate(8px, 96px) scale(1); opacity:0; } }
  .fx i:nth-child(1) { left:22%; animation-delay:0s; }
  .fx i:nth-child(2) { left:42%; animation-delay:.7s; }
  .fx i:nth-child(3) { left:62%; animation-delay:1.4s; }
  .fx i:nth-child(4) { left:78%; animation-delay:2.1s; }
  .fx i:nth-child(5) { left:32%; animation-delay:1.05s; }
  @keyframes hero-rise { 0% { transform: translateY(0) scale(.6); opacity:0; } 20% { opacity:.7; }
                         100% { transform: translateY(-96px) scale(1.1); opacity:0; } }
  /* Water level: a wave filling the ring from below. */
  .water { position:absolute; inset:14px; border-radius:50%; overflow:hidden; pointer-events:none; }
  .water i { position:absolute; left:-50%; width:200%; height:200%; top: calc(100% - var(--lvl, 0%));
             background: rgba(56,189,248,.22); border-radius:40%; animation: hero-wave 6s linear infinite; }
  @keyframes hero-wave { to { transform: rotate(360deg); } }
  /* Robot sweeping: a comet circling the ring. */
  .sweep { position:absolute; inset:0; border-radius:50%; pointer-events:none;
           background: conic-gradient(from 0deg, transparent 0 80%, var(--ring, #4fa3ff) 100%);
           -webkit-mask: radial-gradient(circle, transparent 46px, #000 47px, #000 55px, transparent 56px);
           mask: radial-gradient(circle, transparent 46px, #000 47px, #000 55px, transparent 56px);
           animation: hero-spin 1.6s linear infinite; opacity:.8; }
  @keyframes hero-spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .fx i, .water i, .sweep, .ring.live::before { animation:none; } }
`;

const R = 48;
const C = 2 * Math.PI * R;

// ring: { value 0..1 | null, color, big, unit, caption, icon, live, fx: 'air'|'bubbles'|'drops'|'snow'|null,
//         water: 0..1 | null, sweep: bool }, facts: [{ icon, name, value, warn }]
export function heroHtml(ring, facts = []) {
  const v = ring.value === null || ring.value === undefined ? 0 : Math.max(0, Math.min(1, ring.value));
  const fx = ring.fx ? `<div class="fx ${ring.fx === 'bubbles' ? 'bubbles' : ring.fx === 'drops' ? 'drops' : ring.fx === 'snow' ? 'snow' : ''}">${'<i></i>'.repeat(5)}</div>` : '';
  const water = typeof ring.water === 'number'
    ? `<div class="water" style="--lvl:${Math.round(Math.max(0, Math.min(1, ring.water)) * 100)}%"><i></i></div>` : '';
  return `<div class="hero">
    <div class="ring ${ring.live ? 'live' : ''}" style="--ring:${escapeHtml(ring.color || '#4fa3ff')}">
      ${water}${fx}${ring.sweep ? '<div class="sweep"></div>' : ''}
      <svg viewBox="0 0 112 112"><circle class="track" cx="56" cy="56" r="${R}"/>
        <circle class="val" cx="56" cy="56" r="${R}" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - v)).toFixed(1)}"/></svg>
      <div class="mid">${ring.icon ? `<ha-icon icon="${escapeHtml(ring.icon)}"></ha-icon>` : ''}
        <div class="big">${escapeHtml(ring.big ?? '–')}${ring.unit ? `<small>${escapeHtml(ring.unit)}</small>` : ''}</div>
        ${ring.caption ? `<div class="cap">${escapeHtml(ring.caption)}</div>` : ''}</div>
    </div>
    <div class="facts">${facts.filter(Boolean).map((f) => `<div class="fact ${f.warn ? 'warn' : ''}">
      <ha-icon icon="${escapeHtml(f.icon || 'mdi:information-outline')}"></ha-icon><span>${escapeHtml(f.name)}</span>
      ${f.value === undefined || f.value === null ? '' : `<b>${escapeHtml(f.value)}</b>`}</div>`).join('')}</div>
  </div>`;
}

// Colours of readings.
export function pmColor(pm) {
  if (pm === null || pm === undefined || Number.isNaN(pm)) return '#94a3b8';
  if (pm <= 12) return '#4ade80';
  if (pm <= 35) return '#facc15';
  if (pm <= 55) return '#fb923c';
  return '#f87171';
}

export function pmLabel(pm) {
  if (pm === null || pm === undefined || Number.isNaN(pm)) return '';
  if (pm <= 12) return 'Świetne';
  if (pm <= 35) return 'Dobre';
  if (pm <= 55) return 'Średnie';
  return 'Złe';
}

export function humidityColor(h) {
  if (h === null || h === undefined) return '#94a3b8';
  if (h < 30) return '#fb923c';
  if (h <= 60) return '#38bdf8';
  return '#6366f1';
}

export function batteryColor(b) {
  if (b === null || b === undefined) return '#94a3b8';
  if (b < 20) return '#f87171';
  if (b < 50) return '#facc15';
  return '#4ade80';
}
