// Pure functions turning plan.json (cm, Sweet Home 3D coordinates) into SVG.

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

export function renderPlanSvg(plan, { padding = 30 } = {}) {
  const vb = viewBox(plan, padding);
  const rooms = plan.rooms
    .map((r) => {
      const d = 'M' + r.points.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L') + ' Z';
      return `<path class="room" data-room-id="${escapeHtml(r.id)}" d="${d}"/>`;
    })
    .join('');
  const furniture = (plan.furniture || []).map((f) => rotatedRect(f, 'furniture')).join('');
  const walls = (plan.walls || [])
    .map((w) => `<path class="wall" d="${wallPath(w)}" stroke-width="${n(w.thickness)}"/>`)
    .join('');
  const openings = (plan.openings || []).map(openingLine).join('');
  const labels = plan.rooms
    .filter((r) => r.name)
    .map(
      (r) =>
        `<text class="room-label" x="${n(r.center[0])}" y="${n(r.center[1])}">${escapeHtml(r.name)}</text>`,
    )
    .join('');
  return (
    `<svg class="plan" xmlns="http://www.w3.org/2000/svg" viewBox="${n(vb.x)} ${n(vb.y)} ${n(vb.w)} ${n(vb.h)}" preserveAspectRatio="xMidYMid meet">` +
    `<g class="rooms">${rooms}</g><g class="furniture">${furniture}</g>` +
    `<g class="walls">${walls}</g><g class="openings">${openings}</g>` +
    `<g class="labels">${labels}</g></svg>`
  );
}
