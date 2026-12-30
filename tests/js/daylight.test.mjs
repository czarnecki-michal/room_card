import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daylightFromSun, NIGHT_LEVEL } from '../../www/floorplan/daylight.js';

const sun = (elevation, azimuth = 180, state = elevation > 0 ? 'above_horizon' : 'below_horizon') =>
  ({ entity_id: 'sun.sun', state, attributes: { elevation, azimuth } });

test('daylight follows the sun elevation, smoothly through dusk', () => {
  assert.equal(daylightFromSun(sun(40)).level, 1);
  assert.equal(daylightFromSun(sun(-20)).level, NIGHT_LEVEL);
  const dusk = daylightFromSun(sun(1)).level;
  assert.ok(dusk > NIGHT_LEVEL && dusk < 1, String(dusk));
  assert.ok(daylightFromSun(sun(4)).level > dusk);
  assert.deepEqual([daylightFromSun(sun(30, 135)).azimuth, daylightFromSun(sun(30, 135)).elevation], [135, 30]);
});

test('without sun.sun it is day; without elevation the state decides', () => {
  assert.equal(daylightFromSun(undefined).level, 1);
  assert.equal(daylightFromSun({ state: 'below_horizon', attributes: {} }).level, NIGHT_LEVEL);
  assert.equal(daylightFromSun({ state: 'above_horizon', attributes: {} }).level, 1);
});

test('night brightness can be set', () => {
  assert.equal(daylightFromSun(sun(-20), 0.6).level, 0.6);
  assert.equal(daylightFromSun(sun(-20), 0).level, 0);
  assert.equal(daylightFromSun(sun(40), 0.6).level, 1);
});

test('sunSteps: coarse steps, no direction at night', async () => {
  const { sunSteps } = await import('../../www/floorplan/daylight.js');
  assert.deepEqual(sunSteps({ level: 0.713, azimuth: 200.4, elevation: 22.2 }), sunSteps({ level: 0.72, azimuth: 201, elevation: 21.6 }));
  assert.deepEqual(sunSteps({ level: 0.35, azimuth: 10, elevation: -20 }), sunSteps({ level: 0.35, azimuth: 90, elevation: -30 }));
  assert.deepEqual(sunSteps({ level: 1, azimuth: null, elevation: null }), { level: 1, azimuth: null, elevation: null });
});
