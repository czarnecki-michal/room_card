// Music Assistant helpers built on the Home Assistant frontend `hass` object.

export async function findMaEntryId(hass) {
  const entries = await hass.callWS({ type: 'config_entries/get', domain: 'music_assistant' });
  const loaded = (entries || []).find((e) => e.state === 'loaded');
  return loaded ? loaded.entry_id : null;
}

export async function recentPlaylists(hass, entryId, limit = 12) {
  const res = await hass.callWS({
    type: 'call_service',
    domain: 'music_assistant',
    service: 'get_library',
    service_data: {
      config_entry_id: entryId,
      media_type: 'playlist',
      order_by: 'last_played_desc',
      limit,
    },
    return_response: true,
  });
  const items = (res && res.response && res.response.items) || [];
  return items.map((i) => ({ uri: i.uri, name: i.name, image: i.image || null }));
}

export function playPlaylist(hass, entityId, uri) {
  return hass.callService(
    'music_assistant',
    'play_media',
    { media_id: uri, media_type: 'playlist', enqueue: 'replace' },
    { entity_id: entityId },
  );
}
