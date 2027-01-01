import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lightCaps, lightGlow, lightModule, kelvinToRgb } from '../../www/floorplan/modules/light.js';
import { moduleFor } from '../../www/floorplan/modules/registry.js';

const st = (state, attributes = {}) => ({ entity_id: 'light.a', state, attributes });

test('lightCaps from supported_color_modes', () => {
  assert.deepEqual(lightCaps(st('on', { supported_color_modes: ['onoff'] })),
    { brightness: false, colorTemp: false, color: false, minK: 2000, maxK: 6500 });
  assert.deepEqual(lightCaps(st('on', { supported_color_modes: ['brightness'] })).brightness, true);
  const c = lightCaps(st('on', { supported_color_modes: ['color_temp', 'hs'], min_color_temp_kelvin: 2200, max_color_temp_kelvin: 6000 }));
  assert.deepEqual(c, { brightness: true, colorTemp: true, color: true, minK: 2200, maxK: 6000 });
});

test('lightGlow color and opacity', () => {
  assert.deepEqual(lightGlow(st('off', { brightness: 255 })), { on: false, color: 'rgb(255,196,107)', opacity: 0 });
  const g = lightGlow(st('on', { brightness: 255, rgb_color: [255, 0, 0] }));
  assert.deepEqual(g, { on: true, color: 'rgb(255,0,0)', opacity: 0.4 });
  assert.equal(lightGlow(st('on', { brightness: 0 })).opacity, 0.12);
  assert.equal(lightGlow(st('on', {})).color, 'rgb(255,196,107)');
  assert.equal(lightGlow(undefined).on, false);
});

test('kelvinToRgb warm vs cold', () => {
  const warm = kelvinToRgb(2700);
  const cold = kelvinToRgb(6500);
  assert.equal(warm[0], 255);
  assert.ok(warm[2] < cold[2]);
});

test('light badge carries color; module chosen for light domain', () => {
  const b = lightModule.badge(st('on', { rgb_color: [0, 128, 255], brightness: 100 }), { entity: 'light.a' });
  assert.equal(b.icon, 'mdi:lightbulb');
  assert.equal(b.active, true);
  assert.equal(b.color, 'rgb(0,128,255)');
  assert.equal(moduleFor({ entity: 'light.a' }), lightModule);
});

test('a tap toggles every light; holding a dimmable one opens the popup', () => {
  const calls = [];
  const opened = [];
  const hass = { callService: (...a) => calls.push(a) };
  const card = { openPopup: (el) => opened.push(el), fireMoreInfo() {} };
  lightModule.tap({ hass, card, conf: { entity: 'light.a' }, stateObj: st('on', { supported_color_modes: ['onoff'] }) });
  lightModule.tap({ hass, card, conf: { entity: 'light.a' }, stateObj: st('on', { supported_color_modes: ['brightness'] }) });
  assert.deepEqual(calls, [['homeassistant', 'turn_off', { entity_id: 'light.a' }], ['homeassistant', 'turn_off', { entity_id: 'light.a' }]]);
  assert.equal(opened.length, 0);
  assert.equal(lightModule.hold({ hass, card, conf: { entity: 'light.a' }, stateObj: st('on', { supported_color_modes: ['onoff'] }) }), false);
  globalThis.document = { createElement: (t) => ({ tag: t }) };
  lightModule.hold({ hass, card, conf: { entity: 'light.a' }, stateObj: st('on', { supported_color_modes: ['brightness'] }) });
  delete globalThis.document;
  assert.equal(opened[0].tag, 'floorplan-light-popup');
});

test('light module exposes glow; multi-entity power logic', async () => {
  const { powerAction } = await import('../../www/floorplan/modules/light.js');
  assert.equal(typeof lightModule.glow, 'function');
  const states = { 'light.a': st('off'), 'light.b': st('on') };
  assert.equal(powerAction(states, ['light.a', 'light.b']), 'turn_off');
  assert.equal(powerAction(states, ['light.a']), 'turn_on');
});
