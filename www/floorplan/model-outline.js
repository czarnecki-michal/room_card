// Top-view outlines of Sweet Home 3D furniture models (OBJ / Collada).
// A model is projected onto the floor, rasterised on a small grid and its
// outer contour traced and simplified. The result is normalised to a unit
// square centred on 0 (x along the piece's width, y along its depth, front at +y),
// so the card can scale it to the piece's size like Sweet Home does.

// ---- OBJ ----

export function parseObj(text) {
  const pos = [];
  const tris = [];
  for (const line of text.split('\n')) {
    if (line.startsWith('v ')) {
      const p = line.trim().split(/\s+/);
      pos.push(Number(p[1]), Number(p[2]), Number(p[3]));
    } else if (line.startsWith('f ')) {
      const n = pos.length / 3;
      const idx = line.trim().split(/\s+/).slice(1).map((t) => {
        const i = parseInt(t, 10);
        return i < 0 ? n + i : i - 1;
      });
      for (let k = 1; k + 1 < idx.length; k++) tris.push(idx[0], idx[k], idx[k + 1]);
    }
  }
  return { pos, tris };
}

// ---- tiny XML tree (enough for Collada) ----

export function parseXml(text) {
  const root = { tag: '#root', attrs: {}, children: [], text: '' };
  const stack = [root];
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<!DOCTYPE[^>]*>|<(\/?)([\w:.-]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/g;
  for (const m of text.matchAll(re)) {
    const top = stack[stack.length - 1];
    if (m[5] !== undefined) {
      top.text += m[5];
      continue;
    }
    if (m[2] === undefined) continue;
    if (m[1]) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const attrs = {};
    for (const a of m[3].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = a[2] ?? a[3];
    const node = { tag: m[2].replace(/^.*:/, ''), attrs, children: [], text: '' };
    top.children.push(node);
    if (!m[4]) stack.push(node);
  }
  return root;
}

const kids = (n, tag) => n.children.filter((c) => c.tag === tag);
const kid = (n, tag) => n.children.find((c) => c.tag === tag);
const nums = (s) => s.trim().split(/\s+/).filter(Boolean).map(Number);
function* walk(n) {
  yield n;
  for (const c of n.children) yield* walk(c);
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul(a, b) {
  const o = new Array(16).fill(0);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) for (let k = 0; k < 4; k++) o[r * 4 + c] += a[r * 4 + k] * b[k * 4 + c];
  return o;
}
function nodeMatrix(node) {
  let m = IDENTITY;
  for (const c of node.children) {
    const v = nums(c.text || '');
    if (c.tag === 'matrix' && v.length === 16) m = mul(m, v);
    else if (c.tag === 'translate' && v.length === 3) m = mul(m, [1, 0, 0, v[0], 0, 1, 0, v[1], 0, 0, 1, v[2], 0, 0, 0, 1]);
    else if (c.tag === 'scale' && v.length === 3) m = mul(m, [v[0], 0, 0, 0, 0, v[1], 0, 0, 0, 0, v[2], 0, 0, 0, 0, 1]);
    else if (c.tag === 'rotate' && v.length === 4) {
      const [x, y, z] = v;
      const len = Math.hypot(x, y, z) || 1;
      const [ux, uy, uz] = [x / len, y / len, z / len];
      const a = (v[3] * Math.PI) / 180;
      const cs = Math.cos(a);
      const sn = Math.sin(a);
      const t = 1 - cs;
      m = mul(m, [
        t * ux * ux + cs, t * ux * uy - sn * uz, t * ux * uz + sn * uy, 0,
        t * ux * uy + sn * uz, t * uy * uy + cs, t * uy * uz - sn * ux, 0,
        t * ux * uz - sn * uy, t * uy * uz + sn * ux, t * uz * uz + cs, 0,
        0, 0, 0, 1,
      ]);
    }
  }
  return m;
}

// Triangles of one Collada <mesh>, positions untransformed.
function meshTriangles(mesh) {
  const sources = new Map();
  for (const s of kids(mesh, 'source')) {
    const fa = kid(s, 'float_array');
    const acc = kid(kid(s, 'technique_common') || { children: [] }, 'accessor');
    if (fa) sources.set(s.attrs.id, { data: nums(fa.text), stride: Number((acc && acc.attrs.stride) || 3) });
  }
  const vertices = new Map();
  for (const v of kids(mesh, 'vertices')) {
    const inp = kids(v, 'input').find((i) => i.attrs.semantic === 'POSITION');
    if (inp) vertices.set(v.attrs.id, inp.attrs.source.slice(1));
  }
  const pos = [];
  const tris = [];
  for (const prim of mesh.children) {
    if (!['triangles', 'polylist', 'polygons', 'trifans', 'tristrips'].includes(prim.tag)) continue;
    const inputs = kids(prim, 'input');
    const stride = Math.max(...inputs.map((i) => Number(i.attrs.offset || 0))) + 1;
    const vin = inputs.find((i) => i.attrs.semantic === 'VERTEX');
    if (!vin) continue;
    const src = sources.get(vertices.get(vin.attrs.source.slice(1)) || vin.attrs.source.slice(1));
    if (!src) continue;
    const off = Number(vin.attrs.offset || 0);
    const base = pos.length / 3;
    // Copy the positions this primitive uses (simple: all of them).
    for (let i = 0; i + 2 < src.data.length; i += src.stride) pos.push(src.data[i], src.data[i + 1], src.data[i + 2]);
    const polys = [];
    const ps = kids(prim, 'p').map((p) => nums(p.text));
    if (prim.tag === 'triangles') {
      const p = ps[0] || [];
      for (let i = 0; i + stride * 3 <= p.length; i += stride * 3) polys.push([p[i + off], p[i + stride + off], p[i + 2 * stride + off]]);
    } else if (prim.tag === 'polylist') {
      const vc = nums((kid(prim, 'vcount') || { text: '' }).text);
      const p = ps[0] || [];
      let at = 0;
      for (const n of vc) {
        polys.push(Array.from({ length: n }, (_, k) => p[at + k * stride + off]));
        at += n * stride;
      }
    } else {
      for (const p of ps) polys.push(Array.from({ length: Math.floor(p.length / stride) }, (_, k) => p[k * stride + off]));
    }
    for (const poly of polys) {
      if (prim.tag === 'tristrips') {
        for (let k = 0; k + 2 < poly.length; k++) tris.push(base + poly[k], base + poly[k + 1], base + poly[k + 2]);
      } else {
        for (let k = 1; k + 1 < poly.length; k++) tris.push(base + poly[0], base + poly[k], base + poly[k + 1]);
      }
    }
  }
  return { pos, tris };
}

export function parseCollada(text) {
  const doc = parseXml(text);
  const all = [...walk(doc)];
  const byId = new Map(all.filter((n) => n.attrs.id).map((n) => [n.attrs.id, n]));
  const upNode = all.find((n) => n.tag === 'up_axis');
  const up = upNode ? upNode.text.trim() : 'Y_UP';
  const meshes = new Map();
  const meshOf = (id) => {
    if (!meshes.has(id)) {
      const g = byId.get(id);
      const mesh = g && kid(g, 'mesh');
      meshes.set(id, mesh ? meshTriangles(mesh) : null);
    }
    return meshes.get(id);
  };
  const pos = [];
  const tris = [];
  const addMesh = (m, mat) => {
    const base = pos.length / 3;
    for (let i = 0; i < m.pos.length; i += 3) {
      const [x, y, z] = [m.pos[i], m.pos[i + 1], m.pos[i + 2]];
      pos.push(mat[0] * x + mat[1] * y + mat[2] * z + mat[3], mat[4] * x + mat[5] * y + mat[6] * z + mat[7], mat[8] * x + mat[9] * y + mat[10] * z + mat[11]);
    }
    for (const t of m.tris) tris.push(base + t);
  };
  const visit = (node, parent, depth) => {
    if (depth > 32) return;
    const mat = mul(parent, nodeMatrix(node));
    for (const c of node.children) {
      if (c.tag === 'instance_geometry') {
        const m = meshOf((c.attrs.url || '').slice(1));
        if (m) addMesh(m, mat);
      } else if (c.tag === 'instance_node') {
        const n = byId.get((c.attrs.url || '').slice(1));
        if (n) visit(n, mat, depth + 1);
      } else if (c.tag === 'node') visit(c, mat, depth + 1);
    }
  };
  const sceneRef = all.find((n) => n.tag === 'instance_visual_scene');
  const scene = (sceneRef && byId.get((sceneRef.attrs.url || '').slice(1))) || all.find((n) => n.tag === 'visual_scene');
  if (scene) for (const n of kids(scene, 'node')) visit(n, IDENTITY, 0);
  if (!tris.length) {
    // No scene graph: take every geometry as is.
    for (const g of all.filter((n) => n.tag === 'geometry')) {
      const m = meshOf(g.attrs.id);
      if (m) addMesh(m, IDENTITY);
    }
  }
  if (up === 'Z_UP') {
    for (let i = 0; i < pos.length; i += 3) {
      const y = pos[i + 1];
      pos[i + 1] = pos[i + 2];
      pos[i + 2] = -y;
    }
  } else if (up === 'X_UP') {
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i];
      pos[i] = -pos[i + 1];
      pos[i + 1] = x;
    }
  }
  return { pos, tris };
}

