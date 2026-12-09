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
