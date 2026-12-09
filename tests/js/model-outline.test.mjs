import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseObj, parseCollada, parseModel, modelOutline, modelShape } from '../../www/floorplan/model-outline.js';
import { sh3dToPlan } from '../../www/floorplan/sh3d.js';

// Box from (x0,z0) to (x1,z1) on the floor, y0..y1 high, as triangles.
function box(x0, z0, x1, z1, y0, y1, base = 0) {
  const v = [];
  for (const y of [y0, y1]) for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]) v.push(x, y, z);
  const q = [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
  const t = [];
  for (const [a, b, c, d] of q) t.push(a + base, b + base, c + base, a + base, c + base, d + base);
  return { pos: v, tris: t };
}
const merge = (...ms) => ms.reduce((acc, m) => ({ pos: [...acc.pos, ...m.pos], tris: [...acc.tris, ...m.tris.map((i) => i + acc.pos.length / 3)] }), { pos: [], tris: [] });
const area = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);

test('parseObj fans polygons and handles negative indices', () => {
  const m = parseObj('v 0 0 0\nv 1 0 0\nv 1 0 1\nv 0 0 1\nf 1/1/1 2/2/2 3/3/3 4/4/4\nf -4 -3 -2\n');
  assert.equal(m.pos.length, 12);
  assert.deepEqual(m.tris, [0, 1, 2, 0, 2, 3, 0, 1, 2]);
});

test('a plain box has no outline (a rectangle says it all)', () => {
  assert.equal(modelOutline(box(0, 0, 2, 1, 0, 1), { aspect: 2 }), null);
  assert.equal(modelShape(box(0, 0, 2, 1, 0, 1), { aspect: 2 }), null);
});

test('an L-shaped piece keeps its notch', () => {
  const m = merge(box(0, 0, 2, 1, 0, 1), box(0, 1, 1, 2, 0, 1));
  const rings = modelOutline(m);
  assert.equal(rings.length, 1);
  const a = area(rings[0]);
  assert.ok(a > 0.68 && a < 0.82, `area ${a}`); // 3/4 of the square
  assert.ok(rings[0].length <= 10);
});

test('height bands: a sofa is a low seat with a tall back', () => {
  // Seat 0..0.4 over the whole footprint, back 0.4..1 only along the rear (z 0..0.25).
  const m = merge(box(0, 0, 2, 1, 0, 0.4), box(0, 0, 2, 0.25, 0.4, 1));
  const s = modelShape(m, { aspect: 2 });
  assert.equal(s.top, 'box');
  assert.equal(s.bands[0], 'box');
  const back = s.bands[2];
  assert.ok(Array.isArray(back) && back.length === 1);
  const ys = back[0].map((p) => p[1]);
  assert.ok(Math.max(...ys) < -0.1, 'only the rear strip');
});

test('modelRotation and mirroring turn the footprint', () => {
  const m = merge(box(0, 0, 2, 1, 0, 1), box(0, 1, 1, 2, 0, 1));
  const plain = modelOutline(m);
  const mirrored = modelOutline(m, { mirrored: true });
  const cx = (r) => r.reduce((s, p) => s + p[0], 0) / r.length;
  assert.ok(cx(plain[0]) < 0 !== cx(mirrored[0]) < 0 || Math.abs(cx(plain[0]) + cx(mirrored[0])) < 0.05);
});

test('Collada: node matrices, Z_UP and parseModel detection', () => {
  const dae = `<?xml version="1.0"?><COLLADA version="1.4.1"><asset><up_axis>Z_UP</up_axis></asset>
    <library_geometries><geometry id="g"><mesh><source id="p"><float_array count="9">0 0 0 1 0 0 0 1 0</float_array>
    <technique_common><accessor stride="3"/></technique_common></source>
    <vertices id="v"><input semantic="POSITION" source="#p"/></vertices>
    <polylist count="1"><input semantic="VERTEX" source="#v" offset="0"/><input semantic="NORMAL" source="#n" offset="1"/>
    <vcount>3</vcount><p>0 0 1 0 2 0</p></polylist></mesh></geometry></library_geometries>
    <library_visual_scenes><visual_scene id="s"><node><translate>5 0 0</translate><instance_geometry url="#g"/></node></visual_scene></library_visual_scenes>
    <scene><instance_visual_scene url="#s"/></scene></COLLADA>`;
  const m = parseModel(dae);
  assert.deepEqual(m.tris, [0, 1, 2]);
  // Z_UP: (x, y, z) -> (x, z, -y); translated by 5 in x.
  assert.deepEqual(m.pos.slice(0, 3), [5, 0, -0]);
  assert.deepEqual(m.pos.slice(6, 9), [5, 0, -1]);
  assert.equal(parseCollada(dae).tris.length, 3);
});

test('sh3dToPlan with shapes reads the models from the archive', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'sh3d-models-'));
  const out = path.join(dir, 'm.sh3d');
  const r = spawnSync('python3', ['tests/fixtures/make_sh3d.py', out, 'Home.xml', 'models']);
  assert.equal(r.status, 0, String(r.stderr));
  const b = readFileSync(out);
  const buffer = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  const progress = [];
  const plan = await sh3dToPlan(buffer, {}, { shapes: true, onProgress: (i, n) => progress.push(`${i}/${n}`) });
  const byName = Object.fromEntries(plan.furniture.map((f) => [f.name, f]));
  assert.ok(byName['Narożnik'].shape, 'L-shaped OBJ gets a shape');
  assert.ok(byName['Lampa'].shape, 'Collada triangle gets a shape');
  assert.equal(byName['Łóżko'].shape, undefined);
  assert.equal(byName['Bez modelu'].shape, undefined, 'missing model entry: stays a box');
  assert.ok(Array.isArray(plan.shapes[byName['Narożnik'].shape].top));
  assert.equal(progress.at(-1), '4/4');
  // Without the option the plan is what the python converter makes.
  const plain = await sh3dToPlan(buffer);
  assert.equal(plain.shapes, undefined);
  assert.ok(plain.furniture.every((f) => f.shape === undefined));
});
