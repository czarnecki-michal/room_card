import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { xmlTree, twinData, wallProfiles, floorUv, argb } from '../../www/floorplan/twin-data.js';
import { readZipEntry, zipIndex } from '../../www/floorplan/sh3d.js';
import { openingSpan, wallOpenings } from '../../www/floorplan/plan3d.js';

async function fixtureXml() {
  const f = path.join(mkdtempSync(path.join(tmpdir(), 'twin-')), 't.sh3d');
  execFileSync('python3', ['tests/fixtures/make_sh3d.py', f, 'Home.xml', 'twin']);
  const buffer = new Uint8Array(readFileSync(f)).buffer;
  return { buffer, xml: new TextDecoder().decode(await readZipEntry(buffer, 'Home.xml')) };
}

test('xmlTree nests children and decodes attributes', () => {
  const t = xmlTree("<a x='1'><b n='&amp;'/><c><d/></c></a>");
  assert.equal(t.children[0].tag, 'a');
  assert.equal(t.children[0].children[0].a.n, '&');
  assert.equal(t.children[0].children[1].children[0].tag, 'd');
});

test('argb drops the alpha byte', () => {
  assert.equal(argb('FFE6DDCF'), '#e6ddcf');
  assert.equal(argb('nope'), null);
});

test('twinData reads floors, coloured walls, openings, models and the camera', async () => {
  const { buffer, xml } = await fixtureXml();
  const d = twinData(xml);
  assert.equal(d.rooms.length, 2);
  assert.deepEqual(d.rooms[0].floorTexture, { image: 'tex/floor', width: 100, height: 100, scale: 1, angle: 0 });
  assert.equal(d.rooms[1].floorColor, '#8899aa');
  assert.equal(d.walls.length, 5);
  assert.equal(d.walls[0].left, '#e6ddcf');
  assert.equal(d.walls[0].right, '#b0c4de');
  assert.equal(d.walls[0].joinStart, false);
  assert.equal(d.walls[1].joinStart, true);
  const door = d.openings.find((o) => o.name === 'Drzwi');
  const win = d.openings.find((o) => o.name === 'Okno');
  assert.deepEqual([door.kind, door.bottom, door.top], ['door', 0, 210]);
  assert.deepEqual([win.kind, win.bottom, win.top], ['window', 90, 210]);
  const sofa = d.pieces.find((p) => p.name === 'Sofa');
  assert.equal(sofa.model, '3/sofa.obj');
  assert.deepEqual(sofa.materials, [{ name: 'fabric', color: '#cc5500', texture: null }]);
  assert.equal(d.pieces.find((p) => p.name === 'Komoda').color, '#33aa33');
  assert.equal(d.pieces.find((p) => p.name === 'Stół').mirrored, true);
  const lamp = d.pieces.find((p) => p.tag === 'light');
  assert.equal(lamp.elevation, 200);
  assert.equal(lamp.sources.length, 1);
  assert.deepEqual(d.camera, { x: 1450, y: 2600, z: 1400, yaw: 0, pitch: 0.7 });
  assert.deepEqual(d.bounds, { minX: 1100, minY: 400, maxX: 1800, maxY: 1600 });
  // Every model and texture the twin needs is in the archive.
  const names = zipIndex(buffer);
  for (const p of d.pieces) assert.ok(names.has(p.model), p.model);
  assert.ok(names.has('tex/floor'));
});

test('furniture groups are flattened and hidden pieces skipped', () => {
  const d = twinData(`<home><furnitureGroup name='g'><pieceOfFurniture name='a' x='1' y='2' width='3' depth='4' height='5'/>
    <pieceOfFurniture name='b' visible='false'/></furnitureGroup><shelfUnit name='c'/></home>`);
  assert.deepEqual(d.pieces.map((p) => p.name), ['a', 'c']);
});

test('openingSpan prefers the real vertical extent', () => {
  assert.deepEqual(openingSpan({ kind: 'window', bottom: 40, top: 210 }, 250), { bottom: 40, top: 210 });
  assert.deepEqual(openingSpan({ kind: 'window', bottom: 40, top: 300 }, 250), { bottom: 40, top: 250 });
});

test('wallProfiles: plain wall, door notch, window hole, full-height split', () => {
  assert.deepEqual(wallProfiles(100, 250, []), [{ outline: [[0, 0], [100, 0], [100, 250], [0, 250]], holes: [] }]);
  const wall = { x1: 0, y1: 0, x2: 400, y2: 0, thickness: 10 };
  const ops = wallOpenings(wall, [
    { kind: 'door', x: 100, y: 0, width: 80, depth: 10, bottom: 0, top: 210 },
    { kind: 'window', x: 300, y: 0, width: 100, depth: 10, bottom: 90, top: 210 },
  ], 250);
  const [p] = wallProfiles(400, 250, ops);
  assert.deepEqual(p.outline, [[0, 0], [60, 0], [60, 210], [140, 210], [140, 0], [400, 0], [400, 250], [0, 250]]);
  assert.deepEqual(p.holes, [[[250, 90], [350, 90], [350, 210], [250, 210]]]);
  // Cut at 100 cm: the door now splits the wall, the window becomes a notch from the top.
  const low = wallProfiles(400, 100, ops);
  assert.deepEqual(low.map((b) => b.outline), [
    [[0, 0], [60, 0], [60, 100], [0, 100]],
    [[140, 0], [400, 0], [400, 100], [350, 100], [350, 90], [250, 90], [250, 100], [140, 100]],
  ]);
  // A full-height opening splits the wall in two bodies.
  const split = wallProfiles(400, 250, [{ from: 150, to: 250, bottom: 0, top: 250 }]);
  assert.deepEqual(split.map((s) => [s.outline[0][0], s.outline[1][0]]), [[0, 150], [250, 400]]);
  // Corners: the body may start before 0 and end after the length.
  assert.deepEqual(wallProfiles(100, 50, [], -5, 105)[0].outline, [[-5, 0], [105, 0], [105, 50], [-5, 50]]);
});

