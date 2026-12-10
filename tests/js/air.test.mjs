import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deviceSiblings, shortName, findSensor } from '../../www/floorplan/modules/device.js';
import { fanModule, humidifierModule, fanInfo, humidifierInfo, currentHumidity, modeName } from '../../www/floorplan/modules/air.js';
import { moduleFor } from '../../www/floorplan/modules/registry.js';

const hass = {
  states: {
    'fan.klarta': { state: 'on', attributes: { friendly_name: 'Klarta', supported_features: 9, percentage: 50, percentage_step: 25, preset_modes: ['auto', 'sleep'], preset_mode: 'auto' } },
    'sensor.klarta_pm2_5': { state: '12.4', attributes: { friendly_name: 'Klarta PM2.5', device_class: 'pm25', unit_of_measurement: 'µg/m³' } },
    'sensor.klarta_filter': { state: '73', attributes: { friendly_name: 'Klarta Filtr', unit_of_measurement: '%' } },
    'switch.klarta_lock': { state: 'on', attributes: { friendly_name: 'Klarta Blokada' } },
    'select.klarta_led': { state: 'dim', attributes: { friendly_name: 'Klarta LED', options: ['bright', 'dim'] } },
    'sensor.other': { state: '1', attributes: { friendly_name: 'Other' } },
    'humidifier.smartmi': { state: 'on', attributes: { friendly_name: 'Smartmi', humidity: 50, available_modes: ['Auto', 'Silent'], mode: 'Auto' } },
    'sensor.smartmi_humidity': { state: '41', attributes: { friendly_name: 'Smartmi Humidity', device_class: 'humidity', unit_of_measurement: '%' } },
    'fan.ceiling': { state: 'on', attributes: { friendly_name: 'Wiatrak', supported_features: 3, percentage: 33, oscillating: true } },
  },
  entities: {
    'fan.klarta': { device_id: 'k' }, 'sensor.klarta_pm2_5': { device_id: 'k' },
    'sensor.klarta_filter': { device_id: 'k', entity_category: 'diagnostic' }, 'switch.klarta_lock': { device_id: 'k' },
    'select.klarta_led': { device_id: 'k' }, 'sensor.other': { device_id: 'x' },
    'humidifier.smartmi': { device_id: 's' }, 'sensor.smartmi_humidity': { device_id: 's' },
  },
  devices: { k: { name: 'Klarta' }, s: { name: 'Smartmi', name_by_user: null } },
};

test('deviceSiblings groups the same device entities, diagnostics last', () => {
  const sib = deviceSiblings(hass, 'fan.klarta');
  assert.deepEqual(sib.sensors.map((s) => [s.id, s.name]), [['sensor.klarta_pm2_5', 'PM2.5'], ['sensor.klarta_filter', 'Filtr']]);
  assert.deepEqual(sib.switches, [{ id: 'switch.klarta_lock', name: 'Blokada', on: true }]);
  assert.deepEqual(sib.selects, [{ id: 'select.klarta_led', name: 'LED', value: 'dim', options: ['bright', 'dim'] }]);
  assert.equal(findSensor(sib, 'pm25').value, '12.4');
  assert.deepEqual(deviceSiblings({ states: hass.states }, 'fan.klarta'), { sensors: [], switches: [], selects: [], buttons: [] });
  assert.equal(deviceSiblings({ states: hass.states }, 'fan.klarta', ['sensor.other']).sensors[0].name, 'Other');
  assert.equal(shortName(hass, 'switch.klarta_lock', 'Klarta'), 'Blokada');
});

test('purifier badge shows PM2.5; a plain fan spins', () => {
  const b = fanModule.badge(hass.states['fan.klarta'], { entity: 'fan.klarta' }, hass);
  assert.deepEqual([b.icon, b.active, b.label, b.anim], ['mdi:air-purifier', true, '12 µg', null]);
  const f = fanModule.badge(hass.states['fan.ceiling'], { entity: 'fan.ceiling' }, hass);
  assert.deepEqual([f.icon, f.anim, f.label], ['mdi:fan', 'spin', null]);
  assert.equal(moduleFor({ entity: 'fan.x' }), fanModule);
  assert.equal(moduleFor({ entity: 'humidifier.x' }), humidifierModule);
});

test('fanInfo reads speed, presets and oscillation support', () => {
  assert.deepEqual(fanInfo(hass.states['fan.klarta']), { on: true, percentage: 50, step: 25, speed: true, oscillating: false,
    canOscillate: false, presets: ['auto', 'sleep'], preset: 'auto' });
  assert.equal(fanInfo(hass.states['fan.ceiling']).canOscillate, true);
});

test('humidifier: current humidity falls back to the device sensor', () => {
  assert.deepEqual(currentHumidity(hass, { entity: 'humidifier.smartmi' }), { value: 41, sensor: 'sensor.smartmi_humidity' });
  const b = humidifierModule.badge(hass.states['humidifier.smartmi'], { entity: 'humidifier.smartmi' }, hass);
  assert.deepEqual([b.icon, b.label, b.active], ['mdi:air-humidifier', '41%', true]);
  assert.equal(humidifierInfo(hass.states['humidifier.smartmi']).target, 50);
  assert.equal(modeName('Silent'), 'Cichy');
  assert.equal(modeName('Level3'), 'Level3');
});
