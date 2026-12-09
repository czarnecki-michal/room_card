// Light 3D view: walls extruded from plan.json, with openings, at a chosen height
// ("Sims style": high / medium / low walls). Pure geometry here; the card renders it with CSS 3D.

export const WALL_LEVELS = { high: 1, medium: 0.38, low: 0.12 };
export const LEVEL_NAMES = { high: 'Wysokie', medium: 'Średnie', low: 'Niskie' };

// Vertical extent of an opening in cm: doors and balcony windows reach the floor.
// An explicit { bottom, top } (the twin reads it from Sweet Home) wins over the guess.
export function openingSpan(o, wallHeight) {
  if (typeof o.bottom === 'number' && typeof o.top === 'number') return { bottom: o.bottom, top: Math.min(o.top, wallHeight) };
  const name = String(o.name || '').toLowerCase();
  if (o.kind === 'door' || /balkon|drzwi|door/.test(name)) return { bottom: 0, top: Math.min(210, wallHeight * 0.85) };
  return { bottom: 90, top: Math.min(220, wallHeight * 0.9) };
}

// Openings that sit in this wall, as intervals along it: [{ from, to, bottom, top, glass }].
export function wallOpenings(wall, openings, wallHeight) {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const len = Math.hypot(dx, dy);
  if (!len) return [];
  const ux = dx / len;
  const uy = dy / len;
  const out = [];
  for (const o of openings || []) {
    const t = (o.x - wall.x1) * ux + (o.y - wall.y1) * uy;
    const dist = Math.abs((o.x - wall.x1) * -uy + (o.y - wall.y1) * ux);
    if (dist > Math.max(wall.thickness || 0, o.depth || 0) / 2 + 12) continue;
    if (t < -o.width / 2 || t > len + o.width / 2) continue;
    const from = Math.max(0, t - o.width / 2);
    const to = Math.min(len, t + o.width / 2);
    if (to - from < 5) continue;
    const span = openingSpan(o, wallHeight);
    out.push({ from, to, ...span, glass: o.kind === 'window' });
  }
  return out.sort((a, b) => a.from - b.from);
}

const r1 = (v) => Math.round(v * 10) / 10;

// Solid pieces of every wall, cut at the level's height:
// [{ x, y, angle (rad), length, thickness, z0, z1, glass }] — x/y is the start point in plan cm.
export function wallPieces(plan, level = 'high') {
  const H = plan.wallHeight || 250;
  const cut = H * (WALL_LEVELS[level] || 1);
  const pieces = [];
  for (const w of plan.walls || []) {
    if (w.arc) continue; // curved walls stay flat on the floor
    const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1);
    if (len < 1) continue;
    const height = Math.min(w.height || H, H);
    const angle = Math.atan2(w.y2 - w.y1, w.x2 - w.x1);
    const ux = (w.x2 - w.x1) / len;
    const uy = (w.y2 - w.y1) / len;
    const push = (from, to, z0, z1, glass = false) => {
      z1 = Math.min(z1, cut);
      if (to - from < 0.5 || z1 - z0 < 0.5) return;
      pieces.push({
        x: r1(w.x1 + ux * from), y: r1(w.y1 + uy * from), angle, length: r1(to - from),
        thickness: w.thickness || 10, z0: r1(z0), z1: r1(z1), glass,
      });
    };
    let at = 0;
    for (const o of wallOpenings(w, plan.openings, height)) {
      if (o.from > at) push(at, o.from, 0, height);
      const from = Math.max(o.from, at);
      push(from, o.to, 0, o.bottom);
      push(from, o.to, o.top, height);
      if (o.glass) push(from, o.to, o.bottom, o.top, true);
      at = Math.max(at, o.to);
    }
    push(at, len, 0, height);
  }
  return pieces;
}

// Brightness (0..1) of a wall face whose outward normal points at `normal` (rad, plan coords),
// seen with the plan rotated by `rotDeg`; light comes from the top-left of the screen.
export function faceShade(normal, rotDeg) {
  const screen = normal + (rotDeg * Math.PI) / 180;
  const light = (-3 * Math.PI) / 4;
  return 0.55 + 0.4 * Math.max(0, Math.cos(screen - light));
}

// Scale/translate so the tilted, rotated points [[x, y, z], ...] (px, relative to the scene centre)
// fill a W×H box. Mirrors CSS: perspective(p) translate(tx,ty) scale(s) rotateX(tilt) rotateZ(rot).
export function fitView({ W, H, points, rot = 0, tilt = 50, persp = 1800, margin = 0.9 }) {
  const rz = (rot * Math.PI) / 180;
  const rx = (tilt * Math.PI) / 180;
  let s = 1;
  let tx = 0;
  let ty = 0;
  for (let i = 0; i < 6; i++) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y, z] of points) {
      const x1 = x * Math.cos(rz) - y * Math.sin(rz);
      const y1 = x * Math.sin(rz) + y * Math.cos(rz);
      const y2 = y1 * Math.cos(rx) - z * Math.sin(rx);
      const z2 = y1 * Math.sin(rx) + z * Math.cos(rx);
      const k = persp / (persp - z2 * s);
      const X = (x1 * s + tx) * k;
      const Y = (y2 * s + ty) * k;
      minX = Math.min(minX, X); maxX = Math.max(maxX, X); minY = Math.min(minY, Y); maxY = Math.max(maxY, Y);
    }
    const f = Math.min((W * margin) / (maxX - minX || 1), (H * margin) / (maxY - minY || 1));
    s *= f;
    tx = (tx - (minX + maxX) / 2) * f;
    ty = (ty - (minY + maxY) / 2) * f;
  }
  return { s: Math.round(s * 1000) / 1000, tx: Math.round(tx), ty: Math.round(ty) };
}

// Fit that holds for every rotation at this tilt: one scale and one vertical
// offset, horizontal centre fixed on the pivot. Orbiting then turns the model in
// place instead of zooming and sliding it around at every angle.
export function orbitFit({ W, H, points, tilt = 50, persp = 1800, margin = 0.9, step = 15 }) {
  const rx = (tilt * Math.PI) / 180;
  let s = 1;
  let ty = 0;
  for (let i = 0; i < 6; i++) {
    let halfX = 0, minY = Infinity, maxY = -Infinity;
    for (let rot = 0; rot < 360; rot += step) {
      const rz = (rot * Math.PI) / 180;
      for (const [x, y, z] of points) {
        const x1 = x * Math.cos(rz) - y * Math.sin(rz);
        const y1 = x * Math.sin(rz) + y * Math.cos(rz);
        const y2 = y1 * Math.cos(rx) - z * Math.sin(rx);
        const z2 = y1 * Math.sin(rx) + z * Math.cos(rx);
        const k = persp / (persp - z2 * s);
        halfX = Math.max(halfX, Math.abs(x1 * s * k));
        const Y = (y2 * s + ty) * k;
        minY = Math.min(minY, Y);
        maxY = Math.max(maxY, Y);
      }
    }
    const f = Math.min((W * margin) / (2 * halfX || 1), (H * margin) / (maxY - minY || 1));
    s *= f;
    ty = (ty - (minY + maxY) / 2) * f;
  }
  return { s: Math.round(s * 1000) / 1000, tx: 0, ty: Math.round(ty) };
}
