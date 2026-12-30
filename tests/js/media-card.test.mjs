import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSpeakers, normalizeStations, stationCalls, activeStationIndex, pickSpeaker, leaderOf,
  nowPlayingInfo, mediaProgress, formatTime, nextRepeat, libraryItem, searchSections, playItemCall, visibleTabs,
} from '../../www/floorplan/media-card.js';

const st = (id, state, attributes = {}) => ({ entity_id: id, state, attributes });

test('normalizeSpeakers takes strings and objects, media players only', () => {
  assert.deepEqual(normalizeSpeakers({ entities: ['media_player.a', { entity: 'media_player.b', name: 'B' }, 'light.x'] }),
    [{ entity: 'media_player.a' }, { entity: 'media_player.b', name: 'B' }]);
  assert.deepEqual(normalizeSpeakers({ entity: 'media_player.a' }), [{ entity: 'media_player.a' }]);
});

test('normalizeStations recognises url, uri, script and service stations', () => {
  const s = normalizeStations([
    { name: 'TOK', url: 'https://x/tok.mp3' },
    { name: 'Szczecin', script: 'script.radio_szczecin' },
    { name: 'MA', uri: 'library://radio/3' },
    { name: 'Svc', service: 'scene.turn_on', data: { a: 1 } },
    { name: 'nothing' },
  ]);
  assert.deepEqual(s.map((x) => x.kind), ['url', 'script', 'ma', 'service']);
  assert.equal(s[0].icon, 'mdi:radio');
  assert.equal(s[0].colors, null);
  assert.deepEqual(normalizeStations([{ url: 'x', color: '#123' }])[0].colors, ['#123', '#123']);
});

test('stationCalls builds the right service call', () => {
  const [url, script, ma, svc] = normalizeStations([
    { url: 'https://x/a.mp3' }, { script: 'script.r' }, { uri: 'library://radio/1' }, { service: 'scene.turn_on', data: { a: 1 } },
  ]);
  const me = { entity_id: 'media_player.s' };
  assert.deepEqual(stationCalls(url, 'media_player.s'),
    [['media_player', 'play_media', { media_content_id: 'https://x/a.mp3', media_content_type: 'music' }, me]]);
  assert.deepEqual(stationCalls(script, 'media_player.s'),
    [['script', 'turn_on', { variables: { entity_id: 'media_player.s' } }, { entity_id: 'script.r' }]]);
  assert.deepEqual(stationCalls(ma, 'media_player.s'),
    [['music_assistant', 'play_media', { media_id: 'library://radio/1', media_type: 'radio', enqueue: 'replace' }, me]]);
  assert.deepEqual(stationCalls(svc, 'media_player.s'), [['scene', 'turn_on', { a: 1 }, me]]);
});

test('activeStationIndex matches the stream address or the station name', () => {
  const stations = normalizeStations([{ name: 'Radio Szczecin', script: 'script.r' }, { name: 'TOK FM', url: 'https://x/tok' }]);
  assert.equal(activeStationIndex(stations, st('m', 'playing', { media_content_id: 'https://x/tok' })), 1);
  assert.equal(activeStationIndex(stations, st('m', 'playing', { media_title: 'Radio Szczecin – na żywo' })), 0);
  assert.equal(activeStationIndex(stations, st('m', 'idle', { media_content_id: 'https://x/tok' })), -1);
  assert.equal(activeStationIndex(stations, st('m', 'playing', { media_title: 'Song' })), -1);
});

test('pickSpeaker prefers the picked one, then playing, then paused, then the first', () => {
  const speakers = normalizeSpeakers({ entities: ['media_player.a', 'media_player.b', 'media_player.c'] });
  const hass = { states: {
    'media_player.a': st('media_player.a', 'idle'), 'media_player.b': st('media_player.b', 'paused'),
    'media_player.c': st('media_player.c', 'playing'),
  } };
  assert.equal(pickSpeaker(hass, speakers, null), 'media_player.c');
  assert.equal(pickSpeaker(hass, speakers, 'media_player.a'), 'media_player.a');
  assert.equal(pickSpeaker(hass, speakers, 'media_player.zzz'), 'media_player.c');
  hass.states['media_player.c'] = st('media_player.c', 'idle');
  assert.equal(pickSpeaker(hass, speakers, null), 'media_player.b');
  hass.states['media_player.b'] = st('media_player.b', 'off');
  assert.equal(pickSpeaker(hass, speakers, null), 'media_player.a');
});