export function parseModel(text) {
  return /<COLLADA[\s>]/.test(text.slice(0, 4000)) ? parseCollada(text) : parseObj(text);
}

// ---- outline ----

// Ramer–Douglas–Peucker on a closed ring.
function simplify(ring, tol) {
  if (ring.length < 4) return ring;
  const rdp = (pts) => {
    if (pts.length < 3) return pts;
    const [a, b] = [pts[0], pts[pts.length - 1]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let best = -1;
    let idx = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs((b[0] - a[0]) * (a[1] - pts[i][1]) - (a[0] - pts[i][0]) * (b[1] - a[1])) / len;
      if (d > best) { best = d; idx = i; }
    }
    if (best <= tol) return [a, b];
    return [...rdp(pts.slice(0, idx + 1)).slice(0, -1), ...rdp(pts.slice(idx))];
  };
  // Split at the point farthest from the first one so both halves are open polylines.
  let far = 0;
  let fd = -1;
  ring.forEach((p, i) => {
    const d = Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]);
    if (d > fd) { fd = d; far = i; }
  });
  const a = rdp(ring.slice(0, far + 1));
  const b = rdp([...ring.slice(far), ring[0]]);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

function ringArea(r) {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return s / 2;
}

// options.rotation: Sweet Home "modelRotation" (9 numbers, row-major), options.mirrored.
// Returns an array of rings [[x, y], …] in -0.5…0.5, or null when the model fills its
// box anyway (a plain rectangle says the same) or cannot be read.
export function modelOutline(model, opts = {}) {
  const r = outline(model, opts);
  return Array.isArray(r) && r.length ? r : null;
}

