import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextStart, pagesFit } from '../../www/floorplan/home/pages.js';

test('pages: a screen starts a whole view further, later after a tall card or tall first screen', () => {
  const at = { view: 800, lead: 12, tail: 92 };
  assert.equal(nextStart({ ...at, prev: 0, top: 600 }), 800);
  assert.equal(nextStart({ ...at, prev: 0, top: 1000 }), 988);
  assert.equal(nextStart({ ...at, prev: 800, prevHeight: 696, top: 1500 }), 1600);
  assert.equal(nextStart({ ...at, prev: 800, prevHeight: 900, top: 1700 }), 1804);
});

test('pages: only a phone held upright', () => {
  assert.ok(pagesFit(390, 844));
  assert.ok(!pagesFit(844, 390));
  assert.ok(!pagesFit(1400, 900));
});
