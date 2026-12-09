// Label placement that keeps text off the walls (pure geometry, plan units = cm).

const CHAR_W = 0.6; // average glyph width of the label font, in ems
const LINE_H = 1.2;

export function pointInPolygon([x, y], pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Distance from p along unit direction d to the polygon outline.
function rayDistance(p, d, pts) {
  let best = Infinity;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const ax = pts[j][0], ay = pts[j][1];
    const ex = pts[i][0] - ax, ey = pts[i][1] - ay;
    const den = d[0] * ey - d[1] * ex;
    if (Math.abs(den) < 1e-9) continue;
    const wx = ax - p[0], wy = ay - p[1];
    const t = (wx * ey - wy * ex) / den;
    const u = (wx * d[1] - wy * d[0]) / den;
    if (t > 0 && u >= 0 && u <= 1) best = Math.min(best, t);
  }
  return best;
}

function segmentsCross(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
}

// Is the box (centre p, half sizes hw along u, hh across) inside the room?
function boxFits(p, u, hw, hh, pts) {
  const v = [-u[1], u[0]];
  const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [p[0] + u[0] * hw * a + v[0] * hh * b, p[1] + u[1] * hw * a + v[1] * hh * b]);
  if (!c.every((q) => pointInPolygon(q, pts))) return false;
  for (let k = 0; k < 4; k++) {
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      if (segmentsCross(c[k], c[(k + 1) % 4], pts[j], pts[i])) return false;
    }
  }
  return true;
}

// Ways to lay out a name: one line, or two lines split at a space.
export function labelLines(name) {
  const words = String(name).trim().split(/\s+/);
  const out = [[words.join(' ')]];
  for (let i = 1; i < words.length; i++) out.push([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
  return out;
}

// Where and how big to write a room's name so that it stays inside the room,
// clear of its walls. Tries every spot on a grid, horizontal and vertical text,
// one or two lines; prefers big, horizontal, one-line text near the room centre.
// Returns { x, y, size, angle (0 or -90), lines }.
export function roomLabelLayout(room, { max = 26, min = 11, margin = 14 } = {}) {
  const pts = room.points;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const centre = room.center || [(x0 + x1) / 2, (y0 + y1) / 2];
  const N = 14;
  const cands = [];
  if (pointInPolygon(centre, pts)) cands.push(centre);
  for (let i = 1; i < N; i++) {
    for (let j = 1; j < N; j++) {
      const p = [x0 + ((x1 - x0) * i) / N, y0 + ((y1 - y0) * j) / N];
      if (pointInPolygon(p, pts)) cands.push(p);
    }
  }
  const diag = Math.hypot(x1 - x0, y1 - y0) || 1;
  let best = null;
  for (const angle of [0, -90]) {
    const u = angle ? [0, -1] : [1, 0];
    const v = [-u[1], u[0]];
    for (const lines of labelLines(room.name || '')) {
      const chars = Math.max(...lines.map((l) => l.length), 1);
      for (const p of cands) {
        const hw = Math.min(rayDistance(p, u, pts), rayDistance(p, [-u[0], -u[1]], pts)) - margin;
        const hh = Math.min(rayDistance(p, v, pts), rayDistance(p, [-v[0], -v[1]], pts)) - margin;
        if (hw <= 0 || hh <= 0) continue;
        let size = Math.min(max, (2 * hw) / (chars * CHAR_W), (2 * hh) / (lines.length * LINE_H));
        while (size > min * 0.6 && !boxFits(p, u, (size * chars * CHAR_W) / 2 + margin * 0.5, (size * lines.length * LINE_H) / 2 + margin * 0.5, pts)) size *= 0.9;
        // Horizontal and single-line text read better: they win unless clearly smaller.
        const score = size * (angle ? 0.8 : 1) * (lines.length > 1 ? 0.85 : 1) - (Math.hypot(p[0] - centre[0], p[1] - centre[1]) / diag) * 3;
        if (!best || score > best.score) best = { score, x: p[0], y: p[1], size, angle, lines };
      }
    }
  }
  if (!best) return { x: centre[0], y: centre[1], size: min, angle: 0, lines: [room.name || ''] };
  return {
    x: Math.round(best.x * 10) / 10,
    y: Math.round(best.y * 10) / 10,
    size: Math.round(Math.max(min, Math.min(max, best.size)) * 10) / 10,
    angle: best.angle,
    lines: best.lines,
  };
}

// Does the axis-aligned box [x0, y0, x1, y1] touch the wall (a thick segment)?
function wallHitsBox(w, [bx0, by0, bx1, by1]) {
  const t = (w.thickness || 10) / 2;
  const x0 = bx0 - t, y0 = by0 - t, x1 = bx1 + t, y1 = by1 + t;
  // Liang–Barsky clip of the wall's centre line against the grown box.
  let a = 0, b = 1;
  const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
  for (const [p, q] of [[-dx, w.x1 - x0], [dx, x1 - w.x1], [-dy, w.y1 - y0], [dy, y1 - w.y1]]) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) a = Math.max(a, r);
      else b = Math.min(b, r);
      if (a > b) return false;
    }
  }
  return true;
}

// Which side of a badge its small label (temperature, %, …) should go so it does
// not sit on a wall and stays inside `bounds` ({ x, y, w, h }, optional).
// All sizes in plan units. Returns 'below', 'above', 'right' or 'left'.
export function badgeLabelSide({ x, y, r, w, h, gap }, walls, bounds) {
  const boxes = {
    below: [x - w / 2, y + r + gap, x + w / 2, y + r + gap + h],
    above: [x - w / 2, y - r - gap - h, x + w / 2, y - r - gap],
    right: [x + r + gap, y - h / 2, x + r + gap + w, y + h / 2],
    left: [x - r - gap - w, y - h / 2, x - r - gap, y + h / 2],
  };
  const inside = ([x0, y0, x1, y1]) => !bounds
    || (x0 >= bounds.x && y0 >= bounds.y && x1 <= bounds.x + bounds.w && y1 <= bounds.y + bounds.h);
  for (const side of Object.keys(boxes)) {
    if (inside(boxes[side]) && !(walls || []).some((wall) => wallHitsBox(wall, boxes[side]))) return side;
  }
  return 'below';
}