// What a model looks like from above and in three height bands (bottom, middle, top
// third). Each entry is rings, 'box' (fills its rectangle) or [] (nothing at that height).
// Returns null when every part is a plain box.
export function modelShape(model, opts = {}) {
  const top = outline(model, { ...opts, maxPoints: 40 });
  if (top === null) return null;
  const bands = [[0, 1 / 3], [1 / 3, 2 / 3], [2 / 3, 1]].map((band) => outline(model, { ...opts, band, tol: 1.6, maxPoints: 12 }) ?? []);
  if (top === 'box' && bands.every((b) => b === 'box')) return null;
  return { top, bands };
}

function outline(model, { rotation = null, mirrored = false, aspect = 1, grid = 56, maxFill = 0.95, band = null, tol = 0.7, maxPoints = 40 } = {}) {
  const { pos, tris } = model;
  if (!tris.length) return null;
  const R = rotation && rotation.length === 9 ? rotation : null;
  const n = pos.length / 3;
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  const zs = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let x = pos[i * 3];
    let y = pos[i * 3 + 1];
    let z = pos[i * 3 + 2];
    if (R) [x, y, z] = [R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z];
    xs[i] = mirrored ? -x : x;
    ys[i] = y;
    zs[i] = z;
  }
  // Only vertices used by triangles count for the bounds.
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const t of tris) {
    if (ys[t] < y0) y0 = ys[t];
    if (ys[t] > y1) y1 = ys[t];
    if (xs[t] < x0) x0 = xs[t];
    if (xs[t] > x1) x1 = xs[t];
    if (zs[t] < z0) z0 = zs[t];
    if (zs[t] > z1) z1 = zs[t];
  }
  if (!(x1 > x0) || !(z1 > z0)) return null;
  // Grid with the piece's own proportions (width : depth).
  const W = aspect >= 1 ? grid : Math.max(10, Math.round(grid * aspect));
  const H = aspect >= 1 ? Math.max(10, Math.round(grid / aspect)) : grid;
  const gx = (x) => ((x - x0) / (x1 - x0)) * W;
  const gy = (z) => ((z - z0) / (z1 - z0)) * H;
  const cells = new Uint8Array(W * H);
  const mark = (cx, cy) => {
    const i = Math.min(W - 1, Math.max(0, Math.floor(cx)));
    const j = Math.min(H - 1, Math.max(0, Math.floor(cy)));
    cells[j * W + i] = 1;
  };
  // A band keeps the triangles that reach into that slice of the height.
  const lo = band ? y0 + (y1 - y0) * band[0] + 1e-9 * (y1 - y0) : -Infinity;
  const hi = band ? y0 + (y1 - y0) * band[1] - 1e-9 * (y1 - y0) : Infinity;
  let used = 0;
  for (let t = 0; t + 2 < tris.length; t += 3) {
    if (band) {
      const ta = ys[tris[t]], tb = ys[tris[t + 1]], tc = ys[tris[t + 2]];
      if (Math.max(ta, tb, tc) < lo || Math.min(ta, tb, tc) > hi) continue;
    }
    used++;
    const ax = gx(xs[tris[t]]), ay = gy(zs[tris[t]]);
    const bx = gx(xs[tris[t + 1]]), by = gy(zs[tris[t + 1]]);
    const cx = gx(xs[tris[t + 2]]), cy = gy(zs[tris[t + 2]]);
    // Edges: thin vertical panels project to lines.
    for (const [px, py, qx, qy] of [[ax, ay, bx, by], [bx, by, cx, cy], [cx, cy, ax, ay]]) {
      const steps = Math.ceil(Math.max(Math.abs(qx - px), Math.abs(qy - py)) * 2) + 1;
      for (let s = 0; s <= steps; s++) mark(px + ((qx - px) * s) / steps, py + ((qy - py) * s) / steps);
    }
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(area) < 1e-9) continue;
    const i0 = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const i1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
    const j0 = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const j1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const px = i + 0.5, py = j + 0.5;
        const w0 = (bx - ax) * (py - ay) - (px - ax) * (by - ay);
        const w1 = (cx - bx) * (py - by) - (px - bx) * (cy - by);
        const w2 = (ax - cx) * (py - cy) - (px - cx) * (ay - cy);
        if ((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0)) cells[j * W + i] = 1;
      }
    }
  }
  // Close 1-cell gaps (dilate, then erode).
  const at = (g, i, j) => (i < 0 || j < 0 || i >= W || j >= H ? 0 : g[j * W + i]);
  const dil = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    dil[j * W + i] = at(cells, i, j) || at(cells, i - 1, j) || at(cells, i + 1, j) || at(cells, i, j - 1) || at(cells, i, j + 1) ? 1 : 0;
  }
  const inDil = (i, j) => (i < 0 || j < 0 || i >= W || j >= H ? 1 : dil[j * W + i]); // the frame does not erode
  const solid = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    solid[j * W + i] = dil[j * W + i] && inDil(i - 1, j) && inDil(i + 1, j) && inDil(i, j - 1) && inDil(i, j + 1) ? 1 : 0;
  }
  // Fill holes: everything the outside cannot reach is part of the piece.
  const outside = new Uint8Array(W * H);
  const queue = [];
  for (let i = 0; i < W; i++) queue.push([i, 0], [i, H - 1]);
  for (let j = 0; j < H; j++) queue.push([0, j], [W - 1, j]);
  while (queue.length) {
    const [i, j] = queue.pop();
    if (i < 0 || j < 0 || i >= W || j >= H) continue;
    const k = j * W + i;
    if (outside[k] || solid[k]) continue;
    outside[k] = 1;
    queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  let filled = 0;
  for (let k = 0; k < W * H; k++) {
    solid[k] = outside[k] ? 0 : 1;
    filled += solid[k];
  }
  if (!used) return [];
  if (filled > maxFill * W * H) return 'box'; // a rectangle says it as well
  // Trace boundaries: directed edges with the piece on the left.
  const next = new Map();
  const key = (x, y) => y * (W + 1) + x;
  const add = (ax, ay, bx, by) => {
    const k = key(ax, ay);
    if (!next.has(k)) next.set(k, []);
    next.get(k).push([bx, by]);
  };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    if (!solid[j * W + i]) continue;
    if (!at(solid, i, j - 1)) add(i, j, i + 1, j);
    if (!at(solid, i + 1, j)) add(i + 1, j, i + 1, j + 1);
    if (!at(solid, i, j + 1)) add(i + 1, j + 1, i, j + 1);
    if (!at(solid, i - 1, j)) add(i, j + 1, i, j);
  }
  const rings = [];
  for (const [k0, list] of next) {
    while (list.length) {
      const ring = [[k0 % (W + 1), Math.floor(k0 / (W + 1))]];
      let [x, y] = list.pop();
      let guard = 0;
      while (key(x, y) !== k0 && guard++ < 20000) {
        ring.push([x, y]);
        const out = next.get(key(x, y));
        if (!out || !out.length) break;
        [x, y] = out.pop();
      }
      if (ring.length >= 4 && Math.abs(ringArea(ring)) >= 0.015 * W * H) rings.push(ring);
    }
  }
  if (!rings.length) return [];
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return rings
    .sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a)))
    .slice(0, 6)
    .map((ring) => {
      let s = simplify(ring, tol);
      for (let t = tol * 1.5; s.length > maxPoints; t *= 1.5) s = simplify(ring, t);
      return s.map(([x, y]) => [r3(x / W - 0.5), r3(y / H - 0.5)]);
    });
}
