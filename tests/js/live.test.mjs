import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { live, waiting, setSoon, predict, track, sending } from '../../www/floorplan/live.js';

const st = (entity_id, state, attributes = {}) => ({ entity_id, state, attributes });
const tick = () => new Promise((r) => queueMicrotask(r));

function setup(...list) {
  const said = [];
  const calls = [];
  const card = {
    isConnected: true,
    set hass(h) { this._hass = live(h, this); },
    dispatchEvent(e) { said.push(e.detail.message); },
  };
  const ha = (states, callService = async (...a) => { calls.push(a); }) => ({ states, callService });
  const states = Object.fromEntries(list.map((s) => [s.entity_id, s]));
  card.hass = ha(states);
  return { card, calls, said, state: (id) => card._hass.states[id], push: (s) => { states[s.entity_id] = s; card.hass = ha({ ...states }); }, ha, states };
}

test('a toggle shows at once and is dropped when the device confirms', async () => {
  const t = setup(st('light.a', 'on', { brightness: 100 }), st('light.b', 'off'));
  t.card._hass.callService('homeassistant', 'toggle', { entity_id: 'light.a' });
  await tick();
  assert.equal(t.state('light.a').state, 'off');
  assert.ok(waiting('light.a', 'state'));
  assert.equal(t.state('light.b'), t.states['light.b'], 'others untouched');
  t.push(st('light.a', 'off'));
  assert.equal(waiting('light.a'), false);
  assert.equal(t.state('light.a'), t.states['light.a']);
});

test('on and off again before the answer: the old state is not taken for it', async () => {
  const t = setup(st('light.c', 'off'));
  const call = (s) => t.card._hass.callService('light', s, { entity_id: 'light.c' });
  call('turn_on');
  await tick();
  call('turn_off');
  await tick();
  assert.equal(t.state('light.c').state, 'off');
  t.push(st('light.c', 'on'));
  assert.equal(t.state('light.c').state, 'off', 'the first tap arriving does not flash');
  t.push(st('light.c', 'off'));
  assert.equal(waiting('light.c'), false);
});

test('a failed call gives the real state back; no answer does too, with a message', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const t = setup(st('switch.a', 'off', { friendly_name: 'Wiatrak' }));
  t.card.hass = t.ha(t.states, async () => { throw new Error('x'); });
  await t.card._hass.callService('switch', 'turn_on', {}, { entity_id: 'switch.a' }).catch(() => {});
  for (let i = 0; i < 5; i++) await tick();
  assert.equal(t.state('switch.a').state, 'off');
  t.card.hass = t.ha(t.states);
  t.card._hass.callService('switch', 'turn_on', {}, { entity_id: 'switch.a' });
  await tick();
  assert.equal(t.state('switch.a').state, 'on');
  mock.timers.tick(10100);
  await tick();
  assert.equal(t.state('switch.a').state, 'off');
  assert.deepEqual(t.said, ['Wiatrak: urządzenie nie potwierdziło zmiany']);
  mock.timers.reset();
});

test('setSoon: one call with the last value, per entity', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const t = setup(st('climate.a', 'heat', { temperature: 20 }), st('climate.b', 'heat', { temperature: 18 }));
  const sent = [];
  for (const v of [20.5, 21, 21.5]) setSoon(t.card._hass, t.card, 'climate.a', 'temperature', v, (x) => sent.push(['a', x]));
  setSoon(t.card._hass, t.card, 'climate.b', 'temperature', 17.5, (x) => sent.push(['b', x]));
  await tick();
  assert.equal(t.state('climate.a').attributes.temperature, 21.5);
  mock.timers.tick(700);
  assert.deepEqual(sent, [['a', 21.5], ['b', 17.5]]);
  mock.timers.reset();
});

test('predict: what a call leads to', () => {
  const ac = st('climate.k', 'off', { hvac_modes: ['off', 'cool', 'heat'] });
  assert.equal(predict('climate', 'turn_on', {}, ac).state.ok('dry'), true);
  assert.equal(predict('light', 'turn_on', { brightness_pct: 40 }, st('light.x', 'off')).brightness.value, 102);
  assert.equal(predict('media_player', 'media_play_pause', {}, st('media_player.x', 'playing')).state.value, 'paused');
  assert.equal(predict('button', 'press', {}, st('button.x', 'unknown')), null);
});

test('three quick taps: reports of the earlier ones do not flash', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const t = setup(st('light.q', 'off'));
  for (const s of ['turn_on', 'turn_off', 'turn_on']) t.card._hass.callService('light', s, { entity_id: 'light.q' });
  const seen = [];
  for (const s of ['on', 'off', 'on']) {
    t.push(st('light.q', s));
    seen.push(t.state('light.q').state);
    mock.timers.tick(250);
  }
  assert.deepEqual(seen, ['on', 'on', 'on']);
  mock.timers.tick(2000);
  await tick();
  t.push(st('light.q', 'off'));
  assert.equal(t.state('light.q').state, 'off', 'later changes show again');
  mock.timers.reset();
});

test('a thermostat that rounds: its value is the answer, no message', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const t = setup(st('climate.r', 'heat', { temperature: 22 }));
  t.card._hass.callService('climate', 'set_temperature', { temperature: 24.5 }, { entity_id: 'climate.r' });
  t.push(st('climate.r', 'heat', { temperature: 25 }));
  assert.equal(t.state('climate.r').attributes.temperature, 24.5);
  mock.timers.tick(3200);
  await tick();
  assert.equal(t.state('climate.r').attributes.temperature, 25);
  mock.timers.tick(40000);
  assert.deepEqual(t.said, []);
  mock.timers.reset();
});

test('plus, then off at once: nothing is sent after switching off; another call goes after the value', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const t = setup(st('climate.o', 'heat', { temperature: 20, hvac_modes: ['off', 'heat'] }));
  const call = (s, d = {}) => t.card._hass.callService('climate', s, d, { entity_id: 'climate.o' });
  const plus = (v) => setSoon(t.card._hass, t.card, 'climate.o', 'temperature', v, (temperature) => call('set_temperature', { temperature }));
  plus(20.5);
  call('set_preset_mode', { preset_mode: 'eco' });
  plus(21);
  call('turn_off');
  mock.timers.tick(2000);
  assert.deepEqual(t.calls.map((c) => c[1]), ['set_temperature', 'set_preset_mode', 'turn_off']);
  mock.timers.reset();
});

test('a small step of the volume counts; a seek and a stop show at once', async () => {
  const t = setup(st('media_player.a', 'playing', { volume_level: 0.4, media_position: 60, media_title: 'X' }));
  const call = (s, d = {}) => t.card._hass.callService('media_player', s, d, { entity_id: 'media_player.a' });
  call('volume_set', { volume_level: 0.41 });
  await tick();
  assert.equal(t.state('media_player.a').attributes.volume_level, 0.41);
  call('media_seek', { seek_position: 190 });
  await tick();
  assert.equal(t.state('media_player.a').attributes.media_position, 190);
  call('media_stop');
  await tick();
  assert.equal(t.state('media_player.a').state, 'idle');
});

test('a button whose effect shows elsewhere: sent until the other entity changes', async () => {
  const t = setup(st('sensor.print', 'running'));
  track(t.card._hass, t.card, 'sensor.print', 'pause');
  await tick();
  assert.equal(sending('sensor.print'), 'pause');
  t.push(st('sensor.print', 'pause'));
  assert.equal(sending('sensor.print'), null);
  assert.equal(predict('media_player', 'turn_on', {}, st('media_player.tv', 'standby')).state.ok('idle'), false);
});
