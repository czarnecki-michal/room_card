import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applianceInfo, applianceModule, programName } from '../../www/floorplan/modules/appliance.js';
import { moduleFor } from '../../www/floorplan/modules/registry.js';

const now = Date.parse('2026-12-10T14:00:00Z');
const dev = (ids) => Object.fromEntries(ids.map((id) => [id, { entity_id: id, device_id: 'd1' }]));
const S = (id, state, attributes = {}) => [id, { entity_id: id, state, attributes }];
function hass(overrides = {}) {
  const states = Object.fromEntries([
    S('sensor.zmywarka_operation_state', 'run', { friendly_name: 'Zmywarka Stan pracy' }),
    S('sensor.zmywarka_program_progress', '62', { unit_of_measurement: '%' }),
    S('sensor.zmywarka_program_finish_time', '2026-12-10T14:42:00Z', { device_class: 'timestamp' }),
    S('sensor.zmywarka_door', 'closed'),
    S('binary_sensor.zmywarka_remote_start', 'on'),
    S('sensor.zmywarka_salt_nearly_empty', 'off'),
    S('sensor.zmywarka_rinse_aid_nearly_empty', 'present'),
    S('switch.zmywarka_power', 'on'),
    S('select.zmywarka_active_program', 'dishcare_dishwasher_program_eco_50', { options: ['dishcare_dishwasher_program_eco_50', 'dishcare_dishwasher_program_quick_45'] }),
    S('button.zmywarka_pause_program', 'unknown'),
    S('button.zmywarka_resume_program', 'unknown'),
    S('button.zmywarka_stop_program', 'unknown'),
    ...Object.entries(overrides).map(([id, st]) => S(id, st)),
  ]);
  return { states, entities: dev(Object.keys(states)), devices: { d1: { id: 'd1', name: 'Zmywarka' } } };
}

test('Home Connect appliances get the appliance module by their entity ids', () => {
  for (const id of ['sensor.zmywarka_operation_state', 'sensor.dishwasher_operation_state', 'switch.pralka_power', 'sensor.bosch_sms_operation_state']) {
    assert.equal(moduleFor({ entity: id }), applianceModule, id);
  }
  assert.notEqual(moduleFor({ entity: 'sensor.salon_temperature' }), applianceModule);
});

test('applianceInfo reads state, progress, finish time, door, programme, buttons and warnings', () => {
  const i = applianceInfo(hass(), 'sensor.zmywarka_operation_state', [], now);
  assert.equal(i.kind, 'dishwasher');
  assert.deepEqual([i.state, i.label, i.running, i.finished], ['run', 'Pracuje', true, false]);
  assert.equal(i.progress, 62);
  assert.equal(i.minutesLeft, 42);
  assert.match(i.finishAt, /^\d\d:42$/);
  assert.equal(i.door, 'closed');
  assert.equal(i.program, 'Eco 50°');
  assert.equal(i.remote, true);
  assert.deepEqual(i.warnings, ['Uzupełnij nabłyszczacz']);
  assert.deepEqual(i.buttons, { pause: 'button.zmywarka_pause_program', resume: 'button.zmywarka_resume_program', stop: 'button.zmywarka_stop_program' });
  assert.deepEqual(i.power, { id: 'switch.zmywarka_power', on: true });
});

test('older Home Connect values (BSH.Common…) and a finished programme', () => {
  const h = hass({ 'sensor.zmywarka_operation_state': 'BSH.Common.EnumType.OperationState.Finished', 'sensor.zmywarka_door': 'BSH.Common.EnumType.DoorState.Open' });
  const i = applianceInfo(h, 'sensor.zmywarka_operation_state', [], now);
  assert.deepEqual([i.state, i.finished, i.running, i.door, i.finishAt], ['finished', true, false, 'open', null]);
  const b = applianceModule.badge(h.states['sensor.zmywarka_operation_state'], { entity: 'sensor.zmywarka_operation_state' }, h);
  assert.deepEqual([b.icon, b.active, b.pulse, b.label], ['mdi:dishwasher', true, true, 'Gotowe']);
});

test('badge shows the progress while running', () => {
  const h = hass();
  const b = applianceModule.badge(h.states['sensor.zmywarka_operation_state'], { entity: 'sensor.zmywarka_operation_state' }, h);
  assert.deepEqual([b.active, b.label], [true, '62%']);
});

test('programme names: Home Connect keys to Polish', () => {
  assert.equal(programName('dishcare_dishwasher_program_intensiv_70'), 'Intensywny 70°');
  assert.equal(programName('Dishcare.Dishwasher.Program.Quick45'), 'Szybki 45°');
  assert.equal(programName('dishcare_dishwasher_program_some_new_thing'), 'Some new thing');
});
