import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { modelUrl, configModel, withRoomNames, fingerprint, loadModel } from '../../www/floorplan/model-loader.js';

test('modelUrl understands File editor paths, /config, www and bare names', () => {
  for (const p of ['homeassistant/www/m.sh3d', '/homeassistant/www/m.sh3d', '/config/www/m.sh3d', 'config/www/m.sh3d',
    'www/m.sh3d', 'm.sh3d', '/local/m.sh3d', 'local/m.sh3d', ' homeassistant\\www\\m.sh3d ']) {
    assert.equal(modelUrl(p), '/local/m.sh3d', p);
  }
  assert.equal(modelUrl('homeassistant/www/dom/plan 2.sh3d'), '/local/dom/plan 2.sh3d');
  assert.equal(modelUrl('https://x.y/m.sh3d'), 'https://x.y/m.sh3d');
  assert.equal(modelUrl('/hacsfiles/x/m.sh3d'), '/hacsfiles/x/m.sh3d');
  assert.equal(modelUrl(''), null);
});

test('configModel falls back to the older twin key', () => {
  assert.equal(configModel({ model: 'a.sh3d', twin: 'b.sh3d' }), 'a.sh3d');
  assert.equal(configModel({ twin: 'b.sh3d' }), 'b.sh3d');
  assert.equal(configModel({}), null);
});

test('withRoomNames: card names, then old plan_data names, then the file', () => {
  const plan = { rooms: [{ id: 'a', name: 'A' }, { id: 'b', name: null }, { id: 'c', name: 'C' }] };
  const out = withRoomNames(plan, { room_names: { a: 'Salon' }, plan_data: { rooms: [{ id: 'b', name: 'Kuchnia' }, { id: 'c', name: null }] } });
  assert.deepEqual(out.rooms.map((r) => r.name), ['Salon', 'Kuchnia', 'C']);
  assert.equal(plan.rooms[0].name, 'A', 'input untouched');
});

test('fingerprint changes with content and length', () => {
  const a = new Uint8Array([1, 2, 3, 4, 5]).buffer;
  const b = new Uint8Array([1, 2, 3, 4, 6]).buffer;
  assert.notEqual(fingerprint(a), fingerprint(b));
  assert.equal(fingerprint(a), fingerprint(new Uint8Array([1, 2, 3, 4, 5]).buffer));
  assert.notEqual(fingerprint(new Uint8Array(8).buffer), fingerprint(new Uint8Array(9).buffer));
});

test('loadModel computes the plan once and reuses it while the file is unchanged', async () => {
  const f = path.join(mkdtempSync(path.join(tmpdir(), 'ml-')), 't.sh3d');
  execFileSync('python3', ['tests/fixtures/make_sh3d.py', f, 'Home.xml', 'twin']);
  const bytes = readFileSync(f);
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  let fetches = 0;
  globalThis.fetch = async (url) => {
    fetches++;
    if (url !== '/local/t.sh3d') return { ok: false, status: 404 };
    return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array(bytes).buffer };
  };
  try {
    const m = await loadModel('homeassistant/www/t.sh3d');
    assert.equal(m.url, '/local/t.sh3d');
    assert.equal(m.plan.rooms.length, 2);
    assert.ok(m.buffer.byteLength > 100);
    const cached = JSON.parse(store.get('floorplan-plan:/local/t.sh3d'));
    assert.deepEqual(cached.plan, m.plan);
    // A tampered cache entry with the same fingerprint is what comes back: nothing recomputed.
    cached.plan.rooms[0].name = 'z pamięci';
    store.set('floorplan-plan:/local/t.sh3d', JSON.stringify(cached));
    await new Promise((r) => setTimeout(r, 3100)); // past the in-page share window
    const again = await loadModel('/local/t.sh3d');
    assert.equal(again.plan.rooms[0].name, 'z pamięci');
    assert.equal(fetches, 2);
    await assert.rejects(loadModel('brak.sh3d'), /Nie ma pliku \/local\/brak\.sh3d.*homeassistant\/www/);
  } finally {
    delete globalThis.localStorage;
    delete globalThis.fetch;
  }
});
