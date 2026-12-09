import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vacuumInfo, vacuumModule } from '../../www/floorplan/modules/vacuum.js';
import { climateInfo, climateModule, stepTarget } from '../../www/floorplan/modules/climate.js';
import { moduleFor } from '../../www/floorplan/modules/registry.js';

test('vacuumInfo maps states and battery', () => {
  const v = vacuumInfo({ state: 'cleaning', attributes: { battery_level: 76, fan_speed: 'balanced', fan_speed_list: ['quiet', 'balanced', 'turbo'] } });
  assert.deepEqual(v, { status: 'Sprząta', battery: 76, cleaning: true, docked: false, fanSpeed: 'balanced', fanSpeeds: ['quiet', 'balanced', 'turbo'] });
  assert.equal(vacuumInfo({ state: 'docked', attributes: {} }).status, 'W stacji');
  assert.equal(vacuumInfo({ state: 'returning', attributes: {} }).status, 'Wraca do stacji');
  assert.equal(vacuumInfo({ state: 'error', attributes: {} }).status, 'Błąd');
  assert.equal(vacuumInfo({ state: 'docked', attributes: {} }).battery, null);
});

test('vacuum badge animates while cleaning; module by domain', () => {
  const b = vacuumModule.badge({ state: 'cleaning', attributes: { battery_level: 50 } }, { entity: 'vacuum.r' });
  assert.deepEqual(b, { icon: 'mdi:robot-vacuum', active: true, pulse: false, unavailable: false, anim: 'clean', label: '50%' });
  assert.equal(vacuumModule.badge({ state: 'docked', attributes: {} }, { entity: 'vacuum.r' }).anim, null);
  assert.equal(moduleFor({ entity: 'vacuum.r' }), vacuumModule);
});

const trv = (action, extra = {}) => ({
  state: 'heat',
  attributes: { current_temperature: 20.4, temperature: 22, hvac_action: action, hvac_modes: ['off', 'heat', 'auto'],
    min_temp: 5, max_temp: 30, target_temp_step: 0.5, preset_modes: ['eco', 'comfort'], preset_mode: 'comfort', ...extra },
});

test('climateInfo', () => {
  assert.deepEqual(climateInfo(trv('heating')), {
    current: 20.4, target: 22, heating: true, mode: 'heat', modes: ['off', 'heat', 'auto'],
    step: 0.5, min: 5, max: 30, presets: ['eco', 'comfort'], preset: 'comfort',
  });
  assert.equal(climateInfo({ state: 'off', attributes: {} }).step, 0.5);
});

test('stepTarget rounds to step and clamps', () => {
  const info = climateInfo(trv('idle'));
  assert.equal(stepTarget(info, 22, +1), 22.5);
  assert.equal(stepTarget(info, 29.8, +1), 30);
  assert.equal(stepTarget(info, 5, -1), 5);
  assert.equal(stepTarget({ ...info, step: 1 }, 20.4, +1), 21);
});

test('climate badge shows temperature, is orange while heating, no animation or glow', () => {
  const b = climateModule.badge(trv('heating'), { entity: 'climate.s' });
  assert.deepEqual(b, { icon: 'mdi:radiator', active: true, pulse: false, unavailable: false, flat: true, label: '20.4°', color: 'rgb(255,120,60)' });
  const idle = climateModule.badge(trv('idle'), { entity: 'climate.s' });
  assert.equal(idle.active, false);
  assert.equal(climateModule.glow, undefined);
  assert.equal(moduleFor({ entity: 'climate.s' }), climateModule);
});

import { parseMaps, vacuumRooms, segmentCleanCall, normName } from '../../www/floorplan/modules/vacuum.js';

const PLAN_ROOMS = [
  { id: 'r1', name: 'Salon z aneksem' }, { id: 'r2', name: 'Łazienka mała' }, { id: 'r4', name: 'Łazienka' },
  { id: 'r5', name: 'Sypialnia' }, { id: 'r8', name: 'Balkon' },
];

test('parseMaps reads the per-entity get_maps response', () => {
  const res = { 'vacuum.r': { maps: [{ flag: 0, name: 'Dom', rooms: { 16: 'Salon', 17: 'Łazienka' } }] } };
  assert.deepEqual(parseMaps(res, 'vacuum.r'), [{ segment: 16, name: 'Salon', map: 'Dom' }, { segment: 17, name: 'Łazienka', map: 'Dom' }]);
  assert.deepEqual(parseMaps(undefined, 'vacuum.r'), []);
});

test('vacuumRooms matches by name: exact first, then prefix; unknown segments keep their name', () => {
  const segs = [{ segment: 16, name: 'Salon' }, { segment: 17, name: 'lazienka' }, { segment: 18, name: 'Kitchen' }, { segment: 19, name: 'SYPIALNIA' }];
  assert.deepEqual(vacuumRooms(PLAN_ROOMS, {}, segs), [
    { segment: 16, roomId: 'r1', name: 'Salon z aneksem' },
    { segment: 17, roomId: 'r4', name: 'Łazienka' },
    { segment: 19, roomId: 'r5', name: 'Sypialnia' },
    { segment: 18, roomId: null, name: 'Kitchen' },
  ]);
});

test('vacuumRooms: explicit conf.rooms wins over name matching', () => {
  const segs = [{ segment: 16, name: 'Salon' }, { segment: 20, name: 'Mała' }];
  const out = vacuumRooms(PLAN_ROOMS, { rooms: { r2: 20 } }, segs);
  assert.deepEqual(out, [
    { segment: 16, roomId: 'r1', name: 'Salon z aneksem' },
    { segment: 20, roomId: 'r2', name: 'Łazienka mała' },
  ]);
});

test('segmentCleanCall builds app_segment_clean like the HA Roborock integration', () => {
  assert.deepEqual(segmentCleanCall('vacuum.r', [16, 17]),
    ['vacuum', 'send_command', { entity_id: 'vacuum.r', command: 'app_segment_clean', params: [{ segments: [16, 17] }] }]);
  assert.deepEqual(segmentCleanCall('vacuum.r', [16], 2)[2].params, [{ segments: [16], repeat: 2 }]);
  assert.equal(normName('  Łazienka  Mała '), 'lazienka mala');
});
