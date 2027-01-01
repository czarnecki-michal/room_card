import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerModule, moduleFor } from '../../www/floorplan/modules/registry.js';
import { defaultModule } from '../../www/floorplan/modules/default.js';

const fakeSpeaker = { badge: () => ({}), tap: () => {} };

test('moduleFor resolves by type, then domain, then default', () => {
  registerModule('speaker', fakeSpeaker);
  assert.equal(moduleFor({ entity: 'media_player.x' }), fakeSpeaker);
  assert.equal(moduleFor({ entity: 'media_player.x', type: 'default' }), defaultModule);
  assert.equal(moduleFor({ entity: 'switch.x' }), defaultModule);
  assert.equal(moduleFor({ entity: 'light.x', type: 'nope' }), defaultModule);
});

test('default badge for light on', () => {
  const b = defaultModule.badge({ entity_id: 'light.salon', state: 'on', attributes: {} }, { entity: 'light.salon' });
  assert.deepEqual(b, { icon: 'mdi:lightbulb', active: true, pulse: false, unavailable: false });
});

test('default badge respects conf.icon and attributes.icon', () => {
  assert.equal(defaultModule.badge({ state: 'off', attributes: { icon: 'mdi:x' } }, { entity: 'fan.a' }).icon, 'mdi:x');
  assert.equal(defaultModule.badge({ state: 'off', attributes: {} }, { entity: 'fan.a', icon: 'mdi:y' }).icon, 'mdi:y');
  assert.equal(defaultModule.badge({ state: 'cleaning', attributes: {} }, { entity: 'vacuum.a' }).active, true);
});

test('default badge for missing / unavailable entity', () => {
  assert.deepEqual(defaultModule.badge(undefined, { entity: 'light.typo' }), {
    icon: 'mdi:help', active: false, pulse: false, unavailable: true,
  });
  const b = defaultModule.badge({ state: 'unavailable', attributes: {} }, { entity: 'light.a' });
  assert.equal(b.unavailable, true);
  assert.equal(b.icon, 'mdi:lightbulb');
});

test('default tap toggles or opens more-info', () => {
  const calls = [];
  const more = [];
  const hass = { callService: (...a) => calls.push(a) };
  const card = { fireMoreInfo: (id) => more.push(id) };
  defaultModule.tap({ hass, card, conf: { entity: 'light.salon' }, stateObj: { state: 'on' } });
  assert.deepEqual(calls[0], ['homeassistant', 'turn_off', { entity_id: 'light.salon' }]);
  defaultModule.tap({ hass, card, conf: { entity: 'vacuum.x' }, stateObj: { state: 'docked' } });
  assert.deepEqual(more, ['vacuum.x']);
});
