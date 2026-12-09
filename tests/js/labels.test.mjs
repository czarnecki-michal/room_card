import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roomLabelLayout, badgeLabelSide, labelLines, pointInPolygon } from '../../www/floorplan/labels.js';

const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

test('labelLines offers one line and every two-line split', () => {
  assert.deepEqual(labelLines('Salon z aneksem'), [['Salon z aneksem'], ['Salon', 'z aneksem'], ['Salon z', 'aneksem']]);
  assert.deepEqual(labelLines('Pokoik'), [['Pokoik']]);
});

test('big room keeps the full-size horizontal label', () => {
  const l = roomLabelLayout({ name: 'Salon', points: rect(0, 0, 600, 400), center: [300, 200] });
  assert.equal(l.size, 26);
  assert.equal(l.angle, 0);
  assert.deepEqual(l.lines, ['Salon']);
});

test('narrow corridor gets vertical or smaller text that fits inside', () => {
  const room = { name: 'Korytarz', points: rect(0, 0, 90, 500), center: [45, 250] };
  const l = roomLabelLayout(room);
  const w = l.size * 0.6 * 8;
  if (l.angle === 0) assert.ok(w <= 90, `width ${w}`);
  else assert.equal(l.angle, -90);
  assert.ok(pointInPolygon([l.x, l.y], room.points));
});

test('L-shaped room puts the label in the bigger arm, not on the inner corner', () => {
  const pts = [[0, 0], [600, 0], [600, 150], [150, 150], [150, 600], [0, 600]];
  const l = roomLabelLayout({ name: 'Salon', points: pts, center: [200, 200] });
  assert.ok(pointInPolygon([l.x, l.y], pts));
  assert.ok(l.size >= 20, `size ${l.size}`);
});

test('badge label moves off a wall', () => {
  const wall = { x1: -100, y1: 40, x2: 100, y2: 40, thickness: 10 };
  const box = { x: 0, y: 0, r: 20, w: 40, h: 16, gap: 3 };
  assert.equal(badgeLabelSide(box, []), 'below');
  assert.equal(badgeLabelSide(box, [wall]), 'above');
  assert.equal(badgeLabelSide(box, [wall, { ...wall, y1: -40, y2: -40 }]), 'right');
});

test('badge label stays inside the plan', () => {
  const box = { x: 0, y: 0, r: 20, w: 40, h: 16, gap: 3 };
  assert.equal(badgeLabelSide(box, [], { x: -100, y: -100, w: 200, h: 130 }), 'above');
});
