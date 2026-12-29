// The day's rain on a small map: RainViewer radar frames of the last hour, then the Open-Meteo forecast hour by hour.
// The map is drawn from built-in coasts, borders and cities, so only the rain itself comes from the internet. No keys.
import { escapeHtml } from './common.js';
import { ZOOM, TILE, project } from './mercator.js';
import { loadRain, paintRain, valueAt } from './rain-forecast.js';
import { LAND, BORDERS, CITIES } from './radar-map.js';

const API = 'https://api.rainviewer.com/public/weather-maps.json';
const FRAMES = 6;
const REFRESH = 10 * 60000;

// Tiles that cover a w×h window centred on the point: [{ x, y, left, top }].
export function tilesAround(lat, lon, w, h, z = ZOOM) {
  const n = 2 ** z;
  const [cx, cy] = project(lat, lon, z);
  const px = cx - w / 2;
  const py = cy - h / 2;
  const out = [];
  for (let y = Math.floor(py / TILE); y * TILE < py + h; y += 1) {
    if (y < 0 || y >= n) continue;
    for (let x = Math.floor(px / TILE); x * TILE < px + w; x += 1) {
      out.push({ x: ((x % n) + n) % n, y, left: Math.round(x * TILE - px), top: Math.round(y * TILE - py) });
    }
  }
  return out;
}

// The map of that window as SVG; `labels` = the cities, drawn above the rain.
export function mapSvg(lat, lon, w, h, labels) {
  const [cx, cy] = project(lat, lon);
  const at = (la, lo) => { const [x, y] = project(la, lo); return [x - cx + w / 2, y - cy + h / 2]; };
  const svg = (body) => `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${body}</svg>`;
  if (labels) {
    const placed = [];
    return svg(CITIES.map(([name, la, lo]) => {
      const [x, y] = at(la, lo);
      const width = name.length * 6.5 + 10;
      if (x < 8 || y < 12 || x > w - 8 || y > h - 8) return '';
      const left = x + width > w;
      const box = [left ? x - width : x - 4, y - 9, left ? x + 4 : x + width, y + 9];
      if (placed.some((b) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])) return '';
      placed.push(box);
      return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2"/><text x="${(left ? x - 6 : x + 6).toFixed(1)}" y="${(y + 4).toFixed(1)}"${left ? ' text-anchor="end"' : ''}>${name}</text>`;
    }).join(''));
  }
  const path = (list, close) => list.map((line) => {
    const v = line.split(' ').map(Number);
    let [lo, la] = [0, 0];
    let d = '';
    for (let i = 0; i < v.length; i += 2) {
      lo += v[i]; la += v[i + 1];
      const [x, y] = at(la / 100, lo / 100);
      d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    return d + (close ? 'Z' : '');
  }).join('');
  return svg(`<path class="land" d="${path(LAND, true)}"/><path class="border" d="${path(BORDERS)}"/>`);
}

