import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isActive, timeLeft, plural, greeting, brightnessPct, dimmable, lightColor, colorOf, COLORS } from '../../www/floorplan/home/common.js';
import { chipFor, lightsOnList } from '../../www/floorplan/home/header-card.js';
import { dailyRows, hourlyItems, condition, tempColor } from '../../www/floorplan/home/weather-card.js';
import { roomInfo, roomSegment } from '../../www/floorplan/home/rooms-card.js';
import { lightTile } from '../../www/floorplan/home/lights-card.js';

const st = (entity_id, state, attributes = {}) => ({ entity_id, state, attributes });
const hassOf = (...list) => ({ states: Object.fromEntries(list.map((s) => [s.entity_id, s])) });
const NOW = Date.parse('2026-12-12T10:00:00Z');

test('isActive: idle states, timestamps in the future, climate not off', () => {
  assert.equal(isActive(st('light.a', 'on')), true);
  assert.equal(isActive(st('light.a', 'off')), false);
  assert.equal(isActive(st('vacuum.a', 'docked')), false);
  assert.equal(isActive(st('climate.a', 'heat')), true);
  assert.equal(isActive(st('sensor.t', '2026-12-12T11:00:00Z', { device_class: 'timestamp' }), NOW), true);
  assert.equal(isActive(st('sensor.t', '2026-12-12T09:00:00Z', { device_class: 'timestamp' }), NOW), false);
  assert.equal(isActive(undefined), false);
});

test('timeLeft, plural, greeting', () => {
  assert.equal(timeLeft('2026-12-12T11:23:00Z', NOW), '1 h 23 min');
  assert.equal(timeLeft('2026-12-12T10:42:00Z', NOW), '42 min');
  assert.equal(timeLeft('2026-12-12T09:00:00Z', NOW), '');
  assert.deepEqual([1, 2, 5, 12, 22, 25].map((n) => plural(n, 'a', 'b', 'c')), ['a', 'b', 'c', 'c', 'b', 'c']);
  assert.equal(greeting(8), 'Dzień dobry');
  assert.equal(greeting(15), 'Miłego popołudnia');
  assert.equal(greeting(20), 'Dobry wieczór');
  assert.equal(greeting(2), 'Dobranoc');
});

test('light helpers', () => {
  assert.equal(brightnessPct(st('light.a', 'on', { brightness: 128 })), 50);
  assert.equal(brightnessPct(st('light.a', 'on', {})), 100);
  assert.equal(brightnessPct(st('light.a', 'off', { brightness: 128 })), 0);
  assert.equal(dimmable(st('light.a', 'on', { supported_color_modes: ['onoff'] })), false);
  assert.equal(dimmable(st('light.a', 'on', { supported_color_modes: ['brightness'] })), true);
  assert.equal(lightColor(st('light.a', 'on', { color_mode: 'hs', rgb_color: [1, 2, 3] })), 'rgb(1,2,3)');
  assert.equal(lightColor(st('light.a', 'on', { color_mode: 'color_temp', rgb_color: [1, 2, 3] })), null);
  assert.equal(colorOf('blue'), COLORS.blue);
  assert.equal(colorOf(null, 'light.x'), COLORS.orange);
  assert.equal(colorOf('#123456'), '#123456');
});

