import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clusterPoints, ringPositions, ringRadius, springStep } from '../../www/floorplan/cluster.js';

test('clusterPoints joins chains of close points and keeps far ones alone', () => {
  const pts = [
    { id: 'a', x: 0, y: 0 }, { id: 'b', x: 30, y: 0 }, { id: 'c', x: 60, y: 0 },
    { id: 'd', x: 300, y: 300 },
  ];
  const groups = clusterPoints(pts, 44);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].ids, ['a', 'b', 'c']);
  assert.equal(groups[0].x, 30);
  assert.deepEqual(groups[1].ids, ['d']);
});

test('clusterPoints with a tiny distance gives singletons', () => {
  const groups = clusterPoints([{ id: 'a', x: 0, y: 0 }, { id: 'b', x: 10, y: 0 }], 5);
  assert.equal(groups.length, 2);
});

test('ringRadius grows with the member count but has a minimum', () => {
  assert.equal(ringRadius(2), 52);
  assert.ok(ringRadius(12) > 52);
});

test('ringPositions keeps the angular order and the distance', () => {
  const members = [{ x: -5, y: 0 }, { x: 5, y: 0 }];
  const out = ringPositions(members, 0, 0, 50);
  assert.ok(out[0].x < out[1].x, 'left member stays on the left');
  for (const p of out) assert.ok(Math.abs(Math.hypot(p.x, p.y) - 50) < 1e-6);
});

test('ringPositions pulls the ring inside the frame', () => {
  const out = ringPositions([{ x: 0, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }], 2, 2, 50, { w: 400, h: 300, pad: 20 });
  for (const p of out) {
    assert.ok(p.x >= 20 - 1e-6 && p.y >= 20 - 1e-6, JSON.stringify(p));
  }
});

test('springStep settles on the target', () => {
  const s = { x: 0, y: 0, vx: 0, vy: 0 };
  let n = 0;
  while (springStep(s, { x: 100, y: -40 }) && n < 500) n++;
  assert.ok(n < 500);
  assert.ok(Math.abs(s.x - 100) < 0.5 && Math.abs(s.y + 40) < 0.5);
});
