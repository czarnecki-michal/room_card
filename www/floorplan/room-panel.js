// The room panel of the 3D view: once the camera flies into a room, the devices in it as compact
// rows with their state and the controls used most (a speaker's track and transport, a light's
// switch and brightness, a thermostat's −/+…). A tap on the name opens the device's full popup.
import { escapeHtml } from './plan-render.js';
import { moduleFor } from './modules/registry.js';
import { nowPlaying } from './modules/speaker.js';
import { lightCaps, lightGlow } from './modules/light.js';
import { climateInfo } from './modules/climate.js';
import { fanInfo, humidifierInfo, currentHumidity, modeName } from './modules/air.js';
import { vacuumInfo } from './modules/vacuum.js';
import { applianceInfo, applianceModule } from './modules/appliance.js';
import { deviceSiblings, findSensor } from './modules/device.js';
import { pmColor } from './modules/hero.js';
import { safeImageUrl } from './image-url.js';

export const PANEL_STYLE = `
  .ebubs { position:absolute; inset:0; pointer-events:none; z-index:3; overflow:hidden; }
  .ebub { position:absolute; left:0; top:0; width:max-content; max-width:150px; box-sizing:border-box; padding:4px 5px 4px 9px;
          border-radius:11px; pointer-events:auto; color:#e6e9ee; font: 11px/1.25 system-ui, sans-serif;
          background: rgba(22,27,35,.7); -webkit-backdrop-filter: blur(10px) saturate(1.4); backdrop-filter: blur(10px) saturate(1.4);
          border:1px solid rgba(255,255,255,.12); box-shadow: 0 4px 14px rgba(0,0,0,.35); animation: eb-in .3s ease both; }
  .ebub[hidden] { display:none; }
  @keyframes eb-in { from { opacity:0; } }
  .rp-row { display:grid; grid-template-columns: minmax(0,1fr) auto; gap:2px 6px; align-items:center; }
  .ebub:has(.rp-row.on) { border-color: color-mix(in srgb, var(--c, #4fa3ff) 50%, transparent); }
  .rp-ic, .rp-extra { display:none; }
  .rp-txt { min-width:0; cursor:pointer; }
  .rp-name { font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:100px; }
  .rp-st { font-size:10px; color:#9aa4b1; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:100px; }
  .rp-ctl { display:flex; align-items:center; gap:3px; }
  .rp-ctl button { width:22px; height:22px; border-radius:50%; border:0; cursor:pointer; color:#e6e9ee; font-size:12px;
                   background: rgba(255,255,255,.1); display:flex; align-items:center; justify-content:center; --mdc-icon-size:13px; padding:0; }
  .rp-ctl button.main { background: var(--primary-color, #4fa3ff); color:#fff; }
  .rp-ctl button.sec { display:none; }
  .rp-ctl .v { min-width:2.6ch; text-align:center; font-weight:600; font-size:11px; }
  .rp-sw { width:28px; height:16px; border-radius:8px; border:0; cursor:pointer; position:relative; padding:0;
           background: rgba(255,255,255,.18); transition: background .2s; }
  .rp-sw::after { content:''; position:absolute; top:2px; left:2px; width:12px; height:12px; border-radius:50%; background:#fff; transition: transform .2s; }
  .rp-sw.on { background: var(--c, var(--primary-color, #4fa3ff)); }
  .rp-sw.on::after { transform: translateX(12px); }
  .rp-bar { grid-column: 1 / -1; height:3px; border-radius:2px; background: rgba(255,255,255,.1); overflow:hidden; }
  .rp-bar i { display:block; height:100%; background: var(--c, #38bdf8); border-radius:2px; transition: width .6s; }
`;

const nameOf = (conf, st) => conf.name || (st && st.attributes.friendly_name) || conf.entity;
const domainOf = (id) => String(id).split('.')[0];

