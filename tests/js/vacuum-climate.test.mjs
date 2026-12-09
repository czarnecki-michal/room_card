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

test('climate badge shows temperature, heats with animation and pulsing warm glow', () => {
  const b = climateModule.badge(trv('heating'), { entity: 'climate.s' });
  assert.deepEqual(b, { icon: 'mdi:radiator', active: true, pulse: false, unavailable: false, anim: 'heat', label: '20.4°', color: 'rgb(255,120,60)' });
  const idle = climateModule.badge(trv('idle'), { entity: 'climate.s' });
  assert.equal(idle.anim, null);
  assert.equal(idle.active, false);
  assert.deepEqual(climateModule.glow(trv('heating')), { on: true, color: 'rgb(255,110,50)', opacity: 0.3, pulse: true });
  assert.equal(climateModule.glow(trv('idle')).on, false);
  assert.equal(moduleFor({ entity: 'climate.s' }), climateModule);
});
