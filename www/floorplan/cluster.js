// Grouping of badges that sit close together on screen (pure helpers, no DOM).

// Single-link clustering: two points closer than `dist` end up in the same group,
// and so do chains of them. Returns [{ ids, x, y }] with the centroid, in input order.
export function clusterPoints(points, dist) {
  const parent = points.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y) < dist) {
        parent[find(j)] = find(i);
      }
    }
  }
  const groups = new Map();
  points.forEach((p, i) => {
    const root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(p);
  });
  return [...groups.values()].map((members) => ({
    ids: members.map((p) => p.id),
    x: members.reduce((s, p) => s + p.x, 0) / members.length,
    y: members.reduce((s, p) => s + p.y, 0) / members.length,
  }));
}

// Radius of the ring an opened group spreads its members on: badges `gap` px apart,
// at least `min` (just clear of the blob in the middle, so they stay close to it).
export function ringRadius(n, gap = 44, min = 40) {
  return Math.max(min, (n * gap) / (2 * Math.PI));
}

// Ring slots for the members of a group around (cx, cy). Members keep their
// angular order around the centroid, so an icon on the left stays on the left.
// `bounds` ({ w, h, pad }) pulls the ring centre inside the frame.
export function ringPositions(members, cx, cy, r, bounds) {
  let ox = cx;
  let oy = cy;
  if (bounds) {
    const pad = bounds.pad || 0;
    ox = Math.min(Math.max(cx, r + pad), Math.max(r + pad, bounds.w - r - pad));
    oy = Math.min(Math.max(cy, r + pad), Math.max(r + pad, bounds.h - r - pad));
  }
  const angleOf = (m) => (m.x === cx && m.y === cy ? -Math.PI / 2 : Math.atan2(m.y - cy, m.x - cx));
  const order = members.map((m, i) => ({ i, a: angleOf(m) })).sort((p, q) => p.a - q.a);
  const step = (2 * Math.PI) / members.length;
  const start = members.length === 2 ? order[0].a : -Math.PI / 2;
  const out = new Array(members.length);
  order.forEach(({ i }, k) => {
    const a = start + k * step;
    out[i] = { x: ox + r * Math.cos(a), y: oy + r * Math.sin(a) };
  });
  return out;
}

// One step of a damped spring (per axis). Returns true while still moving.
export function springStep(s, target, k = 0.14, damping = 0.76) {
  s.vx = (s.vx + (target.x - s.x) * k) * damping;
  s.vy = (s.vy + (target.y - s.y) * k) * damping;
  s.x += s.vx;
  s.y += s.vy;
  return Math.abs(s.vx) + Math.abs(s.vy) > 0.05 || Math.hypot(target.x - s.x, target.y - s.y) > 0.3;
}
