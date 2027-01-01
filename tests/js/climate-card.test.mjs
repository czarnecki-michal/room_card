import { test } from 'node:test';
import assert from 'node:assert/strict';
import { climateRow, barRange, barPct, snap } from '../../www/floorplan/home/climate-card.js';

const row = (state, attributes) => climateRow({ states: { 'climate.x': { entity_id: 'climate.x', state, attributes } } }, 'climate.x');

test('thermostat tile: words and colour', () => {
  const pick = ({ action, tone, active, off }) => ({ action, tone, active, off });
  assert.deepEqual(pick(row('heat', { hvac_action: 'heating' })), { action: 'grzeje', tone: 'heat', active: true, off: false });
  assert.deepEqual(pick(row('heat', { hvac_action: 'idle' })), { action: 'czeka', tone: 'heat', active: false, off: false });
  assert.deepEqual(pick(row('cool', {})), { action: 'chłodzi', tone: 'cool', active: true, off: false });
  assert.deepEqual(pick(row('off', {})), { action: 'wyłączony', tone: 'off', active: false, off: true });
  assert.equal(row('unavailable', {}).action, 'nie odpowiada');
});

test('thermostat bar: the useful range, steps', () => {
  const r = row('heat', { min_temp: 4, max_temp: 35, target_temp_step: 0.5 });
  assert.deepEqual(barRange(r), { min: 10, max: 30 });
  assert.equal(barPct(20, barRange(r)), 50);
  assert.equal(barPct(40, barRange(r)), 100);
  assert.equal(snap(r, 20.3), 20.5);
  assert.equal(snap(r, 99), 35);
});
