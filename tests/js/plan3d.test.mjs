import { test } from 'node:test';
import assert from 'node:assert/strict';
import { wallPieces, wallOpenings, WALL_LEVELS, faceShade, fitView } from '../../www/floorplan/plan3d.js';

const wall = { x1: 0, y1: 0, x2: 400, y2: 0, thickness: 10, height: 250, arc: null };
const plan = (openings = []) => ({ wallHeight: 250, walls: [wall], openings });

test('plain wall is one piece, cut to the level height', () => {
  assert.deepEqual(wallPieces(plan(), 'high'), [{ x: 0, y: 0, angle: 0, length: 400, thickness: 10, z0: 0, z1: 250, glass: false }]);
  assert.equal(wallPieces(plan(), 'medium')[0].z1, 250 * WALL_LEVELS.medium);
  assert.equal(wallPieces(plan(), 'low')[0].z1, 30);
});

test('door leaves a gap with a lintel; window has sill, glass and top', () => {
  const door = { kind: 'door', x: 100, y: 2, width: 80, depth: 10, angle: 0 };
  const win = { kind: 'window', name: 'Okno', x: 300, y: -1, width: 100, depth: 10, angle: 0 };
  const p = wallPieces(plan([win, door]), 'high');
  const at = (from) => p.filter((x) => x.x === from).map((x) => [x.z0, x.z1, x.glass]);
  assert.deepEqual(at(0), [[0, 250, false]]);
  assert.deepEqual(at(60), [[210, 250, false]]); // lintel over the door, nothing below
  assert.deepEqual(at(250), [[0, 90, false], [220, 250, false], [90, 220, true]]);
  assert.deepEqual(at(350), [[0, 250, false]]);
});

test('low walls drop everything above the cut (lintels, glass)', () => {
  const door = { kind: 'door', x: 100, y: 0, width: 80, depth: 10 };
  const p = wallPieces(plan([door]), 'low');
  assert.ok(p.every((x) => x.z1 <= 30));
  assert.equal(p.filter((x) => x.x === 60).length, 0);
});

test('openings far from the wall are ignored; balcony windows reach the floor', () => {
  assert.deepEqual(wallOpenings(wall, [{ kind: 'window', x: 100, y: 80, width: 50, depth: 10 }], 250), []);
  const [o] = wallOpenings(wall, [{ kind: 'window', name: 'Okno balkonowe', x: 100, y: 0, width: 50, depth: 10 }], 250);
  assert.equal(o.bottom, 0);
  assert.equal(o.glass, true);
});

test('faces toward the light are brighter', () => {
  assert.ok(faceShade((-3 * Math.PI) / 4, 0) > faceShade(Math.PI / 4, 0));
});

test('fitView fills the box and centres the projection', () => {
  const pts = [[-100, -50, 0], [100, -50, 0], [-100, 50, 0], [100, 50, 0]];
  const flat = fitView({ W: 400, H: 200, points: pts, rot: 0, tilt: 0, margin: 1 });
  assert.equal(flat.s, 2);
  assert.deepEqual([flat.tx, flat.ty], [0, 0]);
  const tilted = fitView({ W: 400, H: 200, points: pts.map(([x, y]) => [x, y, 0]), rot: 30, tilt: 50 });
  assert.ok(tilted.s > 0.5 && tilted.s < 3);
});

test('orbitFit keeps the pivot centred and fits every rotation', async () => {
  const { orbitFit } = await import('../../www/floorplan/plan3d.js');
  const pts = [[-200, -50, 0], [200, -50, 0], [-200, 50, 0], [200, 50, 0], [-200, -50, 60], [200, 50, 60]];
  const o = orbitFit({ W: 400, H: 300, points: pts, tilt: 50 });
  assert.equal(o.tx, 0);
  for (let rot = 0; rot < 360; rot += 30) {
    const f = fitView({ W: 400, H: 300, points: pts, rot, tilt: 50 });
    assert.ok(o.s <= f.s + 0.01, `rot ${rot}: ${o.s} > ${f.s}`);
  }
});
