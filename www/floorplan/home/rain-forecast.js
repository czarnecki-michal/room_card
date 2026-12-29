// Rain forecast for a map window: Open-Meteo values on a grid of points, painted as a smooth layer. No key needed.
import { project, unproject } from './mercator.js';

const API = 'https://api.open-meteo.com/v1/forecast';
const HOUR = 3600000;
// Every point counts as one call against the free limit (10 000 a day per address), so: a coarse grid,
// kept for an hour, across page loads too. Models update every few hours anyway.
const KEEP = HOUR;
const STALE = 6 * HOUR; // still better than nothing when the service refuses
const POINTS = 130;
const STORE = 'home-commute:rain';
const pending = new Map();

// Grid of points over a w×h window centred on the point, a step past its edges.
export function gridAround(lat, lon, w, h, points = POINTS) {
  const step = Math.max(12, Math.ceil(Math.sqrt((w * h) / points)));
  const cols = Math.ceil(w / step) + 1;
  const rows = Math.ceil(h / step) + 1;
  const [cx, cy] = project(lat, lon);
  const x0 = -((cols - 1) * step - w) / 2;
  const y0 = -((rows - 1) * step - h) / 2;
  const at = [];
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) at.push(unproject(cx - w / 2 + x0 + c * step, cy - h / 2 + y0 + r * step));
  return { step, cols, rows, x0, y0, at };
}

// Open-Meteo's answer → [{ time, values }], `time` = the start of the hour. Its sums are for the hour BEFORE each stamp.
export function hoursFrom(json, count) {
  const list = Array.isArray(json) ? json : [json];
  if (list.length !== count || !list[0] || !list[0].hourly || !Array.isArray(list[0].hourly.time)) return [];
  return list[0].hourly.time.map((t, i) => ({ time: t * 1000 - HOUR, values: list.map((p) => Number(p.hourly.precipitation[i]) || 0) }));
}

async function fetchRain(key, grid) {
  let kept = null;
  try { kept = JSON.parse(localStorage.getItem(STORE)); } catch (err) { /* nothing kept */ }
  if (!kept || kept.key !== key || !Array.isArray(kept.hours)) kept = null;
  if (kept && Date.now() - kept.at < KEEP) return kept.hours;
  try {
    const q = (i) => grid.at.map((p) => p[i].toFixed(2)).join(',');
    const res = await fetch(`${API}?latitude=${q(0)}&longitude=${q(1)}&hourly=precipitation&forecast_hours=49&timeformat=unixtime`);
    if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
    const hours = hoursFrom(await res.json(), grid.at.length);
    if (!hours.length) throw new Error('Open-Meteo: empty answer');
    try { localStorage.setItem(STORE, JSON.stringify({ key, at: Date.now(), hours })); } catch (err) { /* private window */ }
    return hours;
  } catch (err) {
    if (kept && Date.now() - kept.at < STALE) return kept.hours;
    throw err;
  }
}

export async function loadRain(lat, lon, w, h) {
  const grid = gridAround(lat, lon, w, h);
  const key = [lat, lon, w, h, grid.at.length].join();
  // Two cards on one page ask once.
  if (!pending.has(key)) pending.set(key, fetchRain(key, grid).finally(() => pending.delete(key)));
  return { grid, hours: await pending.get(key) };
}

// Value at a pixel of the window, between the four grid points around it.
export function valueAt(grid, values, x, y) {
  const gx = Math.max(0, Math.min(grid.cols - 1.001, (x - grid.x0) / grid.step));
  const gy = Math.max(0, Math.min(grid.rows - 1.001, (y - grid.y0) / grid.step));
  const c = Math.floor(gx);
  const r = Math.floor(gy);
  const fx = gx - c;
  const fy = gy - r;
  const v = (i, j) => values[j * grid.cols + i];
  return (v(c, r) * (1 - fx) + v(c + 1, r) * fx) * (1 - fy) + (v(c, r + 1) * (1 - fx) + v(c + 1, r + 1) * fx) * fy;
}

// mm in an hour → colour, close to the radar's own scale.
const SCALE = [[0.05, 136, 221, 238, 0], [0.2, 120, 208, 232, 150], [1, 0, 153, 204, 205], [3, 0, 90, 150, 230], [7, 255, 224, 0, 235], [15, 255, 68, 0, 240]];
export function rainColor(mm) {
  if (!(mm > SCALE[0][0])) return [0, 0, 0, 0];
  for (let i = 1; i < SCALE.length; i += 1) {
    if (mm <= SCALE[i][0]) {
      const [a, b] = [SCALE[i - 1], SCALE[i]];
      const k = (mm - a[0]) / (b[0] - a[0]);
      return [1, 2, 3, 4].map((n) => Math.round(a[n] + (b[n] - a[n]) * k));
    }
  }
  return SCALE[SCALE.length - 1].slice(1);
}

export function paintRain(canvas, grid, values, w, h) {
  const px = 3;
  canvas.width = Math.ceil(w / px);
  canvas.height = Math.ceil(h / px);
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(canvas.width, canvas.height);
  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) img.data.set(rainColor(valueAt(grid, values, (x + 0.5) * px, (y + 0.5) * px)), (y * canvas.width + x) * 4);
  }
  ctx.putImageData(img, 0, 0);
}
