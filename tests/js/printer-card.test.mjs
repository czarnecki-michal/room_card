import test from 'node:test';
import assert from 'node:assert/strict';
import { findParts, spools, printerInfo, remainingMinutes, duration, printerPrefix } from '../../www/floorplan/home/printer-card.js';

const st = (entity_id, state, attributes = {}) => [entity_id, { entity_id, state, attributes }];
const hass = {
  states: Object.fromEntries([
    st('sensor.a1mini_x_print_status', 'running'),
    st('sensor.a1mini_x_print_progress', '64'),
    st('sensor.a1mini_x_remaining_time', '1.5', { unit_of_measurement: 'h' }),
    st('sensor.a1mini_x_current_layer', '10'),
    st('sensor.a1mini_x_total_layer_count', '100'),
    st('sensor.a1mini_x_nozzle_temp', '219'),
    st('sensor.a1mini_x_ams_1_tray_2', 'PLA', { color: '#E86A4AFF', type: 'PLA', remain: 41, active: true }),
    st('sensor.a1mini_x_ams_1_tray_1', 'PLA', { color: '#FFFFFFFF', type: 'PLA', remain: 72 }),
    st('sensor.a1mini_x_externalspool_external_spool', 'Empty', { empty: true }),
    st('light.a1mini_x_lampa', 'on'),
  ]),
  entities: { 'light.a1mini_x_lampa': { translation_key: 'chamber_light' } },
};

test('printer: finds its entities by prefix, alternate names and translation key', () => {
  assert.equal(printerPrefix(hass, { entity: 'sensor.a1mini_x_print_status' }), 'a1mini_x');
  assert.equal(printerPrefix(hass, {}), 'a1mini_x');
  const p = findParts(hass, { entity: 'sensor.a1mini_x_print_status', entities: { bed: 'sensor.moj_stol' } });
  assert.equal(p.progress, 'sensor.a1mini_x_print_progress');
  assert.equal(p.nozzle, 'sensor.a1mini_x_nozzle_temp');
  assert.equal(p.light, 'light.a1mini_x_lampa');
  assert.equal(p.bed, 'sensor.moj_stol');
  assert.equal(p.camera, undefined);
});

test('printer: spools in tray order, external last, colour without alpha', () => {
  const t = spools(hass, {}, { prefix: 'a1mini_x' });
  assert.deepEqual(t.map((x) => x.id.split('_').pop()), ['1', '2', 'spool']);
  assert.equal(t[1].color, '#E86A4A');
  assert.equal(t[1].active, true);
  assert.equal(t[2].empty, true);
  assert.equal(t[2].external, true);
});

test('printer: info while printing; times', () => {
  const p = findParts(hass, { entity: 'sensor.a1mini_x_print_status' });
  const i = printerInfo(hass, p, Date.parse('2026-01-01T10:00:00'));
  assert.equal(i.kind, 'run');
  assert.equal(i.label, 'Drukuje');
  assert.equal(i.progress, 64);
  assert.equal(i.remaining, 90);
  assert.equal(i.end.getHours(), 11);
  assert.equal(i.layer, 10);
  assert.equal(remainingMinutes({ state: '600', attributes: { unit_of_measurement: 's' } }), 10);
  assert.equal(duration(125), '2 h 05 min');
  assert.equal(duration(7), '7 min');
  const off = printerInfo({ states: {} }, {});
  assert.equal(off.kind, 'off');
});

test('printer: the little printer climbs with the print', async () => {
  const { miniGeometry } = await import('../../www/floorplan/home/printer-card.js');
  const a = miniGeometry(10, 'run');
  const b = miniGeometry(90, 'run');
  assert.ok(b.h > a.h && b.gantry < a.gantry);
  assert.equal(a.moving, true);
  assert.equal(miniGeometry(50, 'idle').h, 0);
  assert.equal(miniGeometry(100, 'done').h, 103);
  assert.equal(miniGeometry(50, 'pause').moving, false);
});

test('printer: Polish entity ids and no AMS, found through the device registry', () => {
  const P = 'a1mini_0309';
  const e = (id, key, device_id = 'dev', platform = 'bambu_lab') => [id, { entity_id: id, translation_key: key, device_id, platform }];
  const h = {
    states: Object.fromEntries([
      st(`sensor.${P}_status_druku`, 'running'),
      st(`sensor.${P}_postep_drukowania`, '20'),
      st(`button.${P}_wstrzymaj_drukowanie`, 'unknown'),
      st(`image.${P}_kamera`, 'x'),
      st(`sensor.${P}_externalspool_zewnetrzna_szpula`, 'PETG', { color: '#101010FF', type: 'PETG', name: 'PETG HF', remain: -1, active: false, empty: false }),
      st('sensor.inna_slot_1', 'PLA', { color: '#FFFFFFFF', type: 'PLA' }),
    ]),
    entities: Object.fromEntries([
      e(`sensor.${P}_status_druku`, 'print_status'),
      e(`sensor.${P}_postep_drukowania`, 'print_progress'),
      e(`button.${P}_wstrzymaj_drukowanie`, 'pause'),
      e(`image.${P}_kamera`, 'p1p_camera'),
      e(`sensor.${P}_externalspool_zewnetrzna_szpula`, 'external_spool', 'spool'),
      e('sensor.inna_slot_1', 'tray', 'other'),
    ]),
    devices: { spool: { via_device_id: 'dev' }, other: { via_device_id: 'dev2' } },
  };
  const p = findParts(h, {});
  assert.equal(p.status, `sensor.${P}_status_druku`);
  assert.equal(p.progress, `sensor.${P}_postep_drukowania`);
  assert.equal(p.pause, `button.${P}_wstrzymaj_drukowanie`);
  assert.equal(p.camera, `image.${P}_kamera`);
  const t = spools(h, {}, p);
  assert.equal(t.length, 1);
  assert.equal(t[0].external, true);
  assert.equal(t[0].active, true);
  assert.equal(t[0].remain, null);
});

test('printer: ams: false leaves the external spool; an unset spool is empty', () => {
  const t = spools(hass, { ams: false }, { prefix: 'a1mini_x' });
  assert.equal(t.length, 1);
  assert.equal(t[0].empty, true);
  assert.equal(t[0].active, false);
});
