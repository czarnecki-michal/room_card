// In-browser Sweet Home 3D (.sh3d) reader. Output matches tools/sh3d_to_plan.py
// (furniture model shapes are extra: only the browser computes them).
import { parseModel, modelShape } from './model-outline.js';

const NOT_SH3D = 'To nie jest plik Sweet Home 3D (brak Home.xml)';

async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Central directory of a ZIP: Map name -> { method, compSize, local }.
const ZIP_INDEX = new WeakMap();
export function zipIndex(buffer) {
  if (ZIP_INDEX.has(buffer)) return ZIP_INDEX.get(buffer);
  const index = new Map();
  ZIP_INDEX.set(buffer, index);
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  if (bytes.length < 22) return index;
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return index;
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const decoder = new TextDecoder();
  for (let i = 0; i < count && p + 46 <= bytes.length; i++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true);
    const compSize = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    index.set(decoder.decode(bytes.subarray(p + 46, p + 46 + nameLen)), { method, compSize, local });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return index;
}

export async function readZipEntry(buffer, name) {
  const e = zipIndex(buffer).get(name);
  if (!e) return null;
  const view = new DataView(buffer);
  const start = e.local + 30 + view.getUint16(e.local + 26, true) + view.getUint16(e.local + 28, true);
  const data = new Uint8Array(buffer, start, e.compSize);
  if (e.method === 0) return data.slice();
  if (e.method === 8) return inflateRaw(data);
  throw new Error(`Nieobsługiwana kompresja ZIP (${e.method})`);
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodeXml(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
    return ENTITIES[e] ?? m;
  });
}

export function attrs(src) {
  const out = {};
  for (const m of src.matchAll(/([\w:-]+)\s*=\s*(?:'([^']*)'|"([^"]*)")/g)) {
    out[m[1]] = decodeXml(m[2] ?? m[3]);
  }
  return out;
}

const num = (a, key, def = 0) => (a[key] === undefined ? def : Number(a[key]));
const r1 = (v) => Math.round(v * 10) / 10;
const WINDOW_RE = /okno|window/i;
const FURNITURE_TAGS = new Set(['pieceOfFurniture', 'light', 'shelfUnit']);

export function polygonCentroid(points) {
  let area = 0;
  let cx = 0;
  let cy = 0;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[(i + 1) % n];
    const cross = x0 * y1 - x1 * y0;
    area += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }
  if (Math.abs(area) < 1e-9) {
    return [points.reduce((s, p) => s + p[0], 0) / n, points.reduce((s, p) => s + p[1], 0) / n];
  }
  area *= 0.5;
  return [cx / (6 * area), cy / (6 * area)];
}

// Sweet Home colours are ARGB hex ("FF5B5B5B").
function rgb(argb) {
  return /^[0-9a-f]{8}$/i.test(argb || '') ? `#${argb.slice(2).toLowerCase()}` : null;
}

function furniturePiece(a, light) {
  const piece = {
    name: a.name ?? null,
    x: r1(num(a, 'x')), y: r1(num(a, 'y')),
    width: r1(num(a, 'width')), depth: r1(num(a, 'depth')),
    height: r1(num(a, 'height')),
    elevation: r1(num(a, 'elevation')),
    angle: num(a, 'angle'),
  };
  if (a.catalogId) piece.catalog = a.catalogId;
  const color = rgb(a.color);
  if (color) piece.color = color;
  if (light) piece.light = true;
  return piece;
}

