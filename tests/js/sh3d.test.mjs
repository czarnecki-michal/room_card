import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { sh3dToPlan, extractPlan } from '../../www/floorplan/sh3d.js';

const dir = mkdtempSync(path.join(tmpdir(), 'sh3d-'));
function fixture(entry = 'Home.xml') {
  const out = path.join(dir, `${entry}.sh3d`);
  const r = spawnSync('python3', ['tests/fixtures/make_sh3d.py', out, entry]);
  assert.equal(r.status, 0, String(r.stderr));
  const b = readFileSync(out);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
}

test('sh3dToPlan parses fixture like the python converter', async () => {
  const plan = await sh3dToPlan(fixture(), { 1: 'Salon' });
  assert.deepEqual(plan.rooms.map((r) => r.name), ['Salon', 'B & C']);
  assert.deepEqual(plan.rooms.map((r) => r.index), [1, 2]);
  assert.deepEqual(plan.rooms[0].center, [50, 50]);
  assert.equal(plan.walls[0].arc, 0.5);
  assert.equal(plan.walls[1].arc, null);
  assert.equal(plan.walls[1].height, 250);
  assert.deepEqual(plan.openings.map((o) => o.kind), ['window', 'door']);
  assert.deepEqual(plan.furniture.map((f) => f.name), ['Łóżko']);
  assert.equal(plan.furniture[0].angle, 0);
  assert.equal(plan.bounds.minY, -5);
  assert.equal(plan.version, 1);
});

test('extractPlan names by room id', () => {
  const plan = extractPlan("<home><room id='r1'><point x='0' y='0'/><point x='1' y='0'/><point x='1' y='1'/></room></home>", { r1: 'X' });
  assert.equal(plan.rooms[0].name, 'X');
});

test('zip without Home.xml is rejected', async () => {
  await assert.rejects(sh3dToPlan(fixture('Other.xml')), /To nie jest plik Sweet Home 3D \(brak Home.xml\)/);
});

test('non-zip bytes are rejected', async () => {
  await assert.rejects(sh3dToPlan(new Uint8Array([1, 2, 3, 4, 5]).buffer), /brak Home.xml/);
});

test('real model parity with python', { skip: !process.env.SH3D_MODEL }, async () => {
  const model = process.env.SH3D_MODEL;
  const out = path.join(dir, 'py.json');
  const r = spawnSync('python3', ['tools/sh3d_to_plan.py', model, '-o', out]);
  assert.equal(r.status, 0, String(r.stderr));
  const py = JSON.parse(readFileSync(out, 'utf8'));
  const b = readFileSync(model);
  const js = await sh3dToPlan(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  const close = (a, e, p) => {
    if (typeof e === 'number') return assert.ok(Math.abs(a - e) <= 0.11, `${p}: ${a} vs ${e}`);
    if (Array.isArray(e)) { assert.equal(a.length, e.length, p); return e.forEach((v, i) => close(a[i], v, `${p}[${i}]`)); }
    if (e && typeof e === 'object') return Object.keys(e).forEach((k) => close(a[k], e[k], `${p}.${k}`));
    assert.equal(a, e, p);
  };
  close(js, py, 'plan');
});
