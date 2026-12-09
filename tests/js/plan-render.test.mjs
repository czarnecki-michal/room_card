import { test } from 'node:test';
import assert from 'node:assert/strict';
import { viewBox, toPercent, wallPath, renderPlanSvg } from '../../www/floorplan/plan-render.js';

const plan = {
  bounds: { minX: 0, minY: 0, maxX: 100, maxY: 50 },
  rooms: [
    { id: 'room-1', index: 1, name: '<b>Salon</b>', points: [[0, 0], [100, 0], [100, 50], [0, 50]], center: [50, 25] },
    { id: 'room-2', index: 2, name: null, points: [[0, 0], [10, 0], [10, 10]], center: [5, 5] },
  ],
  walls: [{ x1: 0, y1: 0, x2: 100, y2: 0, thickness: 10, height: 250, arc: null }],
  openings: [{ kind: 'window', x: 50, y: 0, width: 40, depth: 8, angle: 0 }],
  furniture: [{ name: 'Łóżko', x: 30, y: 30, width: 20, depth: 10, angle: Math.PI / 2 }],
};

test('viewBox adds padding', () => {
  assert.deepEqual(viewBox(plan, 10), { x: -10, y: -10, w: 120, h: 70 });
});

test('toPercent maps model coords to percent', () => {
  assert.deepEqual(toPercent({ x: 0, y: 0, w: 200, h: 100 }, 50, 50), { left: 25, top: 50 });
});

test('wallPath straight and arc', () => {
  assert.equal(wallPath({ x1: 0, y1: 0, x2: 100, y2: 0, arc: null }), 'M0 0 L100 0');
  assert.match(wallPath({ x1: 0, y1: 0, x2: 100, y2: 0, arc: 0.5 }), / A/);
});

test('renderPlanSvg renders rooms, labels, escaping', () => {
  const svg = renderPlanSvg(plan);
  assert.match(svg, /^<svg[^>]*viewBox="/);
  assert.match(svg, /data-room-id="room-1"/);
  assert.match(svg, /class="room-label"[^>]*>&lt;b&gt;Salon&lt;\/b&gt;</);
  assert.equal((svg.match(/class="room-label"/g) || []).length, 1);
  assert.match(svg, /class="wall"/);
  assert.match(svg, /class="window"/);
  assert.match(svg, /class="furn k-bed" transform="translate\(30 30\) rotate\(90\)"/);
  assert.doesNotMatch(renderPlanSvg(plan, { furniture: false }), /class="furn /);
});

import { findRoom } from '../../www/floorplan/plan-render.js';

test('findRoom point in polygon', () => {
  assert.equal(findRoom(plan, 50, 25).id, 'room-1');
  assert.equal(findRoom(plan, 500, 500), null);
});

test('renderPlanSvg with glows adds clipped gradient circle', () => {
  const svg = renderPlanSvg(plan, { glows: [{ id: 'light.a', x: 50, y: 25 }] });
  assert.match(svg, /<clipPath id="clip-room-1">/);
  assert.match(svg, /<radialGradient id="glow-0"/);
  assert.match(svg, /<circle class="glow" data-entity="light.a"[^>]*clip-path="url\(#clip-room-1\)"/);
  const outside = renderPlanSvg(plan, { glows: [{ id: 'light.b', x: 900, y: 900 }] });
  assert.doesNotMatch(outside, /clip-path="url/);
});