test('leaderOf follows the group leader', () => {
  const hass = { states: {
    'media_player.a': st('media_player.a', 'playing', { group_members: ['media_player.a', 'media_player.b'] }),
    'media_player.b': st('media_player.b', 'playing', { group_members: ['media_player.a', 'media_player.b'] }),
    'media_player.c': st('media_player.c', 'idle', { group_members: ['media_player.c'] }),
  } };
  assert.equal(leaderOf(hass, 'media_player.b'), 'media_player.a');
  assert.equal(leaderOf(hass, 'media_player.c'), 'media_player.c');
});

test('nowPlayingInfo hides stale media when idle', () => {
  const np = nowPlayingInfo(st('m', 'playing', { media_title: 'T', media_artist: 'A', media_album_name: 'Al', volume_level: 0.5, repeat: 'one', shuffle: true }));
  assert.equal(np.title, 'T');
  assert.equal(np.album, 'Al');
  assert.equal(np.repeat, 'one');
  assert.equal(np.shuffle, true);
  // a player that reports "idle" while paused keeps its track
  assert.equal(nowPlayingInfo(st('m', 'idle', { media_title: 'Paused song' })).title, 'Paused song');
  assert.equal(nowPlayingInfo(st('m', 'idle', { media_title: 'Paused song' })).playing, false);
  assert.equal(nowPlayingInfo(st('m', 'idle', {})).title, 'Nic nie gra');
  assert.equal(nowPlayingInfo(st('m', 'off', { media_title: 'Old' })).title, 'Nic nie gra');
  assert.equal(nowPlayingInfo(undefined).active, false);
});

test('mediaProgress runs on while playing and stops at the end', () => {
  const t0 = Date.parse('2026-01-01T00:00:00Z');
  const a = { media_duration: 200, media_position: 50, media_position_updated_at: '2026-01-01T00:00:00Z' };
  assert.deepEqual(mediaProgress(st('m', 'playing', a), t0 + 10000), { position: 60, duration: 200, pct: 30 });
  assert.equal(mediaProgress(st('m', 'paused', a), t0 + 10000).position, 50);
  assert.equal(mediaProgress(st('m', 'playing', a), t0 + 999000).position, 200);
  assert.equal(mediaProgress(st('m', 'playing', {}), t0).duration, 0);
});

test('formatTime and nextRepeat', () => {
  assert.equal(formatTime(5), '0:05');
  assert.equal(formatTime(249), '4:09');
  assert.equal(formatTime(3725), '1:02:05');
  assert.equal(nextRepeat('off'), 'all');
  assert.equal(nextRepeat('all'), 'one');
  assert.equal(nextRepeat('one'), 'off');
});

test('libraryItem and searchSections flatten Music Assistant responses', () => {
  assert.deepEqual(libraryItem({ media_type: 'album', uri: 'u', name: 'N', image: 'i', artists: [{ name: 'X' }, { name: 'Y' }] }),
    { uri: 'u', name: 'N', type: 'album', image: 'i', subtitle: 'X, Y' });
  assert.equal(libraryItem({ media_type: 'artist', uri: 'u', name: 'N', image: { path: 'p' } }).image, 'p');
  const secs = searchSections({ tracks: [{ media_type: 'track', uri: 't', name: 'T' }], albums: [], radio: [{ media_type: 'radio', uri: 'r', name: 'R' }] });
  assert.deepEqual(secs.map((s) => s.key), ['tracks', 'radio']);
});

test('playItemCall: tracks play now, the rest replace the queue', () => {
  assert.equal(playItemCall({ uri: 'u', type: 'track' }, 'media_player.a')[2].enqueue, 'play');
  assert.equal(playItemCall({ uri: 'u', type: 'playlist' }, 'media_player.a')[2].enqueue, 'replace');
});

test('visibleTabs leaves out Music Assistant tabs without it', () => {
  assert.deepEqual(visibleTabs({}, { stations: 2, ma: false }), ['radio']);
  assert.deepEqual(visibleTabs({}, { stations: 0, ma: true }), ['radio', 'playlists', 'albums', 'artists', 'search']);
  assert.deepEqual(visibleTabs({ tabs: ['search', 'tracks'] }, { stations: 0, ma: true }), ['search', 'tracks']);
  assert.deepEqual(visibleTabs({}, { stations: 0, ma: false }), []);
});

import { isMaPlayer } from '../../www/floorplan/media-card.js';