test('header chips: lights, media (one per group), entities only when active', () => {
  const hass = hassOf(
    st('light.a', 'on', { friendly_name: 'A' }), st('light.b', 'on', { friendly_name: 'B' }), st('light.c', 'off'),
    st('media_player.x', 'playing', { media_title: 'Song', media_artist: 'Band', friendly_name: 'Salon', group_members: ['media_player.x', 'media_player.y'] }),
    st('media_player.y', 'playing', { media_title: 'Song', group_members: ['media_player.x', 'media_player.y'] }),
    st('sensor.end', '2026-12-12T11:23:00Z', { device_class: 'timestamp' }),
    st('vacuum.r', 'docked'),
  );
  assert.deepEqual(lightsOnList(hass), ['light.a', 'light.b']);
  const [lights] = chipFor(hass, { type: 'lights' });
  assert.equal(lights.title, '2 światła włączone');
  assert.deepEqual(lights.action.calls[0], ['light', 'turn_off', {}, { entity_id: ['light.a', 'light.b'] }]);
  const media = chipFor(hass, { type: 'media' });
  assert.equal(media.length, 1);
  assert.equal(media[0].sub, 'Band · Salon');
  const [dish] = chipFor(hass, { entity: 'sensor.end', name: 'Zmywarka' }, NOW);
  assert.equal(dish.title, '1 h 23 min do końca');
  assert.deepEqual(chipFor(hass, { entity: 'vacuum.r' }), []);
  assert.equal(chipFor(hass, { entity: 'vacuum.r', show: 'always' }).length, 1);
  assert.deepEqual(chipFor(hassOf(st('light.c', 'off')), { type: 'lights' }), []);
});

test('weather rows and hours', () => {
  const days = dailyRows([
    { datetime: '2026-12-12T12:00:00Z', condition: 'sunny', temperature: 11, templow: 9, precipitation: 0 },
    { datetime: '2026-12-13T12:00:00Z', condition: 'rainy', temperature: 15, templow: 5, precipitation: 6 },
  ], new Date('2026-12-12T10:00:00Z'));
  assert.equal(days[0].label, 'Dziś');
  assert.equal(days[1].label, 'Nd');
  assert.equal(days[1].from, 0);
  assert.equal(days[1].to, 100);
  assert.equal(days[0].from, 40);
  assert.equal(hourlyItems([{ datetime: '2026-12-12T10:00:00Z', temperature: 9.6, condition: 'sunny' }])[0].label, 'Teraz');
  assert.equal(condition('sunny')[0], 'Słonecznie');
  assert.equal(condition('weird')[0], 'weird');
  assert.equal(tempColor(-3), '#60a5fa');
  assert.equal(tempColor(30), '#f97316');
});

test('roomInfo sums up what is on', () => {
  const hass = hassOf(
    st('light.a', 'on'), st('light.b', 'off'), st('sensor.t', '21.44'), st('sensor.h', '44.2'),
    st('media_player.s', 'playing', { friendly_name: 'Sonos' }), st('climate.g', 'heat', { hvac_action: 'heating', friendly_name: 'Grzejnik' }),
    st('vacuum.r', 'docked'),
  );
  const info = roomInfo(hass, { lights: ['light.a', 'light.b'], media: ['media_player.s'], devices: ['climate.g', 'vacuum.r'], temperature: 'sensor.t', humidity: 'sensor.h' });
  assert.equal(info.summary, '1 światło · Sonos gra · Grzejnik grzeje');
  assert.equal(info.temp, '21,4°');
  assert.equal(info.hum, '44%');
  assert.deepEqual(info.on, ['light.a']);
  assert.equal(roomInfo(hassOf(st('light.b', 'off')), { lights: ['light.b'] }).summary, 'Cisza, światła zgaszone');
});

test('lightTile', () => {
  const hass = hassOf(st('light.a', 'on', { friendly_name: 'A', brightness: 255, supported_color_modes: ['brightness'] }), st('switch.p', 'on'));
  assert.deepEqual(lightTile(hass, 'light.a'), { entity: 'light.a', name: 'A', icon: 'mdi:lightbulb', on: true, unavailable: false, dim: true, pct: 100, color: null, sub: '' });
  const plug = lightTile(hass, { entity: 'switch.p', name: 'Lampa', subtitle: 'Gniazdko' });
  assert.equal(plug.dim, false);
  assert.equal(plug.icon, 'mdi:power-socket-eu');
  assert.equal(lightTile(hass, 'light.none').unavailable, true);
});