test('floorUv tiles by the texture size, scale and angle', () => {
  const t = { width: 50, height: 100, scale: 2, angle: 0 };
  assert.deepEqual(floorUv(100, 200, t), [1, -1]);
  const [u, v] = floorUv(100, 0, { width: 100, height: 100, scale: 1, angle: Math.PI / 2 });
  assert.ok(Math.abs(u) < 1e-9 && Math.abs(v - 1) < 1e-9);
});

test('the 2D plan also lists shelf units (bedside tables)', async () => {
  const { extractPlan, furnitureModels } = await import('../../www/floorplan/sh3d.js');
  const xml = "<home><shelfUnit name='Stolik nocny' model='5' x='1' y='2' width='40' depth='40' height='50'/></home>";
  assert.deepEqual(extractPlan(xml).furniture.map((f) => f.name), ['Stolik nocny']);
  assert.equal(furnitureModels(xml)[0].model, '5');
});

test('roomAt: inside, near a wall, far away', async () => {
  const { roomAt, temperatureText, temperatureEntities } = await import('../../www/floorplan/rooms.js');
  const rooms = [{ id: 'a', points: [[0, 0], [100, 0], [100, 100], [0, 100]] }, { id: 'b', points: [[100, 0], [200, 0], [200, 100], [100, 100]] }];
  assert.equal(roomAt(rooms, 50, 50), 'a');
  assert.equal(roomAt(rooms, 150, 50), 'b');
  assert.equal(roomAt(rooms, 150, 130), 'b', 'icon on the outer wall');
  assert.equal(roomAt(rooms, 150, 300), null);
  assert.equal(roomAt(rooms, 150, 130, 0), null);
  assert.equal(temperatureText({ entity_id: 'sensor.t', state: '21.63', attributes: { unit_of_measurement: '°C' } }), '21,6 °C');
  assert.equal(temperatureText({ entity_id: 'sensor.t', state: '70.1', attributes: { unit_of_measurement: '°F' } }), '70,1 °F');
  assert.equal(temperatureText({ entity_id: 'climate.x', state: 'heat', attributes: { current_temperature: 20 } }), '20 °C');
  assert.equal(temperatureText({ entity_id: 'sensor.t', state: 'unavailable', attributes: {} }), null);
  assert.deepEqual(temperatureEntities({
    'sensor.a': { entity_id: 'sensor.a', attributes: { device_class: 'temperature' } },
    'sensor.h': { entity_id: 'sensor.h', attributes: { device_class: 'humidity' } },
    'climate.c': { entity_id: 'climate.c', attributes: {} },
  }), ['climate.c', 'sensor.a']);
});

test('humidityText and humidityEntities', async () => {
  const { humidityText, humidityEntities } = await import('../../www/floorplan/rooms.js');
  assert.equal(humidityText({ entity_id: 'sensor.h', state: '45.6', attributes: { unit_of_measurement: '%' } }), '46 %');
  assert.equal(humidityText({ entity_id: 'humidifier.x', state: 'on', attributes: { current_humidity: 41 } }), '41 %');
  assert.equal(humidityText({ entity_id: 'sensor.h', state: 'unknown', attributes: {} }), null);
  assert.deepEqual(humidityEntities({
    'sensor.h': { entity_id: 'sensor.h', attributes: { device_class: 'humidity' } },
    'sensor.t': { entity_id: 'sensor.t', attributes: { device_class: 'temperature' } },
    'humidifier.x': { entity_id: 'humidifier.x', attributes: { current_humidity: 40 } },
  }), ['humidifier.x', 'sensor.h']);
});

test('twinData reads the compass north', () => {
  assert.equal(twinData("<home><compass northDirection='1.5'/></home>").north, 1.5);
  assert.equal(twinData('<home></home>').north, 0);
});

test('objectSize: own size, one dimension scales evenly, three stretch', async () => {
  const { objectSize } = await import('../../www/floorplan/twin-data.js');
  const n = { w: 30, d: 30, h: 70 };
  assert.deepEqual(objectSize(n, {}), { width: 30, depth: 30, height: 70 });
  assert.deepEqual(objectSize(n, { height: 35 }), { width: 15, depth: 15, height: 35 });
  assert.deepEqual(objectSize(n, { width: 60 }), { width: 60, depth: 60, height: 140 });
  assert.deepEqual(objectSize(n, { width: 10, depth: 20, height: 30 }), { width: 10, depth: 20, height: 30 });
});

test('linkObjectEntities: an entity linked to an object stands on it (moved or added)', async () => {
  const { linkObjectEntities } = await import('../../www/floorplan/rooms.js');
  const ents = [{ entity: 'fan.k', x: 1, y: 2, name: 'K' }, { entity: 'light.a', x: 5, y: 5 }];
  const objs = [{ id: 'o1', entity: 'fan.k', x: 100, y: 200 }, { id: 'o2', entity: 'sensor.new', x: 300, y: 400 }, { id: 'o3', x: 9, y: 9 }];
  const out = linkObjectEntities(ents, objs);
  assert.deepEqual(out[0], { entity: 'fan.k', x: 100, y: 200, name: 'K', object: 'o1' });
  assert.deepEqual(out[1], { entity: 'light.a', x: 5, y: 5 });
  assert.deepEqual(out[2], { entity: 'sensor.new', x: 300, y: 400, object: 'o2' });
  assert.equal(out.length, 3);
  assert.equal(linkObjectEntities(ents, undefined), ents);
  assert.equal(ents[0].x, 1, 'input untouched');
});
