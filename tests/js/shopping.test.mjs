import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { SHELVES, PRODUCTS, SHEET, SHEET_COLS, norm, recognise, parseItem, parseInput, formatItem, suggest, recent } from '../../www/floorplan/home/products.js';
import { merged, settle } from '../../www/floorplan/home/shopping-card.js';
import { PIGMENTS } from '../../www/floorplan/pigment.js';

test('products land on the right shelf', () => {
  const where = { 'serek wiejski': 'nabial', 'ser': 'nabial', 'serwetki': 'chemia', 'mleka': 'nabial', 'masło orzechowe': 'spizarnia', 'sok pomarańczowy': 'napoje', 'kiwi': 'owoce', 'karma dla kota': 'zwierzaki', 'mokra karma dla psa': 'zwierzaki', 'wódka': 'alkohol', 'woda': 'napoje', 'przyprawa do grilla': 'sosy', 'płyn do płukania ust': 'higiena', 'sok jabłkowy': 'napoje',
    'papier do pieczenia': 'chemia', 'pomidory w puszce': 'spizarnia', 'pomidory malinowe': 'warzywa', '10 dag szynki': 'mieso', 'kapsułki do zmywarki': 'chemia', 'cukierki': 'slodycze', 'cukier': 'spizarnia',
    'Żel pod prysznic': 'higiena', 'chusteczki nawilżane': 'dziecko', 'mrożone truskawki': 'mrozonki', 'czerwona papryka': 'warzywa', 'woda gazowana': 'napoje', 'lody waniliowe': 'mrozonki' };
  for (const [text, shelf] of Object.entries(where)) assert.equal((recognise(text) || {}).shelf, shelf, text);
  assert.equal(recognise('śrubki M4'), null);
  for (const p of PRODUCTS) assert.equal(recognise(p.name), p);
  assert.equal(new Set(PRODUCTS.map((p) => p.key)).size, PRODUCTS.length, 'no product twice');
});

test('how many', () => {
  assert.deepEqual(parseItem('Mleko ×2'), { name: 'Mleko', qty: 2 });
  assert.deepEqual(parseItem('mleko x3'), { name: 'mleko', qty: 3 });
  assert.deepEqual(parseItem('2 litry mleka'), { name: '2 litry mleka', qty: 1 });
  assert.deepEqual(parseItem('10 dag szynki'), { name: '10 dag szynki', qty: 1 });
  assert.deepEqual(parseItem('Woda 1,5 l'), { name: 'Woda 1,5 l', qty: 1 });
  assert.deepEqual(parseInput('2 mleka, woda 1,5 l; chleb,2 ryby'), [{ name: 'Mleko', qty: 2 }, { name: 'Woda 1,5 l', qty: 1 }, { name: 'Chleb', qty: 1 }, { name: 'Ryby', qty: 2 }]);
  for (const q of [1, 2, 15]) assert.deepEqual(parseItem(formatItem('Ser żółty', q)), { name: 'Ser żółty', qty: q });
});

test('a big shop, with a picture of its own for nearly every product', () => {
  assert.ok(PRODUCTS.length > 450);
  assert.ok(new Set(PRODUCTS.map((p) => p.icon)).size > PRODUCTS.length * 0.95);
  for (const p of PRODUCTS) for (const part of p.icon.split('+')) assert.ok(SHEET.includes(part));
});

test('suggestions: what this home buys comes first', () => {
  const now = Date.now();
  assert.equal(suggest('mle', {}, now)[0], 'Mleko');
  const history = { 'mleko kozie': { name: 'Mleko kozie', n: 9, t: now } };
  assert.equal(suggest('mle', history, now)[0], 'Mleko kozie');
  assert.ok(suggest('2 jaj', {}, now).includes('Jajka'));
  assert.equal(recent(history, now)[0], 'Mleko kozie');
  assert.ok(recent({}, now).length > 8);
});

test('changes waiting for Home Assistant', () => {
  const server = [{ uid: 'a', summary: 'Mleko', status: 'needs_action' }, { uid: 'b', summary: 'Chleb', status: 'needs_action' }];
  const pending = new Map([['a', { patch: { status: 'completed' } }], ['b', { patch: {}, removed: true }],
    ['new', { created: true, sent: 'Ser', known: new Set(['a', 'b']), patch: { summary: 'Ser ×2', status: 'needs_action' } }]]);
  assert.deepEqual(merged(server, pending).map((i) => [i.summary, i.status]), [['Mleko', 'completed'], ['Ser ×2', 'needs_action']]);
  assert.deepEqual(settle(server, pending), []);
  assert.equal(pending.size, 3, 'nothing confirmed yet');
  const next = [{ uid: 'a', summary: 'Mleko', status: 'completed' }, { uid: 'c', summary: 'Ser', status: 'needs_action' }];
  assert.deepEqual(settle(next, pending), ['c'], 'the second piece is still to be sent');
  assert.deepEqual(merged(next, pending).map((i) => i.summary), ['Mleko', 'Ser ×2']);
});

test('every picture is in the sheet shipped with the plugin', () => {
  assert.ok(existsSync('dist/shop-icons.webp') && existsSync('dist/shop-icons-LICENSE.txt'));
  const b = readFileSync('dist/shop-icons.webp');
  assert.equal(b.toString('latin1', 12, 16), 'VP8X');
  const size = [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  assert.deepEqual(size, [SHEET_COLS * 112, Math.ceil(SHEET.length / SHEET_COLS) * 112], 'run tools/shop-icons.mjs');
  for (const s of SHELVES) assert.ok(PIGMENTS[s.color] && norm(s.name));
});
