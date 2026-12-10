// Scene description of a Sweet Home 3D home for the "digital twin" view: everything
// floorplan-twin.js needs to rebuild the home in WebGL, read from Home.xml. Pure data, no three.js.
import { attrs } from './sh3d.js';

// Minimal XML tree: [{ tag, a, children }]. Home.xml is machine written (no CDATA, no mixed text we need).
export function xmlTree(xml) {
  const root = { tag: '#root', a: {}, children: [] };
  const stack = [root];
  for (const m of xml.matchAll(/<(\/?)([A-Za-z][\w:-]*)\b([^>]*?)(\/?)>/g)) {
    const [, closing, tag, body, selfClosing] = m;
    if (closing) {
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const node = { tag, a: attrs(body), children: [] };
    stack[stack.length - 1].children.push(node);
    if (!selfClosing) stack.push(node);
  }
  return root;
}

const num = (a, key, def = 0) => (a[key] === undefined || a[key] === '' ? def : Number(a[key]));

// Sweet Home colours are ARGB hex ("FFE6DDCF"); the alpha byte is not used for display.
export function argb(value) {
  return /^[0-9a-f]{8}$/i.test(value || '') ? `#${value.slice(2).toLowerCase()}` : null;
}

function texture(node) {
  if (!node || !node.a.image) return null;
  return {
    image: node.a.image,
    width: num(node.a, 'width', 100),
    height: num(node.a, 'height', 100),
    scale: num(node.a, 'scale', 1),
    angle: num(node.a, 'angle', 0),
  };
}

const child = (node, tag, attribute) =>
  node.children.find((c) => c.tag === tag && (attribute === undefined || c.a.attribute === attribute));

const PIECE_TAGS = new Set(['pieceOfFurniture', 'light', 'shelfUnit', 'doorOrWindow']);

function piece(node) {
  const a = node.a;
  const p = {
    tag: node.tag,
    name: a.name || '',
    catalog: a.catalogId || '',
    model: a.model || null,
    x: num(a, 'x'), y: num(a, 'y'), elevation: num(a, 'elevation'),
    width: num(a, 'width'), depth: num(a, 'depth'), height: num(a, 'height'),
    angle: num(a, 'angle'),
    rotation: a.modelRotation ? a.modelRotation.trim().split(/\s+/).map(Number) : null,
    mirrored: a.modelMirrored === 'true',
    color: argb(a.color),
    texture: texture(child(node, 'texture')),
    materials: node.children.filter((c) => c.tag === 'material').map((c) => ({
      name: c.a.name,
      color: argb(c.a.color),
      texture: texture(child(c, 'texture')),
    })),
  };
  if (node.tag === 'light') {
    p.power = num(node.a, 'power', 0.5);
    p.sources = node.children.filter((c) => c.tag === 'lightSource').map((c) => ({
      x: num(c.a, 'x', 0.5), y: num(c.a, 'y', 0.5), z: num(c.a, 'z', 0.5), color: argb(c.a.color),
    }));
  }
  if (node.tag === 'doorOrWindow') p.door = !/okno|window/i.test(`${p.name} ${p.catalog}`);
  return p;
}

// { wallHeight, rooms, walls, openings, pieces, camera, bounds }
export function twinData(xml) {
  const root = xmlTree(xml);
  const home = root.children.find((c) => c.tag === 'home') || root;
  const wallHeight = num(home.a, 'wallHeight', 250);
  const rooms = [];
  const walls = [];
  const pieces = [];
  let camera = null;
  let north = 0;
  const xs = [];
  const ys = [];
  const walk = (node) => {
    for (const c of node.children) {
      const a = c.a;
      if (c.tag === 'room') {
        const points = c.children.filter((p) => p.tag === 'point').map((p) => [num(p.a, 'x'), num(p.a, 'y')]);
        if (points.length < 3) continue;
        points.forEach(([x, y]) => {
          xs.push(x);
          ys.push(y);
        });
        rooms.push({
          id: a.id || `room-${rooms.length + 1}`,
          name: a.name || null,
          points,
          floor: a.floorVisible !== 'false',
          floorColor: argb(a.floorColor),
          floorTexture: texture(child(c, 'texture', 'floorTexture')),
        });
      } else if (c.tag === 'wall') {
        const w = {
          x1: num(a, 'xStart'), y1: num(a, 'yStart'), x2: num(a, 'xEnd'), y2: num(a, 'yEnd'),
          thickness: num(a, 'thickness', 10),
          height: num(a, 'height', wallHeight),
          arc: a.arcExtent === undefined ? null : Number(a.arcExtent),
          left: argb(a.leftSideColor),
          right: argb(a.rightSideColor),
          top: argb(a.topColor),
          joinStart: !!a.wallAtStart,
          joinEnd: !!a.wallAtEnd,
        };
        xs.push(w.x1, w.x2);
        ys.push(w.y1, w.y2);
        walls.push(w);
      } else if (PIECE_TAGS.has(c.tag)) {
        if (a.visible !== 'false') pieces.push(piece(c));
      } else if (c.tag === 'furnitureGroup') {
        // Grouped pieces keep absolute coordinates: just flatten the group.
        if (a.visible !== 'false') walk(c);
      } else if (c.tag === 'compass') {
        north = num(a, 'northDirection', 0);
      } else if (c.tag === 'camera' && a.attribute === 'topCamera') {
        camera = { x: num(a, 'x'), y: num(a, 'y'), z: num(a, 'z'), yaw: num(a, 'yaw'), pitch: num(a, 'pitch') };
      }
    }
  };
  walk(home);
  // Doors and windows cut the walls: their real vertical extent replaces the plan's guess.
  const openings = pieces
    .filter((p) => p.tag === 'doorOrWindow')
    .map((p) => ({
      kind: p.door ? 'door' : 'window', name: p.name,
      x: p.x, y: p.y, width: p.width, depth: p.depth, angle: p.angle,
      bottom: p.elevation, top: p.elevation + p.height,
    }));
  const bounds = xs.length
    ? { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) }
    : { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { wallHeight, rooms, walls, openings, pieces, camera, bounds, north };
}

// Texture coordinates of a floor point for a Sweet Home texture (size in cm, scale, angle).
export function floorUv(x, y, t) {
  const c = Math.cos(t.angle || 0);
  const s = Math.sin(t.angle || 0);
  const k = t.scale || 1;
  return [(x * c + y * s) / (t.width * k), -(-x * s + y * c) / (t.height * k)];
}

// Default materials Sweet Home (Java3D) knows by name when an OBJ has no .mtl file.
export const DEFAULT_MATERIALS = {
  white: '#f2f2f2', flwhite: '#f2f2f2', archwhite: '#efece6', archwhite2: '#efece6',
  black: '#141414', flblack: '#141414',
  grey: '#7f7f7f', flgrey: '#6e6e6e', gray: '#7f7f7f',
  ltgrey: '#bfbfbf', flltgrey: '#bdbdbd', lgrey: '#bfbfbf',
  dkgrey: '#404040', fldkgrey: '#404040',
  silver: '#c0c0c8', metal: '#9a9ca3',
  bone: '#e3dccb', bone2: '#e8dfc8', tan: '#d2b48c', fltan: '#c8aa82', lighttan: '#e6d3b3',
  brown: '#6b4428', flbrown: '#6b4428', ltbrown: '#9a6e46', flltbrown: '#9a6e46', dkbrown: '#3e2716',
  amber: '#c27c2c', ruby: '#9b1010', emerald: '#12803e', green: '#2e7d32', flgreen: '#2e7d32',
  mintgrn: '#9fdcb4', yellow_green: '#9acd32', yellow: '#f0d000', flyellow: '#f0d000',
  red: '#c62828', flred: '#c62828', blue: '#1e4fb0', flblue: '#1e4fb0', sand_stone: '#d8c8a0',
};

// Side profile of a wall cut at height h, in its own frame (x along the wall from its start,
// y up): [{ outline: [[x, y], ...], holes: [[[x, y], ...], ...] }]. Doors become notches from the
// floor, openings reaching the cut become notches from the top, full-height ones split the wall.
// a / b are where the wall body starts and ends (beyond 0..len to close corners).
export function wallProfiles(len, h, ops, a = 0, b = len) {
  const EDGE = 1;
  const clean = ops
    .map((o) => ({ from: Math.max(a + 0.5, o.from), to: Math.min(b - 0.5, o.to), bottom: Math.max(0, o.bottom), top: Math.min(h, o.top) }))
    .filter((o) => o.to - o.from > 1 && o.top - o.bottom > 1 && o.bottom < h - EDGE)
    .sort((p, q) => p.from - q.from);
  const full = clean.filter((o) => o.bottom < EDGE && o.top > h - EDGE);
  const segments = [];
  let at = a;
  for (const o of full) {
    if (o.from > at) segments.push([at, o.from]);
    at = Math.max(at, o.to);
  }
  if (b > at) segments.push([at, b]);
  const out = [];
  for (const [s, e] of segments) {
    if (e - s < 0.5) continue;
    const inside = clean.filter((o) => !full.includes(o) && o.from >= s - 0.01 && o.to <= e + 0.01);
    const bottom = [];
    const top = [];
    const holes = [];
    let lastB = s;
    let lastT = s;
    for (const o of inside) {
      const from = Math.max(o.from, s + 0.5);
      const to = Math.min(o.to, e - 0.5);
      if (to - from < 1) continue;
      if (o.bottom < EDGE && from >= lastB) {
        bottom.push([from, 0], [from, o.top], [to, o.top], [to, 0]);
        lastB = to;
      } else if (o.top > h - EDGE && from >= lastT) {
        top.push([from, h], [from, o.bottom], [to, o.bottom], [to, h]);
        lastT = to;
      } else if (o.bottom >= EDGE && o.top <= h - EDGE) {
        holes.push([[from, o.bottom], [to, o.bottom], [to, o.top], [from, o.top]]);
      }
    }
    // Counter-clockwise (y up): along the floor, up the end, back along the top.
    // Reversing the left-to-right top notches walks each of them right to left.
    const outline = [[s, 0], ...bottom, [e, 0], [e, h], ...top.reverse(), [s, h]];
    out.push({ outline: dedupe(outline), holes });
  }
  return out;
}

function dedupe(points) {
  return points.filter((p, i) => {
    const q = points[(i + points.length - 1) % points.length];
    return Math.abs(p[0] - q[0]) > 1e-6 || Math.abs(p[1] - q[1]) > 1e-6;
  });
}

// Size (cm) of an object added in the card. natural: the model's own size in cm ({ w, d, h }).
// All three given: stretched to them. Some given: scaled evenly from the first of height, width,
// depth. None: the model's own size.
export function objectSize(natural, o = {}) {
  const want = { h: Number(o.height), w: Number(o.width), d: Number(o.depth) };
  const given = ['h', 'w', 'd'].filter((k) => want[k] > 0);
  if (given.length === 3) return { width: want.w, depth: want.d, height: want.h };
  const k = given.length ? want[given[0]] / (natural[given[0]] || 1) : 1;
  return { width: natural.w * k, depth: natural.d * k, height: natural.h * k };
}
