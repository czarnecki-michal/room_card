import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placePopover } from '../../www/floorplan/popover.js';

const vp = { width: 1280, height: 900 };
const size = { width: 340, height: 260 };
const anchor = (x, y, s = 38) => ({ left: x - s / 2, right: x + s / 2, top: y - s / 2, bottom: y + s / 2 });

test('prefers above, centered on anchor', () => {
  const p = placePopover(anchor(640, 500), size, vp);
  assert.equal(p.side, 'top');
  assert.equal(p.top, 500 - 19 - 12 - 260);
  assert.equal(p.left, 640 - 170);
  assert.equal(p.arrow, 170);
});

test('goes below when no room above', () => {
  const p = placePopover(anchor(640, 100), size, vp);
  assert.equal(p.side, 'bottom');
  assert.equal(p.top, 100 + 19 + 12);
});

test('clamps horizontally and moves arrow', () => {
  const p = placePopover(anchor(30, 500), size, vp);
  assert.equal(p.left, 8);
  assert.equal(p.arrow, 22);
  const q = placePopover(anchor(1275, 500), size, vp);
  assert.equal(q.left, 1280 - 340 - 8);
  assert.equal(q.arrow, 340 - 16);
});

test('uses a side when neither above nor below fits', () => {
  const p = placePopover(anchor(300, 300), { width: 340, height: 560 }, { width: 1280, height: 600 });
  assert.equal(p.side, 'right');
  assert.equal(p.left, 300 + 19 + 12);
  assert.ok(p.top >= 8 && p.top + 560 <= 592);
});