export function framesOf(json, count = FRAMES) {
  const past = (json && json.radar && json.radar.past) || [];
  if (!json || !/^https:\/\//.test(json.host || '')) return [];
  return past.filter((f) => f && f.path && f.time).slice(-count).map((f) => ({ time: f.time * 1000, base: json.host + f.path }));
}

const HOUR = 3600000;
const hm = (t) => new Date(t).toLocaleTimeString('pl-PL', { hour: 'numeric', minute: '2-digit' });
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

// The slider's steps: radar frames, then forecast hours to 22:00 on the day of the rides (or of today).
export function stepsOf(frames, hours, rides, now = Date.now()) {
  const last = hours.length ? hours[hours.length - 1].time : 0;
  const target = rides.length && rides[0] <= last ? rides[0] : now;
  const until = Math.max(new Date(target).setHours(22, 0, 0, 0), now + 6 * HOUR);
  return [...frames.map((f, i) => ({ kind: 'radar', i, time: f.time })),
    ...hours.map((h, i) => ({ kind: 'forecast', i, time: h.time })).filter((h) => h.time + HOUR > now && h.time <= until)];
}

// The step that shows `time`: the newest radar frame for now, the forecast hour it falls in for later.
export function stepAt(steps, time) {
  const i = steps.findIndex((s) => s.kind === 'forecast' && s.time <= time && time < s.time + HOUR);
  return i;
}
const nowStep = (steps) => { const n = steps.filter((s) => s.kind === 'radar').length; return n ? n - 1 : 0; };

export const RADAR_STYLE = `
  .radar { position:relative; height:240px; border-radius:18px; overflow:hidden; background: color-mix(in srgb, var(--card-background-color, #fff) 78%, var(--h-accent)); }
  .radar .layer { position:absolute; inset:0; }
  .radar .frame { opacity:0; }
  .radar .frame.on { opacity:.75; }
  .radar img { position:absolute; width:256px; height:256px; max-width:none; }
  .radar canvas { position:absolute; inset:0; width:100%; height:100%; opacity:.8; filter:blur(4px); }
  .radar canvas[hidden] { display:none; }
  .radar svg { position:absolute; inset:0; width:100%; height:100%; }
  .radar .land { fill: color-mix(in srgb, var(--card-background-color, #fff) 92%, var(--h-muted)); stroke: var(--h-muted); stroke-width:.8; stroke-opacity:.6; }
  .radar .border { fill:none; stroke: var(--h-muted); stroke-width:1; stroke-dasharray:4 3; }
  .radar circle { fill: var(--h-text); }
  .radar text { font-size:11px; font-weight:500; fill: var(--h-text); paint-order:stroke; stroke: var(--card-background-color, #fff); stroke-width:3px; stroke-linejoin:round; }
  .radar .me { position:absolute; left:50%; top:50%; width:12px; height:12px; margin:-8px 0 0 -8px; border-radius:50%;
               background: var(--h-accent); border:2px solid #fff; box-shadow:0 1px 5px rgba(0,0,0,.4); }
  .radar .time { position:absolute; left:10px; top:10px; padding:4px 10px; border-radius:999px; font-size:.75em; font-weight:600;
                 color:#1d2233; background:rgba(255,255,255,.88); }
  .radar .time:empty { display:none; }
  .radar .by { position:absolute; right:0; bottom:0; padding:2px 7px; border-radius:8px 0 0 0; font-size:10px; color:#3a4054; background:rgba(255,255,255,.8); }
  .radar .by a { color:inherit; }
  .radar .msg { position:absolute; left:10px; right:10px; bottom:26px; text-align:center; font-size:.8em; }
  .map-bar { display:flex; align-items:center; flex-wrap:wrap; gap:8px 10px; margin-top:10px; }
  .map-bar[hidden] { display:none; }
  .map-bar .play { width:40px; height:40px; border-radius:50%; display:flex; align-items:center; justify-content:center; flex:none;
                   color:var(--h-accent-text); background: color-mix(in srgb, var(--h-accent) 18%, transparent); }
  .map-bar input { flex:1; min-width:120px; height:32px; margin:0; accent-color: var(--h-accent); cursor:pointer; }
  .map-bar .jump { display:flex; gap:6px; }
  .map-bar .jump button { min-height:36px; padding:0 13px; border-radius:18px; font-size:.82em; font-weight:600; background: var(--home-tile, rgba(127,127,127,.1)); }
  .map-bar .jump button.on { color:var(--h-accent-text); background: color-mix(in srgb, var(--h-accent) 20%, transparent); }
  .map-bar button:focus-visible { outline:2px solid var(--h-accent); outline-offset:2px; }
  .radar .msg span { padding:5px 11px; border-radius:999px; color:#1d2233; background:rgba(255,255,255,.88); }
`;

// Fills `el` (map and controls) and keeps it running; `rides()` = the start times (ms) of the rides ahead. Returns stop().
export function startRadar(el, { latitude, longitude, rides }) {
  let stopped = false;
  let anim = null;
  let frames = [];
  let rain = null;
  let steps = [];
  let step = 0;
  let follow = true; // stays on "now" until the user picks another time
  let shownFrames = '';
  el.innerHTML = `<div class="radar"></div><div class="map-bar" hidden><button class="play" type="button"><ha-icon></ha-icon></button>
    <input type="range" min="0" step="1" aria-label="Godzina na mapie"><span class="jump"></span></div>`;
  const map = el.querySelector('.radar');
  const bar = el.querySelector('.map-bar');
  const input = bar.querySelector('input');
  const size = [map.clientWidth || 360, map.clientHeight || 240];
  const tiles = tilesAround(latitude, longitude, ...size);
  const imgs = (url) => tiles.map((t) => `<img alt="" src="${escapeHtml(url(t))}" style="left:${t.left}px;top:${t.top}px">`).join('');
  map.innerHTML = `${mapSvg(latitude, longitude, ...size)}<div class="layer frames"></div><canvas hidden></canvas>${mapSvg(latitude, longitude, ...size, true)}
    <div class="me"></div><div class="time"></div><div class="msg"></div>
    <div class="by"><a href="https://www.rainviewer.com/" target="_blank" rel="noopener">RainViewer</a> ·
      <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></div>`;
  const canvas = map.querySelector('canvas');

  const show = (i) => {
    step = Math.max(0, Math.min(steps.length - 1, i));
    const s = steps[step];
    if (!s) return;
    const radar = s.kind === 'radar';
    map.querySelectorAll('.frame').forEach((l, k) => l.classList.toggle('on', radar && k === s.i));
    canvas.hidden = radar;
    let label = `Radar ${hm(s.time)}`;
    if (!radar) {
      const { values } = rain.hours[s.i];
      paintRain(canvas, rain.grid, values, ...size);
      const here = Math.round(valueAt(rain.grid, values, size[0] / 2, size[1] / 2) * 10) / 10;
      const day = sameDay(s.time, Date.now()) ? '' : `${new Date(s.time).toLocaleDateString('pl-PL', { weekday: 'short' })} `;
      label = `Prognoza ${day}${hm(s.time)} · u ciebie ${here ? `${here.toLocaleString('pl-PL')} mm` : 'sucho'}`;
    }
    map.querySelector('.time').textContent = label;
    input.value = String(step);
    input.setAttribute('aria-valuetext', label);
    bar.querySelectorAll('.jump button').forEach((b) => b.classList.toggle('on', Number(b.dataset.i) === step));
  };

  const pause = () => { clearInterval(anim); anim = null; playIcon(); };
  function playIcon() {
    bar.querySelector('.play ha-icon').setAttribute('icon', anim ? 'mdi:pause' : 'mdi:play');
    bar.querySelector('.play').setAttribute('aria-label', anim ? 'Zatrzymaj' : 'Odtwórz dzień');
  }
  const play = () => {
    follow = false;
    if (step >= steps.length - 1) show(0);
    anim = setInterval(() => { if (step >= steps.length - 1) pause(); else show(step + 1); }, 700);
    playIcon();
  };
  bar.querySelector('.play').addEventListener('click', () => (anim ? pause() : play()));
  input.addEventListener('input', () => { pause(); follow = false; show(Number(input.value)); });

  // Puts new data on the slider without moving the time that is being looked at.
  const refreshSteps = () => {
    const at = steps[step];
    const ahead = rides();
    steps = stepsOf(frames, rain ? rain.hours : [], ahead);
    bar.hidden = steps.length < 2;
    if (!steps.length) return;
    input.max = String(steps.length - 1);
    const jumps = [['Teraz', nowStep(steps)], ...ahead.map((t) => [hm(t), stepAt(steps, t)])].filter(([, i]) => i >= 0);
    const jump = bar.querySelector('.jump');
    jump.innerHTML = jumps.map(([name, i]) => `<button type="button" data-i="${i}">${escapeHtml(name)}</button>`).join('');
    jump.querySelectorAll('button').forEach((b, k) => b.addEventListener('click', () => { pause(); follow = k === 0; show(Number(b.dataset.i)); }));
    const same = at && !follow ? steps.findIndex((s) => s.kind === at.kind && s.time === at.time) : -1;
    show(same >= 0 ? same : nowStep(steps));
  };

  const loadRadar = async () => {
    const res = await fetch(API);
    if (!res.ok) throw new Error(`RainViewer ${res.status}`);
    const next = framesOf(await res.json());
    if (stopped || !next.length || next[next.length - 1].base === shownFrames) return;
    frames = next;
    shownFrames = frames[frames.length - 1].base;
    map.querySelector('.frames').innerHTML = frames.map((f) => `<div class="layer frame">${imgs((t) => `${f.base}/256/${ZOOM}/${t.x}/${t.y}/2/1_1.png`)}</div>`).join('');
    map.querySelectorAll('.frame img').forEach((i) => i.addEventListener('error', () => i.remove()));
  };
  const loadForecast = async () => {
    const next = await loadRain(latitude, longitude, ...size);
    if (!stopped) rain = next;
  };
  // Each source shows up as soon as it answers; one of them failing leaves the other working.
  const load = async () => {
    await Promise.all([loadRadar, loadForecast].map((f) => f().then(() => { if (!stopped) refreshSteps(); })
      .catch((err) => console.warn('home-commute-card:', err.message))));
    if (stopped) return;
    const text = !frames.length && !rain ? 'Mapa opadów chwilowo niedostępna' : !rain ? 'Prognoza na mapie chwilowo niedostępna' : '';
    map.querySelector('.msg').innerHTML = text && `<span>${text}</span>`;
  };
  playIcon();
  load();
  const refresh = setInterval(load, REFRESH);
  return () => { stopped = true; clearInterval(anim); clearInterval(refresh); };
}
