import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as pigment from '../../www/floorplan/pigment.js';
import { ROOM_COLORS } from '../../www/floorplan/home/common.js';

const lum = (hex) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('every room colour has its pigment, and its texts are readable', () => {
  for (const name of Object.keys(ROOM_COLORS)) assert.ok(pigment.PIGMENTS[name], `no pigment for ${name}`);
  for (const [name, [deep, tint]] of Object.entries(pigment.PIGMENTS)) {
    assert.ok(contrast(tint, deep) >= 4.5, `${name}: muted text on the card`);
    assert.ok(contrast(pigment.INK, tint) >= 7, `${name}: text on a tile that is on`);
  }
  assert.match(pigment.pigmentOf('#123456')[0], /color-mix/);
  assert.equal(pigment.pigmentOf(undefined), pigment.PIGMENTS.grey);
});

test('the look changes nothing under other themes', () => {
  for (const [name, css] of Object.entries(pigment)) {
    if (!name.endsWith('_PIGMENT')) continue;
    for (const [, selectors] of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{[^{}]*\}/g)) {
      for (const s of selectors.split(',')) assert.match(s.trim(), /^:host\(\[look="pigment"\]/, `${name}: ${s.trim()}`);
    }
  }
});

test('the theme asks for the look and its typeface is shipped', () => {
  assert.match(readFileSync('themes/pigment.yaml', 'utf8'), /^ {2}home-look: "pigment"$/m);
  for (const f of ['pigment-latin.woff2', 'pigment-latin-ext.woff2']) {
    assert.ok(existsSync(`dist/${f}`));
    assert.match(readFileSync('dist/floorplan-card.js', 'utf8'), new RegExp(f.replace('.', '\\.')));
  }
});