export function extractPlan(xml, names = {}) {
  let wallHeight = 250;
  const rawRooms = [];
  const walls = [];
  const openings = [];
  const furniture = [];
  const xs = [];
  const ys = [];
  let room = null;

  for (const m of xml.matchAll(/<(\/?)([A-Za-z]+)\b([^>]*?)(\/?)>/g)) {
    const [, closing, tag, body, selfClosing] = m;
    if (closing) {
      if (tag === 'room' && room) {
        rawRooms.push(room);
        room = null;
      }
      continue;
    }
    const a = attrs(body);
    if (tag === 'home') wallHeight = num(a, 'wallHeight', 250);
    else if (tag === 'room') {
      room = { a, pts: [] };
      if (selfClosing) {
        rawRooms.push(room);
        room = null;
      }
    } else if (tag === 'point' && room) room.pts.push([Number(a.x), Number(a.y)]);
    else if (tag === 'wall') {
      const [x1, y1, x2, y2] = [num(a, 'xStart'), num(a, 'yStart'), num(a, 'xEnd'), num(a, 'yEnd')];
      const thickness = num(a, 'thickness', 10);
      const half = thickness / 2;
      xs.push(x1 - half, x1 + half, x2 - half, x2 + half);
      ys.push(y1 - half, y1 + half, y2 - half, y2 + half);
      walls.push({
        x1: r1(x1), y1: r1(y1), x2: r1(x2), y2: r1(y2),
        thickness: r1(thickness),
        height: r1(num(a, 'height', wallHeight)),
        arc: a.arcExtent === undefined ? null : Number(a.arcExtent),
      });
    } else if (tag === 'doorOrWindow' && a.visible !== 'false') {
      openings.push({
        kind: WINDOW_RE.test(`${a.name || ''} ${a.catalogId || ''}`) ? 'window' : 'door',
        name: a.name ?? null,
        x: r1(num(a, 'x')), y: r1(num(a, 'y')),
        width: r1(num(a, 'width')), depth: r1(num(a, 'depth')),
        angle: num(a, 'angle'),
      });
    } else if (FURNITURE_TAGS.has(tag) && a.visible !== 'false') {
      furniture.push(furniturePiece(a, tag === 'light'));
    }
  }

  const rooms = [];
  rawRooms.forEach((rr, i) => {
    const index = i + 1;
    if (rr.pts.length < 3) return;
    const id = rr.a.id || `room-${index}`;
    const [cx, cy] = polygonCentroid(rr.pts);
    rr.pts.forEach(([x, y]) => {
      xs.push(x);
      ys.push(y);
    });
    rooms.push({
      id,
      index,
      name: names[id] || names[String(index)] || rr.a.name || null,
      points: rr.pts.map(([x, y]) => [r1(x), r1(y)]),
      center: [r1(cx), r1(cy)],
    });
  });

  const bounds = xs.length
    ? { minX: r1(Math.min(...xs)), minY: r1(Math.min(...ys)), maxX: r1(Math.max(...xs)), maxY: r1(Math.max(...ys)) }
    : { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  return { version: 1, unit: 'cm', wallHeight, bounds, rooms, walls, openings, furniture };
}

// Sweet Home model references of the furniture, in the order extractPlan lists the pieces.
export function furnitureModels(xml) {
  const out = [];
  for (const m of xml.matchAll(/<(pieceOfFurniture|light|shelfUnit)\b([^>]*?)\/?>/g)) {
    const a = attrs(m[2]);
    if (a.visible === 'false') continue;
    out.push({
      model: a.model || null,
      rotation: a.modelRotation ? a.modelRotation.trim().split(/\s+/).map(Number) : null,
      mirrored: a.modelMirrored === 'true',
    });
  }
  return out;
}

// Adds plan.shapes (top view and height bands of each furniture model, see
// model-outline.js) and piece.shape keys. Pieces whose model is a plain box get none.
export async function addFurnitureShapes(plan, xml, buffer, { onProgress } = {}) {
  const refs = furnitureModels(xml);
  const cache = new Map();
  const shapes = {};
  for (let i = 0; i < plan.furniture.length; i++) {
    const f = plan.furniture[i];
    const ref = refs[i];
    if (onProgress) onProgress(i + 1, plan.furniture.length);
    if (!ref || !ref.model || !(f.width > 0 && f.depth > 0)) continue;
    const key = `${ref.model}|${ref.rotation || ''}|${ref.mirrored}|${(f.width / f.depth).toFixed(2)}`;
    if (!cache.has(key)) {
      let shape = null;
      try {
        const bytes = await readZipEntry(buffer, ref.model);
        if (bytes) {
          shape = modelShape(parseModel(new TextDecoder().decode(bytes)), {
            rotation: ref.rotation, mirrored: ref.mirrored, aspect: f.width / f.depth,
          });
        }
      } catch (err) {
        shape = null; // unreadable model: the piece stays a box
      }
      const id = shape ? `s${Object.keys(shapes).length + 1}` : null;
      if (id) shapes[id] = shape;
      cache.set(key, id);
    }
    const id = cache.get(key);
    if (id) f.shape = id;
    // Let the page breathe between heavy models.
    await new Promise((r) => setTimeout(r, 0));
  }
  if (Object.keys(shapes).length) plan.shapes = shapes;
  return plan;
}

export async function sh3dToPlan(buffer, names = {}, { shapes = false, onProgress } = {}) {
  let data = null;
  try {
    data = await readZipEntry(buffer, 'Home.xml');
  } catch (err) {
    throw new Error(`${NOT_SH3D}: ${err.message}`);
  }
  if (!data) throw new Error(NOT_SH3D);
  const xml = new TextDecoder().decode(data);
  const plan = extractPlan(xml, names);
  if (shapes) await addFurnitureShapes(plan, xml, buffer, { onProgress });
  return plan;
}
