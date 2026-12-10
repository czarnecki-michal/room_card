import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  setModel, renameRoom, setRoomTemperature, addEntity, moveEntity, updateEntity, removeEntity,
} from '../../www/floorplan/floorplan-card-editor.js';

const plan = (names = {}) => ({
  bounds: { minX: 0, minY: 0, maxX: 200, maxY: 101 },
  rooms: [
    { id: 'a', index: 1, name: names.a ?? null, points: [], center: [0, 0] },
    { id: 'b', index: 2, name: names.b ?? null, points: [], center: [0, 0] },
  ],
});
const freeze = (o) => JSON.parse(JSON.stringify(o));

test('setModel points the card at the .sh3d, moves old room names, drops the stored plan', () => {
  const cfg = { plan: '/x.json', twin: '/local/old.sh3d', plan_data: plan({ a: 'Salon' }), entities: [{ entity: 'light.a', x: 1, y: 2 }] };
  const before = freeze(cfg);
  const out = setModel(cfg, ' homeassistant/www/m.sh3d ');
  assert.deepEqual(cfg, before);
  assert.equal(out.model, 'homeassistant/www/m.sh3d');
  assert.equal('plan' in out || 'plan_data' in out || 'twin' in out, false);
  assert.deepEqual(out.room_names, { a: 'Salon' });
  assert.deepEqual(out.entities, cfg.entities);
  // Names given in the card are not overwritten; an empty path removes the model.
  assert.deepEqual(setModel({ ...cfg, room_names: { a: 'Mój salon' } }, 'm.sh3d').room_names, { a: 'Mój salon' });
  assert.equal('model' in setModel(out, ''), false);
});

test('renameRoom keeps names in room_names', () => {
  const cfg = { entities: [] };
  const out = renameRoom(cfg, 'b', ' Kuchnia ');
  assert.deepEqual(out.room_names, { b: 'Kuchnia' });
  assert.equal(cfg.room_names, undefined);
  assert.equal('room_names' in renameRoom(out, 'b', ''), false);
});

test('addEntity at plan center, no duplicates', () => {
  const cfg = { entities: [] };
  const out = addEntity(cfg, 'light.a', plan().bounds);
  assert.deepEqual(out.entities, [{ entity: 'light.a', x: 100, y: 51 }]);
  assert.equal(cfg.entities.length, 0);
  assert.equal(addEntity(out, 'light.a', plan().bounds), out);
});

test('moveEntity clamps to bounds and rounds', () => {
  const cfg = { entities: [{ entity: 'light.a', x: 1, y: 1 }] };
  const b = plan().bounds;
  assert.deepEqual(moveEntity(cfg, 0, 99999, -5, b).entities[0], { entity: 'light.a', x: 200, y: 0 });
  assert.deepEqual(moveEntity(cfg, 0, 10.6, 20.4, b).entities[0], { entity: 'light.a', x: 11, y: 20 });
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

test('setMode picks a 2D card, a 3D card or both', async () => {
  const { setMode } = await import('../../www/floorplan/floorplan-card-editor.js');
  const cfg = { entities: [] };
  assert.equal(setMode(cfg, '3d').mode, '3d');
  assert.equal(setMode(cfg, '2d').mode, '2d');
  assert.equal('mode' in setMode({ ...cfg, mode: '3d' }, 'both'), false);
  assert.equal(cfg.mode, undefined);
});

test('setRoomHumidity links a humidity sensor to a room', async () => {
  const { setRoomHumidity } = await import('../../www/floorplan/floorplan-card-editor.js');
  const one = setRoomHumidity({ entities: [] }, 'r1', 'sensor.h');
  assert.deepEqual(one.room_humidities, { r1: 'sensor.h' });
  assert.equal('room_humidities' in setRoomHumidity(one, 'r1', ' '), false);
});

test('objects: add at the plan centre, update, move within bounds, rotate, remove', async () => {
  const { addObject, updateObject, moveObject, rotateObject, removeObject, setFlag } = await import('../../www/floorplan/floorplan-card-editor.js');
  const b = { minX: 0, minY: 0, maxX: 200, maxY: 100 };
  const one = addObject({ entities: [] }, b);
  assert.equal(one.objects.length, 1);
  assert.deepEqual([one.objects[0].x, one.objects[0].y, one.objects[0].angle], [100, 50, 0]);
  const sized = updateObject(one, 0, { model: 'm.glb', height: 70, width: '' });
  assert.equal(sized.objects[0].height, 70);
  assert.equal('width' in sized.objects[0], false);
  assert.deepEqual([moveObject(sized, 0, 999, -5, b).objects[0].x, moveObject(sized, 0, 999, -5, b).objects[0].y], [200, 0]);
  assert.equal(rotateObject(sized, 0, -15).objects[0].angle, 345);
  assert.equal('objects' in removeObject(sized, 0), false);
  assert.equal(one.objects[0].model, '', 'input untouched');
  assert.equal(setFlag({ entities: [] }, 'daylight', false, true).daylight, false);
  assert.equal('daylight' in setFlag({ entities: [], daylight: false }, 'daylight', true, true), false);
});