test('pickSpeaker prefers a Music Assistant player when nothing plays', () => {
  const speakers = normalizeSpeakers({ entities: ['media_player.native', 'media_player.ma'] });
  const hass = {
    states: { 'media_player.native': st('media_player.native', 'idle'), 'media_player.ma': st('media_player.ma', 'idle') },
    entities: { 'media_player.ma': { platform: 'music_assistant' }, 'media_player.native': { platform: 'esphome' } },
  };
  assert.equal(isMaPlayer(hass, 'media_player.ma'), true);
  assert.equal(pickSpeaker(hass, speakers, null), 'media_player.ma');
  hass.states['media_player.native'] = st('media_player.native', 'playing');
  assert.equal(pickSpeaker(hass, speakers, null), 'media_player.native');
  assert.equal(pickSpeaker({ states: hass.states }, speakers, 'media_player.ma'), 'media_player.ma');
});

import { stopTargets } from '../../www/floorplan/media-card.js';

test('search stations and stopping the other speakers', () => {
  const [a, b] = normalizeStations([{ name: 'Radio Szczecin', search: true }, { name: 'X', search: 'Radio X FM' }]);
  assert.equal(a.kind, 'search');
  assert.equal(a.query, 'Radio Szczecin');
  assert.equal(b.query, 'Radio X FM');
  const hass = { states: {
    'media_player.a': st('media_player.a', 'idle', { group_members: ['media_player.a', 'media_player.c'] }),
    'media_player.b': st('media_player.b', 'playing'),
    'media_player.c': st('media_player.c', 'playing', { group_members: ['media_player.a', 'media_player.c'] }),
    'media_player.old': st('media_player.old', 'playing'),
    'media_player.off': st('media_player.off', 'idle'),
  } };
  const speakers = normalizeSpeakers({ entities: ['media_player.a', 'media_player.b', 'media_player.c', 'media_player.off'] });
  assert.deepEqual(stopTargets(hass, 'media_player.a', speakers, ['media_player.old']), ['media_player.b', 'media_player.old']);
});

import { maPanelUrl } from '../../www/floorplan/media-card.js';

test('maPanelUrl: from the config, else the Music Assistant panel in the sidebar', () => {
  const hass = { panels: { lovelace: { url_path: 'lovelace', title: null }, ma: { url_path: 'd5369777_music_assistant', title: 'Music Assistant' } } };
  assert.equal(maPanelUrl(hass), '/d5369777_music_assistant');
  assert.equal(maPanelUrl(hass, 'http://ma.local:8095'), 'http://ma.local:8095');
  assert.equal(maPanelUrl({ panels: { lovelace: { url_path: 'lovelace' } } }), null);
});

import { groupVolumes, moveKind, pickSession } from '../../www/floorplan/media-card.js';

test('one music: the card follows it, the used speaker keeps the card while it has something loaded', () => {
  const [a, b, c] = ['media_player.a', 'media_player.b', 'media_player.c'];
  const speakers = normalizeSpeakers({ entities: [a, b, c] });
  const hass = { states: { [a]: st(a, 'idle'), [b]: st(b, 'playing', { media_title: 'X' }), [c]: st(c, 'idle') } };
  assert.equal(pickSession(hass, speakers, null, a), b);
  assert.equal(pickSession(hass, speakers, a), b);
  hass.states[a] = st(a, 'paused', { media_title: 'Y' });
  assert.equal(pickSession(hass, speakers, a), a);
  hass.states[a] = st(a, 'idle');
  hass.states[b] = st(b, 'idle');
  assert.equal(pickSession(hass, speakers, c, a), c);
  assert.equal(pickSession(hass, speakers, null, b), b);
  // A follower listed first: the card shows the leader.
  const group = { group_members: [b, a], media_title: 'Z' };
  hass.states[a] = st(a, 'playing', group);
  hass.states[b] = st(b, 'playing', group);
  assert.equal(pickSession(hass, speakers, null), b);
});

test('moving the music and the volume of a group', () => {
  const [a, b] = ['media_player.a', 'media_player.b'];
  const hass = { states: { [a]: st(a, 'playing', { media_title: 'X', volume_level: 0.4 }), [b]: st(b, 'idle', { volume_level: 0.95 }) } };
  assert.equal(moveKind(hass, a, b), 'move');
  assert.equal(moveKind(hass, b, a), 'pick');
  hass.entities = { [a]: { platform: 'music_assistant' }, [b]: { platform: 'alexa_media' } };
  assert.equal(moveKind(hass, a, b), 'foreign');
  assert.deepEqual(groupVolumes(hass, [a, b], 0.4, 0.5), [[a, 0.5], [b, 1]]);
});
