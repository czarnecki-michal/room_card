// Pure functions turning plan.json (cm, Sweet Home 3D coordinates) into SVG.
import { roomLabelLayout } from './labels.js';

export function viewBox(plan, padding = 30) {
  const b = plan.bounds;
  return {
    x: b.minX - padding,
    y: b.minY - padding,
    w: b.maxX - b.minX + 2 * padding,
    h: b.maxY - b.minY + 2 * padding,
  };
}

export function toPercent(vb, x, y) {
  return { left: ((x - vb.x) / vb.w) * 100, top: ((y - vb.y) / vb.h) * 100 };
}

const n = (v) => Math.round(v * 10) / 10;

export function wallPath(wall) {
  const start = `M${n(wall.x1)} ${n(wall.y1)}`;
  if (!wall.arc) return `${start} L${n(wall.x2)} ${n(wall.y2)}`;
  const chord = Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1);
  const radius = chord / (2 * Math.sin(Math.abs(wall.arc) / 2));
  const large = Math.abs(wall.arc) > Math.PI ? 1 : 0;
  const sweep = wall.arc > 0 ? 1 : 0;
  return `${start} A${n(radius)} ${n(radius)} 0 ${large} ${sweep} ${n(wall.x2)} ${n(wall.y2)}`;
}

export function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const deg = (rad) => n((rad * 180) / Math.PI);

function rotatedRect(item, cls) {
  const x = n(item.x - item.width / 2);
  const y = n(item.y - item.depth / 2);
  const rot = item.angle ? ` transform="rotate(${deg(item.angle)} ${n(item.x)} ${n(item.y)})"` : '';
  return `<rect class="${cls}" x="${x}" y="${y}" width="${n(item.width)}" height="${n(item.depth)}"${rot}/>`;
}

function openingLine(o) {
  const dx = (Math.cos(o.angle || 0) * o.width) / 2;
  const dy = (Math.sin(o.angle || 0) * o.width) / 2;
  return `<line class="${o.kind === 'window' ? 'window' : 'door'}" x1="${n(o.x - dx)}" y1="${n(o.y - dy)}" x2="${n(o.x + dx)}" y2="${n(o.y + dy)}"/>`;
}

export function pointInPolygon(points, x, y) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function findRoom(plan, x, y) {
  return plan.rooms.find((r) => pointInPolygon(r.points, x, y)) || null;
}

function roomPath(r) {
  return 'M' + r.points.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L') + ' Z';
}

// glows: [{ id, x, y }] — soft light circles clipped to the room containing (x, y).
function renderGlows(plan, glows) {
  const defs = [];
  const clips = new Set();
  const circles = glows.map((g, i) => {
    const room = findRoom(plan, g.x, g.y);
    let r = 250;
    let clip = '';
    if (room) {
      const xs = room.points.map((p) => p[0]);
      const ys = room.points.map((p) => p[1]);
      r = Math.max(150, Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 0.75);
      if (!clips.has(room.id)) {
        clips.add(room.id);
        defs.push(`<clipPath id="clip-${escapeHtml(room.id)}"><path d="${roomPath(room)}"/></clipPath>`);
      }
      clip = ` clip-path="url(#clip-${escapeHtml(room.id)})"`;
    }
    defs.push(
      `<radialGradient id="glow-${i}"><stop offset="0" stop-color="rgb(255,196,107)" stop-opacity="1"/>` +
        `<stop offset="1" stop-color="rgb(255,196,107)" stop-opacity="0"/></radialGradient>`,
    );
    return `<circle class="glow" data-entity="${escapeHtml(g.id)}" cx="${n(g.x)}" cy="${n(g.y)}" r="${n(r)}" fill="url(#glow-${i})" opacity="0"${clip}/>`;
  });
  return { defs: defs.join(''), circles: circles.join('') };
}

export function renderPlanSvg(plan, { padding = 30, glows = [] } = {}) {
  const vb = viewBox(plan, padding);
  const rooms = plan.rooms
    .map((r) => `<path class="room" data-room-id="${escapeHtml(r.id)}" d="${roomPath(r)}"/>`)
    .join('');
  const glow = renderGlows(plan, glows);
  const furniture = (plan.furniture || []).map((f) => rotatedRect(f, 'furniture')).join('');
  const walls = (plan.walls || [])
    .map((w) => `<path class="wall" d="${wallPath(w)}" stroke-width="${n(w.thickness)}"/>`)
    .join('');
  const openings = (plan.openings || []).map(openingLine).join('');
  const labels = plan.rooms
    .filter((r) => r.name)
    .map((r) => {
      const l = roomLabelLayout(r);
      const rot = l.angle ? ` transform="rotate(${l.angle} ${n(l.x)} ${n(l.y)})"` : '';
      const first = -((l.lines.length - 1) * 1.2) / 2;
      const text = l.lines.length === 1 ? escapeHtml(l.lines[0])
        : l.lines.map((line, i) => `<tspan x="${n(l.x)}" dy="${i ? 1.2 : first}em">${escapeHtml(line)}</tspan>`).join('');
      return `<text class="room-label" data-room-id="${escapeHtml(r.id)}" x="${n(l.x)}" y="${n(l.y)}" style="font-size:${l.size}px"${rot}>${text}</text>`;
    })
    .join('');
  return (
    `<svg class="plan" xmlns="http://www.w3.org/2000/svg" viewBox="${n(vb.x)} ${n(vb.y)} ${n(vb.w)} ${n(vb.h)}" preserveAspectRatio="xMidYMid meet">` +
    (glow.defs ? `<defs>${glow.defs}</defs>` : '') +
    `<g class="rooms">${rooms}</g><g class="glows">${glow.circles}</g><g class="furniture">${furniture}</g>` +
    `<g class="walls">${walls}</g><g class="openings">${openings}</g>` +
    `<g class="labels">${labels}</g></svg>`
  );
}