test('rooms: vacuum status and the Roborock segment of a room', () => {
  const hass = hassOf(st('vacuum.q', 'cleaning', { battery_level: 80 }));
  const info = roomInfo(hass, { name: 'Salon', vacuum: 'vacuum.q' });
  assert.equal(info.vacuum.busy, true);
  assert.equal(info.summary, 'Odkurzacz sprząta');
  assert.equal(roomInfo(hassOf(st('vacuum.q', 'docked')), { vacuum: 'vacuum.q' }).active, false);
  const segs = [{ segment: 16, name: 'Salon z aneksem' }, { segment: 18, name: 'Łazienka' }];
  assert.equal(roomSegment({ name: 'Salon' }, segs), 16);
  assert.equal(roomSegment({ name: 'Lazienka' }, segs), 18);
  assert.equal(roomSegment({ name: 'Sypialnia' }, segs), null);
  assert.equal(roomSegment({ name: 'X', vacuum_segment: 21 }, segs), 21);
  assert.equal(roomSegment({ name: 'X', vacuum_room: 'łazienka' }, segs), 18);
});

import { historyPoints, sparkPath, smoothSeries } from '../../www/floorplan/home/room-card.js';
import { climateRow } from '../../www/floorplan/home/climate-card.js';

test('room card: history points, sparkline and thermostat rows', () => {
  const pts = historyPoints([{ s: '20.5', lu: 1000 }, { s: 'unavailable', lu: 1100 }, { s: '21', lu: 1200 }]);
  assert.deepEqual(pts, [[1000000, 20.5], [1200000, 21]]);
  // steps (no smoothing) still work
  assert.equal(sparkPath(pts, 100, 20, 1000000, 1400000, 0, 0).startsWith('M0.0,20.0'), true);
  // smoothed: a curve from the left edge to the right edge, inside the box
  const d = sparkPath(pts, 100, 20, 1000000, 1400000, 0);
  assert.match(d, /^M0\.0,[\d.]+ C/);
  assert.match(d, / 100\.0,[\d.]+$/);
  const ys = [...d.matchAll(/,(-?[\d.]+)/g)].map((m) => Number(m[1]));
  assert.ok(ys.every((v) => v >= -0.01 && v <= 20.01), 'monotone curve stays inside the box');
  assert.equal(sparkPath(pts.slice(0, 1), 100, 20, 0, 1), '');
  const hass = hassOf(st('climate.g', 'heat', { friendly_name: 'G', current_temperature: 20.4, temperature: 22, hvac_action: 'heating', target_temp_step: 0.5 }));
  const r = climateRow(hass, { entity: 'climate.g', name: 'Grzejnik' });
  assert.equal(r.name, 'Grzejnik');
  assert.equal(r.action, 'grzeje');
  assert.equal(r.active, true);
  assert.equal(r.step, 0.5);
  assert.equal(climateRow(hass, 'climate.none'), null);
});

test('smoothSeries averages readings into even steps', () => {
  const pts = [[0, 10], [500, 20]];
  const s = smoothSeries(pts, 0, 1000, 2);
  assert.deepEqual(s.map((p) => p[1]), [10, 10, 20, 20]);
  assert.equal(s[0][0], 0);
  assert.equal(s[s.length - 1][0], 1000);
});

test('sparkline: a small wobble stays small with a least range', () => {
  const pts = [[0, 21], [50, 21.3], [100, 21]];
  const ys = (d) => [...d.matchAll(/,(-?[\d.]+)/g)].map((m) => Number(m[1]));
  const spread = (d) => Math.max(...ys(d)) - Math.min(...ys(d));
  assert.ok(spread(sparkPath(pts, 100, 40, 0, 100, 0, 0)) > 39);
  assert.ok(spread(sparkPath(pts, 100, 40, 0, 100, 0, 0, 3)) < 5);
});

test('vacuum: an unknown room is an error that names the rooms on the map', async () => {
  const { roomSegment, unknownRoom } = await import('../../www/floorplan/home/rooms-card.js');
  const map = [{ name: 'Kuchnia', segment: 3 }];
  assert.equal(roomSegment({ name: 'Salon' }, map), null);
  assert.match(unknownRoom({ name: 'Salon' }, map), /Salon.*Kuchnia/);
  assert.match(unknownRoom({ name: 'Salon' }, []), /mapa jest niedostępna/);
});