// One row: { key, html } — the key changes when what the row shows changes.
export function panelRow(conf, hass, entityConfs = []) {
  const st = hass && hass.states[conf.entity];
  const id = escapeHtml(conf.entity);
  const mod = moduleFor(conf);
  const badge = mod.badge(st, conf, hass);
  let name = nameOf(conf, st);
  let status = st ? st.state : 'niedostępne';
  let on = !!badge.active;
  let color = badge.color || null;
  let icon = `<div class="rp-ic" data-open="${id}"><ha-icon icon="${escapeHtml(badge.icon)}"></ha-icon></div>`;
  let ctl = '';
  let extra = '';
  const sw = (isOn, c) => `<button class="rp-sw ${isOn ? 'on' : ''}" data-act="toggle" data-id="${id}" ${c ? `style="--c:${escapeHtml(c)}"` : ''} aria-label="Włącz / wyłącz"></button>`;
  const domain = domainOf(conf.entity);
  if (!st) {
    status = 'Nie znaleziono w Home Assistant';
  } else if (domain === 'media_player') {
    const np = nowPlaying(st);
    const vol = Math.round((st.attributes.volume_level || 0) * 100);
    const art = safeImageUrl(np.picture, st);
    if (art) icon = `<div class="rp-ic art" data-open="${id}" style="background-image:url(&quot;${escapeHtml(art)}&quot;)"></div>`;
    status = np.playing || st.state === 'paused' ? [np.title, np.artist].filter(Boolean).join(' · ') : { idle: 'Bezczynny', off: 'Wyłączony', unavailable: 'Niedostępny' }[st.state] || st.state;
    on = np.playing;
    ctl = `<button class="main" data-act="playpause" data-id="${id}" aria-label="Play / pauza"><ha-icon icon="${np.playing ? 'mdi:pause' : 'mdi:play'}"></ha-icon></button>
      <button class="sec" data-act="next" data-id="${id}" aria-label="Następny"><ha-icon icon="mdi:skip-next"></ha-icon></button>`;
    extra = `<div class="rp-extra"><ha-icon icon="mdi:volume-medium" style="--mdc-icon-size:16px;opacity:.6"></ha-icon>
      <input type="range" min="0" max="100" value="${vol}" data-slide="volume" data-id="${id}" aria-label="Głośność"><span class="rp-st">${vol}%</span></div>`;
  } else if (domain === 'light') {
    const a = st.attributes;
    const pct = st.state === 'on' && typeof a.brightness === 'number' ? Math.max(1, Math.round((a.brightness / 255) * 100)) : 0;
    color = lightGlow(st).color;
    status = st.state === 'on' ? (pct ? `Włączone · ${pct}%` : 'Włączone') : 'Wyłączone';
    ctl = sw(st.state === 'on', color);
    if (st.state === 'on' && lightCaps(st).brightness) {
      extra = `<div class="rp-extra" style="--c:${escapeHtml(color)}"><ha-icon icon="mdi:brightness-6" style="--mdc-icon-size:16px;opacity:.6"></ha-icon>
        <input type="range" min="1" max="100" value="${pct || 1}" data-slide="brightness" data-id="${id}" aria-label="Jasność"></div>`;
    }
  } else if (domain === 'climate') {
    const c = climateInfo(st);
    status = `${c.current === null ? '–' : `${String(c.current).replace('.', ',')}°`} · ${c.heating ? 'grzeje' : { off: 'wyłączony', heat: 'grzanie', auto: 'auto' }[c.mode] || c.mode}`;
    color = c.heating ? 'rgb(255,120,60)' : null;
    ctl = c.target === null ? '' : `<button data-act="temp" data-dir="-1" data-id="${id}" aria-label="Mniej">−</button>
      <span class="v">${String(c.target).replace('.', ',')}°</span>
      <button data-act="temp" data-dir="1" data-id="${id}" aria-label="Więcej">+</button>`;
  } else if (domain === 'fan') {
    const f = fanInfo(st);
    const pm = findSensor(deviceSiblings(hass, conf.entity, conf.related), 'pm25');
    const pmV = pm && Number.isFinite(Number(pm.value)) ? Number(pm.value) : null;
    status = [f.on ? 'Pracuje' : 'Wyłączony', f.on && f.preset ? modeName(f.preset) : null, pmV !== null ? `PM2.5 ${Math.round(pmV)} µg` : null].filter(Boolean).join(' · ');
    color = pmV !== null ? pmColor(pmV) : null;
    ctl = sw(f.on, color);
  } else if (domain === 'humidifier') {
    const h = humidifierInfo(st);
    const cur = currentHumidity(hass, conf).value;
    status = [h.on ? 'Pracuje' : 'Wyłączony', cur !== null ? `wilgotność ${Math.round(cur)}%` : null, h.target !== null ? `cel ${h.target}%` : null].filter(Boolean).join(' · ');
    color = '#38bdf8';
    ctl = sw(h.on, color);
  } else if (domain === 'vacuum') {
    const v = vacuumInfo(st);
    status = [v.status, v.battery !== null ? `bateria ${v.battery}%` : null].filter(Boolean).join(' · ');
    ctl = v.cleaning
      ? `<button data-act="vac" data-svc="pause" data-id="${id}" aria-label="Pauza"><ha-icon icon="mdi:pause"></ha-icon></button>
         <button class="sec" data-act="vac" data-svc="return_to_base" data-id="${id}" aria-label="Do stacji"><ha-icon icon="mdi:home-import-outline"></ha-icon></button>`
      : `<button class="main" data-act="vac" data-svc="start" data-id="${id}" aria-label="Start"><ha-icon icon="mdi:play"></ha-icon></button>`;
  } else if (mod === applianceModule) {
    const i = applianceInfo(hass, conf.entity, conf.related);
    status = [i.label, i.running && i.finishAt ? `koniec ${i.finishAt}` : null, i.program && i.running ? i.program : null].filter(Boolean).join(' · ');
    color = i.finished ? '#4ade80' : '#38bdf8';
    if (i.running && i.progress !== null) extra = `<div class="rp-bar" style="--c:${color}"><i style="width:${i.progress}%"></i></div>`;
    ctl = i.running && i.progress !== null ? `<span class="v">${i.progress}%</span>` : '';
  } else {
    if (['switch', 'input_boolean'].includes(domain)) ctl = sw(st.state === 'on');
    const unit = st.attributes.unit_of_measurement;
    status = unit ? `${st.state} ${unit}` : st.state;
    if (badge.label) status = badge.label;
  }
  const html = `<div class="rp-row ${on ? 'on' : ''}" data-entity="${id}" ${color ? `style="--c:${escapeHtml(color)}"` : ''}>
      ${icon}<div class="rp-txt" data-open="${id}"><div class="rp-name">${escapeHtml(name)}</div><div class="rp-st">${escapeHtml(status)}</div></div>
      <div class="rp-ctl">${ctl}</div>${extra}</div>`;
  return { key: html, html };
}
