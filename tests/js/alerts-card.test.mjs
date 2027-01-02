import test from 'node:test';
import assert from 'node:assert/strict';
import { alertActive, alertText, isSmall, smallText } from '../../www/floorplan/home/alerts-card.js';

const st = (state, attributes = {}) => ({ state, attributes });

test('alertActive: state, state_not, above, below, attribute', () => {
  assert.equal(alertActive({ state: 'finished' }, st('Finished')), true);
  assert.equal(alertActive({ state: ['finished', 'ready'] }, st('run')), false);
  assert.equal(alertActive({ state_not: 'ok' }, st('problem')), true);
  assert.equal(alertActive({ state_not: 'ok' }, st('ok')), false);
  assert.equal(alertActive({ above: 0 }, st('3')), true);
  assert.equal(alertActive({ above: 0 }, st('0')), false);
  assert.equal(alertActive({ below: 15 }, st('9')), true);
  assert.equal(alertActive({ below: 15 }, st('40')), false);
  assert.equal(alertActive({ attribute: 'moisture_status', state: 'Low' }, st('problem', { moisture_status: 'Low' })), true);
  assert.equal(alertActive({ below: 15 }, st('unavailable')), false);
  assert.equal(alertActive({}, undefined), false);
});

test('plants and batteries get small chips with the name only', () => {
  const plant = { entity: 'plant.monstera', name: 'Monstera', text: '{name} potrzebuje uwagi' };
  const battery = { entity: 'sensor.x', name: 'Szeflera', icon: 'mdi:battery-10', below: 15 };
  const hass = { states: {} };
  assert.deepEqual([plant, battery, { entity: 'todo.x', above: 0 }, { ...plant, small: false }].map(isSmall), [true, true, false, false]);
  assert.equal(smallText(hass, plant, st('problem')), 'Monstera');
  assert.equal(smallText(hass, battery, st('8')), 'Szeflera 8%');
  assert.equal(smallText(hass, battery, st('8', { unit_of_measurement: '%' })), 'Szeflera 8%');
});

test('alertText fills name, state and attributes', () => {
  const hass = { states: { 'plant.monstera': st('problem', { friendly_name: 'Monstera', moisture: 12 }) } };
  const a = { entity: 'plant.monstera', text: '{name}: wilgotność {attr.moisture}%' };
  assert.equal(alertText(hass, a, hass.states['plant.monstera']), 'Monstera: wilgotność 12%');
  assert.equal(alertText(hass, { entity: 'plant.monstera', name: 'Kwiatek' }, hass.states['plant.monstera']), 'Kwiatek: problem');
  assert.equal(alertText(hass, { entity: 'x', text: 'Bateria {state}%' }, st('9.4')), 'Bateria 9%');
});

import { humidityNote } from '../../www/floorplan/home/rooms-card.js';
test('humidityNote: only outside the range', () => {
  const hass = { states: { 's.h': st('44.2') } };
  assert.equal(humidityNote(hass, { humidity: 's.h' }), null);
  assert.deepEqual(humidityNote(hass, { humidity: 's.h', humidity_range: [50, 70] }), { text: '44% · sucho', level: 'low' });
  hass.states['s.h'] = st('66');
  assert.deepEqual(humidityNote(hass, { humidity: 's.h' }), { text: '66% · wilgotno', level: 'high' });
  assert.equal(humidityNote(hass, { humidity: 's.h', humidity_always: true, humidity_range: [30, 70] }).text, '66% wilg.');
});

import { snapshotUrl } from '../../www/floorplan/modules/camera.js';
import { moduleFor } from '../../www/floorplan/modules/registry.js';
test('camera: snapshot url and module', () => {
  assert.equal(snapshotUrl({ attributes: { entity_picture: '/api/camera_proxy/camera.a?token=x' } }, 5), '/api/camera_proxy/camera.a?token=x&t=5');
  assert.equal(snapshotUrl({ attributes: {} }), null);
  assert.equal(moduleFor({ entity: 'camera.a' }).badge({ state: 'streaming', attributes: {} }, {}).icon, 'mdi:cctv');
});

import { streamUrl } from '../../www/floorplan/modules/camera.js';
test('camera: MJPEG stream url from the access token', () => {
  assert.equal(streamUrl({ entity_id: 'camera.a', attributes: { access_token: 'ab c' } }), '/api/camera_proxy_stream/camera.a?token=ab%20c');
  assert.equal(streamUrl({ entity_id: 'camera.a', attributes: {} }), null);
});

test('an alert can ask for a device that is gone', () => {
  assert.equal(alertActive({ state: 'unavailable' }, st('unavailable')), true);
  assert.equal(alertActive({ state: ['error', 'unavailable'] }, st('unavailable')), true);
  assert.equal(alertActive({ state: 'error' }, st('unavailable')), false);
  assert.equal(alertActive({ state_not: 'ok' }, st('unavailable')), false);
});
