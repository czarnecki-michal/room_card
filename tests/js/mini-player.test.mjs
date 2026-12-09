import { test } from 'node:test';
import assert from 'node:assert/strict';
import { miniPlayerRows } from '../../www/floorplan/mini-player.js';

test('miniPlayerRows lists playing/paused speakers, one row per group', () => {
  const hass = {
    states: {
      'media_player.a': { state: 'playing', attributes: { friendly_name: 'A', media_title: 'T', media_artist: 'X', entity_picture: '/p', group_members: ['media_player.a', 'media_player.b'] } },
      'media_player.b': { state: 'playing', attributes: { friendly_name: 'B', media_title: 'T', group_members: ['media_player.a', 'media_player.b'] } },
      'media_player.c': { state: 'paused', attributes: { friendly_name: 'C', media_title: 'Q' } },
      'media_player.d': { state: 'idle', attributes: { friendly_name: 'D' } },
      'light.x': { state: 'on', attributes: {} },
    },
  };
  const confs = [
    { entity: 'media_player.a', name: 'Salon' }, { entity: 'media_player.b' }, { entity: 'media_player.c' },
    { entity: 'media_player.d' }, { entity: 'light.x' }, { entity: 'media_player.missing' },
  ];
  assert.deepEqual(miniPlayerRows(hass, confs), [
    { entity: 'media_player.a', title: 'T', artist: 'X', picture: '/p', playing: true, speakers: ['Salon', 'B'] },
    { entity: 'media_player.c', title: 'Q', artist: '', picture: null, playing: false, speakers: ['C'] },
  ]);
});

test('miniPlayerRows: group led by an entity not on the card still shows member', () => {
  const hass = { states: { 'media_player.b': { state: 'playing', attributes: { friendly_name: 'B', group_members: ['media_player.zz', 'media_player.b'] } } } };
  assert.equal(miniPlayerRows(hass, [{ entity: 'media_player.b' }]).length, 1);
});
