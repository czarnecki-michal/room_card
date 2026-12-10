import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyPlan, renameRoom, setRoomTemperature, addEntity, moveEntity, updateEntity, removeEntity,
} from '../../www/floorplan/floorplan-card-editor.js';

const plan = (names = {}) => ({
  bounds: { minX: 0, minY: 0, maxX: 200, maxY: 101 },
  rooms: [
    { id: 'a', index: 1, name: names.a ?? null, points: [], center: [0, 0] },
    { id: 'b', index: 2, name: names.b ?? null, points: [], center: [0, 0] },
  ],
});
const freeze = (o) => JSON.parse(JSON.stringify(o));

test('applyPlan sets plan_data, drops plan url, keeps names and entities', () => {
  const cfg = { plan: '/x.json', plan_data: plan({ a: 'Salon' }), entities: [{ entity: 'light.a', x: 1, y: 2 }] };
  const before = freeze(cfg);
  const fresh = plan({ b: 'Z pliku' });
  const out = applyPlan(cfg, fresh);
  assert.deepEqual(cfg, before);
  assert.equal(out.plan, undefined);
  assert.equal(out.plan_data.rooms[0].name, 'Salon');
  assert.equal(out.plan_data.rooms[1].name, 'Z pliku');
  assert.deepEqual(out.entities, cfg.entities);
});

test('renameRoom', () => {
  const cfg = { plan_data: plan(), entities: [] };
  const out = renameRoom(cfg, 'b', 'Kuchnia');
  assert.equal(out.plan_data.rooms[1].name, 'Kuchnia');
  assert.equal(cfg.plan_data.rooms[1].name, null);
  assert.equal(renameRoom(out, 'b', '').plan_data.rooms[1].name, null);
});

test('addEntity at plan center, no duplicates', () => {
  const cfg = { plan_data: plan(), entities: [] };
  const out = addEntity(cfg, 'light.a');
  assert.deepEqual(out.entities, [{ entity: 'light.a', x: 100, y: 51 }]);
  assert.equal(cfg.entities.length, 0);
  assert.equal(addEntity(out, 'light.a'), out);
});

test('moveEntity clamps to bounds and rounds', () => {
  const cfg = { plan_data: plan(), entities: [{ entity: 'light.a', x: 1, y: 1 }] };
  assert.deepEqual(moveEntity(cfg, 0, 99999, -5).entities[0], { entity: 'light.a', x: 200, y: 0 });
  assert.deepEqual(moveEntity(cfg, 0, 10.6, 20.4).entities[0], { entity: 'light.a', x: 11, y: 20 });
  assert.equal(cfg.entities[0].x, 1);
});

test('updateEntity sets and clears keys', () => {
  const cfg = { entities: [{ entity: 'light.a', x: 1, y: 1, name: 'A' }] };
  const out = updateEntity(cfg, 0, { name: '', icon: 'mdi:x' });
  assert.deepEqual(out.entities[0], { entity: 'light.a', x: 1, y: 1, icon: 'mdi:x' });
  assert.equal(cfg.entities[0].name, 'A');
});

test('removeEntity', () => {
  const cfg = { entities: [{ entity: 'a.a', x: 0, y: 0 }, { entity: 'b.b', x: 0, y: 0 }] };
  assert.deepEqual(removeEntity(cfg, 0).entities.map((e) => e.entity), ['b.b']);
  assert.equal(cfg.entities.length, 2);
});

import { setVacuumRoom } from '../../www/floorplan/floorplan-card-editor.js';

test('setVacuumRoom links and unlinks plan rooms to vacuum segments', () => {
  const cfg = { entities: [{ entity: 'vacuum.r', x: 1, y: 2 }] };
  const a = setVacuumRoom(cfg, 0, 'r1', '16');
  assert.deepEqual(a.entities[0].rooms, { r1: 16 });
  assert.equal(cfg.entities[0].rooms, undefined);
  const b = setVacuumRoom(a, 0, 'r1', '');
  assert.equal('rooms' in b.entities[0], false);
});

test('setRoomTemperature links and unlinks a room sensor', () => {
  const cfg = { entities: [] };
  const one = setRoomTemperature(cfg, 'r1', ' sensor.t_salon ');
  assert.deepEqual(one.room_temperatures, { r1: 'sensor.t_salon' });
  assert.equal(cfg.room_temperatures, undefined, 'input untouched');
  const none = setRoomTemperature(one, 'r1', '');
  assert.equal('room_temperatures' in none, false);
});
