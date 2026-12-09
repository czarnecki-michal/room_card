import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findMaEntryId, recentPlaylists, playPlaylist } from '../../www/floorplan/ma-api.js';

function fakeHass({ ws, error } = {}) {
  const calls = { ws: [], services: [] };
  return {
    calls,
    async callWS(msg) {
      calls.ws.push(msg);
      if (error) throw error;
      return ws(msg);
    },
    async callService(...args) {
      calls.services.push(args);
    },
  };
}

test('recentPlaylists sends exact get_library payload and maps items', async () => {
  const hass = fakeHass({
    ws: () => ({
      context: {},
      response: {
        items: [
          { uri: 'library://playlist/1', name: 'Chill', image: 'http://x/1.jpg', media_type: 'playlist' },
          { uri: 'library://playlist/2', name: 'Rock' },
        ],
      },
    }),
  });
  const items = await recentPlaylists(hass, 'entry1');
  assert.deepEqual(hass.calls.ws[0], {
    type: 'call_service',
    domain: 'music_assistant',
    service: 'get_library',
    service_data: { config_entry_id: 'entry1', media_type: 'playlist', order_by: 'last_played_desc', limit: 12 },
    return_response: true,
  });
  assert.deepEqual(items, [
    { uri: 'library://playlist/1', name: 'Chill', image: 'http://x/1.jpg' },
    { uri: 'library://playlist/2', name: 'Rock', image: null },
  ]);
});

test('recentPlaylists returns [] without items', async () => {
  const hass = fakeHass({ ws: () => ({ response: {} }) });
  assert.deepEqual(await recentPlaylists(hass, 'e', 5), []);
  assert.equal(hass.calls.ws[0].service_data.limit, 5);
});

test('recentPlaylists rejects when callWS throws', async () => {
  const hass = fakeHass({ error: new Error('boom') });
  await assert.rejects(recentPlaylists(hass, 'e'), /boom/);
});

test('findMaEntryId picks first loaded entry', async () => {
  const hass = fakeHass({
    ws: () => [
      { entry_id: 'a', state: 'not_loaded' },
      { entry_id: 'b', state: 'loaded' },
    ],
  });
  assert.equal(await findMaEntryId(hass), 'b');
  assert.deepEqual(hass.calls.ws[0], { type: 'config_entries/get', domain: 'music_assistant' });
  assert.equal(await findMaEntryId(fakeHass({ ws: () => [] })), null);
});

test('playPlaylist calls music_assistant.play_media', async () => {
  const hass = fakeHass();
  await playPlaylist(hass, 'media_player.salon', 'library://playlist/1');
  assert.deepEqual(hass.calls.services[0], [
    'music_assistant',
    'play_media',
    { media_id: 'library://playlist/1', media_type: 'playlist', enqueue: 'replace' },
    { entity_id: 'media_player.salon' },
  ]);
});
