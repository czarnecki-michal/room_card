import { test } from 'node:test';
import assert from 'node:assert/strict';
import { speakerModule, nowPlaying, playlistViewState } from '../../www/floorplan/modules/speaker.js';

test('nowPlaying reads media attributes', () => {
  const np = nowPlaying({
    state: 'playing',
    attributes: { media_title: 'Song', media_artist: 'Band', entity_picture: '/pic', volume_level: 0.4 },
  });
  assert.deepEqual(np, { title: 'Song', artist: 'Band', picture: '/pic', playing: true, volume: 0.4 });
});

test('nowPlaying defaults when idle or missing', () => {
  assert.deepEqual(nowPlaying({ state: 'idle', attributes: {} }), {
    title: 'Nic nie gra', artist: '', picture: null, playing: false, volume: 0,
  });
  assert.equal(nowPlaying(undefined).title, 'Nic nie gra');
});

test('playlistViewState', () => {
  assert.equal(playlistViewState({ loading: true, error: null, items: [] }), 'loading');
  assert.equal(playlistViewState({ loading: false, error: new Error('x'), items: [] }), 'error');
  assert.equal(playlistViewState({ loading: false, error: null, items: [] }), 'empty');
  assert.equal(playlistViewState({ loading: false, error: null, items: [{}] }), 'list');
});

test('speaker badge pulses when playing', () => {
  const conf = { entity: 'media_player.a' };
  assert.deepEqual(speakerModule.badge({ state: 'playing', attributes: {} }, conf), {
    icon: 'mdi:speaker', active: true, pulse: true, unavailable: false,
  });
  assert.equal(speakerModule.badge({ state: 'idle', attributes: {} }, { ...conf, icon: 'mdi:x' }).icon, 'mdi:x');
  assert.equal(speakerModule.badge(undefined, conf).unavailable, true);
});

import { friendlyError, groupCandidates, GROUPING } from '../../www/floorplan/modules/speaker.js';

test('friendlyError recognises the Spotify stream limit', () => {
  const e = friendlyError(new Error('Spotify [ixi09] has reached its limit of 1 simultaneous streams. Stop playback on another player and try again.'));
  assert.equal(e.kind, 'stream_limit');
  assert.match(e.text, /1 strumień/);
  const g = friendlyError({ message: 'Player unavailable' });
  assert.deepEqual(g, { kind: 'generic', text: 'Nie udało się: Player unavailable' });
  assert.equal(friendlyError('x').text, 'Nie udało się: x');
});

test('groupCandidates lists other configured speakers with join state', () => {
  const hass = {
    states: {
      'media_player.a': { state: 'playing', attributes: { friendly_name: 'A', supported_features: GROUPING, group_members: ['media_player.a', 'media_player.b'] } },
      'media_player.b': { state: 'playing', attributes: { friendly_name: 'B', supported_features: GROUPING, media_title: 'Song' } },
      'media_player.c': { state: 'idle', attributes: { friendly_name: 'C', supported_features: 0 } },
    },
  };
  const confs = [
    { entity: 'media_player.a' }, { entity: 'media_player.b', name: 'Bee' }, { entity: 'media_player.c' },
    { entity: 'light.x' }, { entity: 'media_player.missing' },
  ];
  assert.deepEqual(groupCandidates(hass, 'media_player.a', confs), [
    { entity: 'media_player.b', name: 'Bee', joined: true, playing: true, title: 'Song', canGroup: true },
    { entity: 'media_player.c', name: 'C', joined: false, playing: false, title: '', canGroup: false },
  ]);
});

import { playbackConflicts } from '../../www/floorplan/modules/speaker.js';

test('playbackConflicts returns other playing, ungrouped speakers', () => {
  const hass = {
    states: {
      'media_player.a': { state: 'idle', attributes: { group_members: ['media_player.a'] } },
      'media_player.b': { state: 'playing', attributes: { friendly_name: 'B' } },
      'media_player.c': { state: 'playing', attributes: { group_members: ['media_player.c', 'media_player.a'] } },
      'media_player.d': { state: 'paused', attributes: {} },
    },
  };
  const confs = ['a', 'b', 'c', 'd'].map((x) => ({ entity: `media_player.${x}` }));
  assert.deepEqual(playbackConflicts(hass, 'media_player.a', confs).map((c) => c.entity), ['media_player.b']);
});

import { volumeTargets } from '../../www/floorplan/modules/speaker.js';

test('volumeTargets single vs group', () => {
  const hass = { states: {
    'media_player.a': { state: 'playing', attributes: { friendly_name: 'A', volume_level: 0.2, group_members: ['media_player.a', 'media_player.b'] } },
    'media_player.b': { state: 'playing', attributes: { friendly_name: 'B', volume_level: 0.6, group_members: ['media_player.a', 'media_player.b'] } },
    'media_player.c': { state: 'idle', attributes: { friendly_name: 'C', volume_level: 0.5 } },
  } };
  const confs = [{ entity: 'media_player.a', name: 'Salon' }];
  assert.deepEqual(volumeTargets(hass, 'media_player.c', confs), {
    grouped: false, volume: 0.5, members: [{ entity: 'media_player.c', name: 'C', volume: 0.5 }],
  });
  const g = volumeTargets(hass, 'media_player.b', confs);
  assert.equal(g.grouped, true);
  assert.equal(g.volume, 0.4);
  assert.deepEqual(g.members.map((m) => m.name), ['Salon', 'B']);
});


import { speakerPower, powerCalls } from '../../www/floorplan/modules/speaker.js';

test('speakerPower prefers the lock entity, then native on/off, then play/stop', () => {
  const hass = { states: {
    'media_player.a': { state: 'idle', attributes: { supported_features: 384 } },
    'media_player.b': { state: 'playing', attributes: { supported_features: 0 } },
    'input_boolean.lock': { state: 'off', attributes: {} },
  } };
  assert.deepEqual(speakerPower(hass, { entity: 'media_player.a', power_entity: 'input_boolean.lock' }),
    { mode: 'lock', entity: 'input_boolean.lock', on: false, missing: false });
  assert.deepEqual(speakerPower(hass, { entity: 'media_player.a' }), { mode: 'native', on: true });
  assert.deepEqual(speakerPower(hass, { entity: 'media_player.b' }), { mode: 'playback', on: true });
});

test('powerCalls: locking stops playback first, then turns the lock off', () => {
  const me = { entity_id: 'media_player.a' };
  assert.deepEqual(powerCalls({ mode: 'lock', entity: 'switch.plug', on: true }, 'media_player.a'),
    [['media_player', 'media_stop', {}, me], ['homeassistant', 'turn_off', {}, { entity_id: 'switch.plug' }]]);
  assert.deepEqual(powerCalls({ mode: 'lock', entity: 'switch.plug', on: false }, 'media_player.a'),
    [['homeassistant', 'turn_on', {}, { entity_id: 'switch.plug' }]]);
  assert.deepEqual(powerCalls({ mode: 'native', on: false }, 'media_player.a'), [['media_player', 'turn_on', {}, me]]);
  assert.deepEqual(powerCalls({ mode: 'playback', on: true }, 'media_player.a'), [['media_player', 'media_stop', {}, me]]);
});

test('locked speaker badge shows speaker-off', () => {
  const hass = { states: { 'media_player.a': { state: 'idle', attributes: {} }, 'switch.p': { state: 'off', attributes: {} } } };
  const b = speakerModule.badge(hass.states['media_player.a'], { entity: 'media_player.a', power_entity: 'switch.p' }, hass);
  assert.equal(b.icon, 'mdi:speaker-off');
  assert.equal(b.muted, true);
});
