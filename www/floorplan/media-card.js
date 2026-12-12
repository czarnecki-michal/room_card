// Media Hub Card: one player for the whole home. What is playing (cover, progress, controls,
// volume), which speakers play it (pick, group, per-speaker volume) and what to play next:
// radio stations from the config, Music Assistant playlists, albums, artists and search.
import { escapeHtml } from './plan-render.js';
import { safeImageUrl } from './image-url.js';
import { findMaEntryId } from './ma-api.js';
import { friendlyError, GROUPING } from './modules/speaker.js';

// MediaPlayerEntityFeature bits.
export const F = {
  PAUSE: 1, SEEK: 2, VOLUME_SET: 4, VOLUME_MUTE: 8, PREVIOUS: 16, NEXT: 32,
  PLAY_MEDIA: 512, STOP: 4096, PLAY: 16384, SHUFFLE: 32768, REPEAT: 262144, GROUPING,
};

export const has = (stateObj, bit) => !!stateObj && ((stateObj.attributes.supported_features || 0) & bit) !== 0;

// --- config -------------------------------------------------------------------------------

export function normalizeSpeakers(config) {
  const list = config.entities || (config.entity ? [config.entity] : []);
  return list
    .map((e) => (typeof e === 'string' ? { entity: e } : { ...e }))
    .filter((e) => e && typeof e.entity === 'string' && e.entity.startsWith('media_player.'));
}

const PALETTE = [
  ['#ff7a59', '#c2185b'], ['#4facfe', '#3a47d5'], ['#43e97b', '#0f9b8e'], ['#f6d365', '#e8590c'],
  ['#a18cd1', '#6a3093'], ['#f093fb', '#c2185b'], ['#5ee7df', '#2b5876'], ['#fda085', '#b5179e'],
];

function hash(text) {
  let h = 0;
  for (const ch of String(text)) h = (h * 31 + ch.codePointAt(0)) >>> 0;
  return h;
}

// A station from the config, ready to play: { name, icon, image, colors, kind, ... }.
//   url:     a stream address, played with media_player.play_media
//   uri:     a Music Assistant item (library://radio/3, tunein://…), played with music_assistant.play_media
//   script:  a script that starts the station itself
//   service: any service, with data (and the speaker as target)
export function normalizeStations(list = []) {
  return (list || [])
    .filter((s) => s && (s.url || s.uri || s.script || s.service || s.media_content_id))
    .map((s, i) => {
      const name = s.name || s.url || s.uri || s.script || `Stacja ${i + 1}`;
      const base = { name, icon: s.icon || 'mdi:radio', image: s.image || null, match: s.match || null,
        colors: s.color ? [s.color, s.color] : PALETTE[hash(name) % PALETTE.length] };
      if (s.script) return { ...base, kind: 'script', script: s.script };
      if (s.service) return { ...base, kind: 'service', service: s.service, data: s.data || {} };
      if (s.uri) return { ...base, kind: 'ma', uri: s.uri };
      return { ...base, kind: 'url', url: s.url || s.media_content_id, type: s.media_content_type || 'music' };
    });
}

// Service calls that start `station` on `entity`: [[domain, service, data, target], ...].
export function stationCalls(station, entity) {
  const me = { entity_id: entity };
  switch (station.kind) {
    case 'script':
      return [['script', 'turn_on', { variables: { entity_id: entity } }, { entity_id: station.script }]];
    case 'service': {
      const [domain, service] = station.service.split('.');
      return [[domain, service, station.data, me]];
    }
    case 'ma':
      return [['music_assistant', 'play_media', { media_id: station.uri, media_type: 'radio', enqueue: 'replace' }, me]];
    default:
      return [['media_player', 'play_media', { media_content_id: station.url, media_content_type: station.type }, me]];
  }
}

// Which station (index) the speaker is playing, or -1.
export function activeStationIndex(stations, stateObj) {
  if (!stateObj || !['playing', 'paused', 'buffering'].includes(stateObj.state)) return -1;
  const a = stateObj.attributes;
  const id = String(a.media_content_id || '');
  const text = [a.media_title, a.media_artist, a.media_album_name, a.media_channel, a.app_name]
    .filter(Boolean).join(' ').toLowerCase();
  return stations.findIndex((s) => {
    if (s.url && id && id === s.url) return true;
    if (s.uri && id && id === s.uri) return true;
    const needle = String(s.match || s.name).toLowerCase();
    return needle.length > 2 && text.includes(needle);
  });
}

// --- state --------------------------------------------------------------------------------

const ACTIVE = ['playing', 'paused', 'buffering'];

// The speaker the card shows: the one picked by hand while it exists, else the first one
// playing, else the first paused, else the first speaker.
export function pickSpeaker(hass, speakers, picked) {
  const ok = (id) => id && hass.states[id];
  if (ok(picked) && speakers.some((s) => s.entity === picked)) return picked;
  const by = (states) => speakers.find((s) => ok(s.entity) && states.includes(hass.states[s.entity].state));
  const found = by(['playing', 'buffering']) || by(['paused']) || speakers.find((s) => ok(s.entity)) || speakers[0];
  return found ? found.entity : null;
}

// The player that holds the queue: a grouped speaker follows its group leader.
export function leaderOf(hass, entity) {
  const st = hass.states[entity];
  const members = (st && st.attributes.group_members) || [];
  return members.length > 1 && hass.states[members[0]] ? members[0] : entity;
}

export function speakerName(hass, speakers, entity) {
  const conf = speakers.find((s) => s.entity === entity);
  const st = hass.states[entity];
  return (conf && conf.name) || (st && st.attributes.friendly_name) || entity;
}

export function nowPlayingInfo(stateObj) {
  const a = (stateObj && stateObj.attributes) || {};
  const active = !!stateObj && ACTIVE.includes(stateObj.state);
  return {
    active,
    playing: !!stateObj && stateObj.state === 'playing',
    title: active ? a.media_title || a.media_channel || a.app_name || 'Bez tytułu' : 'Nic nie gra',
    artist: active ? a.media_artist || a.media_album_artist || '' : '',
    album: active ? a.media_album_name || '' : '',
    picture: active ? safeImageUrl(a.entity_picture_local || a.entity_picture, stateObj) : null,
    volume: typeof a.volume_level === 'number' ? a.volume_level : 0,
    muted: !!a.is_volume_muted,
    shuffle: !!a.shuffle,
    repeat: a.repeat || 'off',
  };
}

// Where playback is now: { position, duration, pct } in seconds; position runs on while playing.
export function mediaProgress(stateObj, now = Date.now()) {
  const a = (stateObj && stateObj.attributes) || {};
  const duration = Number(a.media_duration) || 0;
  let position = Number(a.media_position) || 0;
  if (stateObj && stateObj.state === 'playing' && a.media_position_updated_at) {
    const since = (now - new Date(a.media_position_updated_at).getTime()) / 1000;
    if (since > 0) position += since;
  }
  if (duration) position = Math.min(position, duration);
  return { position, duration, pct: duration ? Math.max(0, Math.min(100, (position / duration) * 100)) : 0 };
}

export function formatTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

export const nextRepeat = (r) => ({ off: 'all', all: 'one', one: 'off' }[r] || 'off');

// --- Music Assistant library --------------------------------------------------------------

function imageOf(item) {
  const img = item.image || (item.metadata && item.metadata.images && item.metadata.images[0]);
  if (!img) return null;
  return typeof img === 'string' ? img : img.path || img.url || null;
}

function artistsOf(item) {
  const list = item.artists || (item.artist ? [item.artist] : []);
  return list.map((a) => (typeof a === 'string' ? a : a && a.name)).filter(Boolean).join(', ');
}

export function libraryItem(item) {
  const type = item.media_type || 'track';
  return {
    uri: item.uri,
    name: item.name || item.uri,
    type,
    image: imageOf(item),
    subtitle: type === 'track' || type === 'album' ? artistsOf(item) : type === 'playlist' ? item.owner || '' : '',
  };
}

// Search response → sections in display order, empty ones left out.
const SEARCH_SECTIONS = [
  ['tracks', 'Utwory'], ['albums', 'Albumy'], ['artists', 'Wykonawcy'], ['playlists', 'Playlisty'], ['radio', 'Radio'],
];
export function searchSections(response) {
  const r = response || {};
  return SEARCH_SECTIONS.map(([key, label]) => ({ key, label, items: (r[key] || []).map(libraryItem) }))
    .filter((s) => s.items.length);
}

// How an item is queued when tapped: a track joins in now, everything else replaces the queue.
export function playItemCall(item, entity) {
  return ['music_assistant', 'play_media',
    { media_id: item.uri, media_type: item.type, enqueue: item.type === 'track' ? 'play' : 'replace' },
    { entity_id: entity }];
}

export const TABS = {
  radio: { label: 'Radio', icon: 'mdi:radio' },
  playlists: { label: 'Playlisty', icon: 'mdi:playlist-music' },
  albums: { label: 'Albumy', icon: 'mdi:album' },
  artists: { label: 'Wykonawcy', icon: 'mdi:account-music' },
  tracks: { label: 'Ulubione', icon: 'mdi:heart' },
  search: { label: 'Szukaj', icon: 'mdi:magnify' },
};

export function visibleTabs(config, { stations, ma }) {
  const wanted = config.tabs || ['radio', 'playlists', 'albums', 'artists', 'search'];
  return wanted.filter((t) => TABS[t] && (t === 'radio' ? stations > 0 || ma : ma));
}

async function maLibrary(hass, entryId, mediaType, limit) {
  const res = await hass.callWS({
    type: 'call_service', domain: 'music_assistant', service: 'get_library',
    service_data: { config_entry_id: entryId, media_type: mediaType, limit,
      ...(mediaType === 'track' ? { favorite: true } : {}),
      order_by: mediaType === 'artist' ? 'name' : 'last_played_desc' },
    return_response: true,
  });
  return ((res && res.response && res.response.items) || []).map(libraryItem);
}

async function maSearch(hass, entryId, name, limit = 8) {
  const res = await hass.callWS({
    type: 'call_service', domain: 'music_assistant', service: 'search',
    service_data: { config_entry_id: entryId, name, limit }, return_response: true,
  });
  return searchSections(res && res.response);
}

const TAB_TYPE = { radio: 'radio', playlists: 'playlist', albums: 'album', artists: 'artist', tracks: 'track' };

// --- element ------------------------------------------------------------------------------

const STYLE = `
  :host { display:block; --mh-accent: var(--primary-color, #4fa3ff); }
  ha-card { overflow:hidden; position:relative; border-radius: var(--ha-card-border-radius, 18px); }
  button { font:inherit; color:inherit; background:none; border:0; padding:0; cursor:pointer; }
  ha-icon { --mdc-icon-size: 22px; display:inline-flex; }

  /* hero */
  .hero { position:relative; overflow:hidden; color:#fff; padding:18px 18px 14px; isolation:isolate; }
  .bg { position:absolute; inset:-40px; z-index:-2; background: linear-gradient(135deg, #2a3442, #151a21) center/cover no-repeat;
        filter: blur(38px) saturate(1.5); transform: scale(1.1); transition: background-image .6s; }
  .hero::after { content:''; position:absolute; inset:0; z-index:-1;
        background: linear-gradient(180deg, rgba(0,0,0,.15) 0%, rgba(0,0,0,.45) 60%, rgba(0,0,0,.62) 100%); }
  .top { display:flex; align-items:center; gap:8px; margin-bottom:14px; }
  .card-name { flex:1; font-size:.78rem; letter-spacing:.08em; text-transform:uppercase; opacity:.75; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .speaker-btn { display:flex; align-items:center; gap:6px; padding:6px 10px 6px 8px; border-radius:999px; font-size:.82rem;
        background: rgba(255,255,255,.16); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); max-width:60%; }
  .speaker-btn:hover { background: rgba(255,255,255,.24); }
  .speaker-btn ha-icon { --mdc-icon-size:18px; }
  .speaker-btn .sn { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .speaker-btn .count { background:#fff; color:#111; border-radius:9px; font-size:.68rem; font-weight:700; padding:1px 6px; }
  .speaker-btn .count:empty { display:none; }
  .main { display:flex; gap:16px; align-items:center; }
  .art { width:112px; height:112px; flex:none; border-radius:14px; background:#2b333e center/cover no-repeat;
         box-shadow: 0 10px 30px rgba(0,0,0,.45); display:flex; align-items:center; justify-content:center; color:rgba(255,255,255,.5);
         transition: transform .3s ease; }
  .art ha-icon { --mdc-icon-size:44px; }
  :host([data-playing]) .art { transform: scale(1.02); }
  .meta { flex:1; min-width:0; }
  .title { font-size:1.25rem; font-weight:600; line-height:1.25; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
  .artist { margin-top:4px; font-size:.92rem; opacity:.85; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .album { margin-top:2px; font-size:.8rem; opacity:.6; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .hint { margin-top:6px; font-size:.8rem; opacity:.7; }
  .eq { display:none; align-items:flex-end; gap:2px; height:12px; margin-right:6px; vertical-align:-1px; }
  :host([data-playing]) .eq { display:inline-flex; }
  .eq i { width:3px; border-radius:1px; background:#fff; animation: eq 1s ease-in-out infinite; }
  .eq i:nth-child(2) { animation-delay:-.35s; } .eq i:nth-child(3) { animation-delay:-.7s; }
  @keyframes eq { 0%,100% { height:3px; } 50% { height:12px; } }

  .progress { margin-top:16px; }
  .bar { position:relative; height:5px; border-radius:3px; background: rgba(255,255,255,.25); cursor:pointer; touch-action:none; }
  .bar::before { content:''; position:absolute; inset:-8px 0; }
  .bar .fill { position:absolute; left:0; top:0; bottom:0; border-radius:3px; background:#fff; width:0; }
  .bar .knob { position:absolute; top:50%; width:13px; height:13px; margin:-6.5px 0 0 -6.5px; border-radius:50%; background:#fff;
               box-shadow: 0 1px 4px rgba(0,0,0,.4); left:0; opacity:0; transition: opacity .15s; }
  .bar:hover .knob, .bar.drag .knob { opacity:1; }
  .bar.static { cursor:default; }
  .bar.static .knob { display:none; }
  .times { display:flex; justify-content:space-between; font-size:.72rem; opacity:.75; margin-top:6px; font-variant-numeric: tabular-nums; }
  .live { display:none; font-size:.68rem; font-weight:700; letter-spacing:.08em; padding:2px 7px; border-radius:6px; background:#e53935; }
  .progress.is-live .live { display:inline-block; }
  .progress.is-live .bar, .progress.is-live .times span { display:none; }
  .progress.is-live .times { justify-content:flex-start; }

  .controls { display:flex; align-items:center; justify-content:center; gap:14px; margin-top:12px; }
  .controls button { width:42px; height:42px; border-radius:50%; display:flex; align-items:center; justify-content:center; opacity:.92;
                     transition: background .15s, transform .1s; }
  .controls button:hover { background: rgba(255,255,255,.14); }
  .controls button:active { transform: scale(.92); }
  .controls button[hidden] { display:none; }
  .controls .play { width:60px; height:60px; background:#fff; color:#111; opacity:1; box-shadow: 0 6px 18px rgba(0,0,0,.35); }
  .controls .play:hover { background:#fff; transform: scale(1.04); }
  .controls .play ha-icon { --mdc-icon-size:32px; }
  .controls .toggle { opacity:.55; position:relative; }
  .controls .toggle.on { opacity:1; color:#fff; }
  .controls .toggle.on::after { content:''; position:absolute; bottom:5px; left:50%; width:4px; height:4px; margin-left:-2px; border-radius:50%; background: currentColor; }
  .controls .toggle ha-icon { --mdc-icon-size:20px; }

  .volume { display:flex; align-items:center; gap:10px; margin-top:8px; }
  .volume button { width:34px; height:34px; border-radius:50%; display:flex; align-items:center; justify-content:center; flex:none; }
  .volume button:hover { background: rgba(255,255,255,.14); }
  .volume ha-icon { --mdc-icon-size:20px; }
  .volume .pct { width:38px; text-align:right; font-size:.75rem; opacity:.75; font-variant-numeric: tabular-nums; flex:none; }
  input[type=range] { -webkit-appearance:none; appearance:none; flex:1; min-width:0; height:5px; border-radius:3px; margin:0; cursor:pointer;
        background: linear-gradient(to right, var(--fill, #fff) var(--v, 0%), var(--rest, rgba(255,255,255,.25)) var(--v, 0%)); }
  input[type=range]::-webkit-slider-thumb { -webkit-appearance:none; width:15px; height:15px; border-radius:50%; background: var(--fill, #fff); box-shadow: 0 1px 4px rgba(0,0,0,.4); }
  input[type=range]::-moz-range-thumb { width:15px; height:15px; border:0; border-radius:50%; background: var(--fill, #fff); }

  /* speakers */
  .speakers { display:none; padding:6px 12px 10px; border-bottom:1px solid var(--divider-color, rgba(127,127,127,.18)); }
  :host([data-speakers]) .speakers { display:block; }
  .sp { display:grid; grid-template-columns: 40px 1fr auto; grid-template-areas: "ic name act" "ic vol vol"; column-gap:10px; row-gap:2px;
        align-items:center; padding:8px; border-radius:14px; cursor:pointer; }
  .sp:hover { background: rgba(127,127,127,.08); }
  .sp.current { background: color-mix(in srgb, var(--mh-accent) 14%, transparent); }
  .sp .ic { grid-area:ic; width:40px; height:40px; border-radius:12px; display:flex; align-items:center; justify-content:center;
            background: rgba(127,127,127,.14); color: var(--secondary-text-color, #9aa3ad); }
  .sp.playing .ic { color: var(--mh-accent); }
  .sp.current .ic { background: var(--mh-accent); color:#fff; }
  .sp .nm { grid-area:name; min-width:0; }
  .sp .nm b { display:block; font-weight:500; font-size:.92rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .sp .nm small { display:block; font-size:.75rem; color: var(--secondary-text-color, #9aa3ad); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .sp .link { grid-area:act; display:flex; align-items:center; gap:6px; font-size:.75rem; padding:6px 10px; border-radius:999px;
              border:1px solid var(--divider-color, rgba(127,127,127,.3)); color: var(--secondary-text-color, #9aa3ad); }
  .sp .link ha-icon { --mdc-icon-size:16px; }
  .sp .link.on { background: var(--mh-accent); border-color: var(--mh-accent); color:#fff; }
  .sp .link[disabled] { opacity:.35; cursor:not-allowed; }
  .sp .link.busy { opacity:.5; pointer-events:none; }
  .sp .vol { grid-area:vol; display:flex; align-items:center; gap:8px; }
  .sp .vol input { --fill: var(--mh-accent); --rest: rgba(127,127,127,.25); height:4px; }
  .sp .vol span { width:34px; text-align:right; font-size:.72rem; color: var(--secondary-text-color, #9aa3ad); font-variant-numeric: tabular-nums; }
  .sp.unavailable { opacity:.45; pointer-events:none; }

  /* alert */
  .alert { margin:10px 12px 0; padding:10px 12px; border-radius:12px; font-size:.82rem; line-height:1.35;
           background: rgba(229,57,53,.12); border:1px solid rgba(229,57,53,.35); display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
  .alert span { flex:1 1 200px; }
  .alert button { font-size:.78rem; padding:5px 10px; border-radius:14px; background: rgba(127,127,127,.18); }
  .alert button.primary { background: var(--mh-accent); color:#fff; }

  /* browse */
  .browse { padding:12px 12px 14px; }
  .tabs { display:flex; gap:6px; overflow-x:auto; scrollbar-width:none; margin-bottom:12px; }
  .tabs::-webkit-scrollbar { display:none; }
  .tab { display:flex; align-items:center; gap:6px; flex:none; padding:7px 13px 7px 10px; border-radius:999px; font-size:.84rem;
         background: rgba(127,127,127,.12); color: var(--primary-text-color); transition: background .15s; }
  .tab ha-icon { --mdc-icon-size:18px; opacity:.8; }
  .tab:hover { background: rgba(127,127,127,.2); }
  .tab.on { background: var(--mh-accent); color:#fff; }
  .tab.on ha-icon { opacity:1; }
  .tabbar { display:flex; gap:6px; align-items:center; margin-bottom:12px; }
  .tabbar .tabs { flex:1; min-width:0; margin:0; -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent);
         mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent); padding-right:18px; }
  .tab.icon { padding:7px 9px; }
  .pane { min-height:96px; }
  .grid { display:grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap:12px; }
  .tile { text-align:left; color: var(--primary-text-color); min-width:0; display:flex; flex-direction:column; align-self:start; }
  .tile .cover { position:relative; aspect-ratio:1; border-radius:14px; background:#2b333e center/cover no-repeat; display:flex;
         align-items:center; justify-content:center; color:rgba(255,255,255,.92); overflow:hidden;
         transition: transform .15s ease, box-shadow .15s ease; box-shadow: 0 2px 8px rgba(0,0,0,.18); }
  .tile .cover ha-icon { --mdc-icon-size:34px; filter: drop-shadow(0 2px 4px rgba(0,0,0,.25)); }
  .tile.round .cover { border-radius:50%; }
  .tile:hover .cover { transform: translateY(-2px); box-shadow: 0 8px 18px rgba(0,0,0,.3); }
  .tile .cover .badge { position:absolute; right:6px; bottom:6px; width:30px; height:30px; border-radius:50%; background: var(--mh-accent);
         color:#fff; display:flex; align-items:center; justify-content:center; opacity:0; transform: translateY(4px); transition: all .15s;
         box-shadow: 0 3px 10px rgba(0,0,0,.35); }
  .tile .cover .badge ha-icon { --mdc-icon-size:18px; }
  .tile:hover .badge, .tile.on .badge, .tile.starting .badge { opacity:1; transform:none; }
  .tile.on .cover { box-shadow: 0 0 0 3px var(--mh-accent), 0 8px 18px rgba(0,0,0,.3); }
  .tile.starting .cover { animation: pulse 1s ease-in-out infinite; }
  @keyframes pulse { 50% { box-shadow: 0 0 0 4px var(--mh-accent); } }
  .tile .tn { margin-top:6px; font-size:.8rem; font-weight:500; line-height:1.2; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
  .tile .ts { font-size:.72rem; color: var(--secondary-text-color, #9aa3ad); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-top:1px; }
  .rows { display:flex; flex-direction:column; gap:2px; }
  .row { display:flex; align-items:center; gap:12px; padding:6px; border-radius:10px; text-align:left; color: var(--primary-text-color); }
  .row:hover { background: rgba(127,127,127,.1); }
  .row .rc { width:44px; height:44px; border-radius:8px; flex:none; background:#2b333e center/cover no-repeat; display:flex; align-items:center; justify-content:center; color:rgba(255,255,255,.6); }
  .row .rm { flex:1; min-width:0; }
  .row .rm b { display:block; font-weight:500; font-size:.88rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .row .rm small { display:block; font-size:.75rem; color: var(--secondary-text-color, #9aa3ad); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .row > ha-icon { opacity:.5; }
  .row.starting { background: color-mix(in srgb, var(--mh-accent) 16%, transparent); }
  .section-label { font-size:.72rem; letter-spacing:.08em; text-transform:uppercase; color: var(--secondary-text-color, #9aa3ad); margin:14px 2px 8px; }
  .section-label:first-child { margin-top:2px; }
  .search { display:flex; align-items:center; gap:8px; padding:0 12px; height:42px; border-radius:12px; background: rgba(127,127,127,.12); margin-bottom:6px; }
  .search input { flex:1; min-width:0; border:0; outline:0; background:none; color: var(--primary-text-color); font:inherit; font-size:.92rem; }
  .search ha-icon { opacity:.6; }
  .msg { color: var(--secondary-text-color, #9aa3ad); font-size:.85rem; padding:16px 4px; text-align:center; }
  .skeleton .cover { background: linear-gradient(90deg, rgba(127,127,127,.12), rgba(127,127,127,.22), rgba(127,127,127,.12)); background-size:200% 100%;
         animation: shimmer 1.2s linear infinite; box-shadow:none; }
  .skeleton .tn { height:10px; width:70%; border-radius:4px; background: rgba(127,127,127,.15); }
  @keyframes shimmer { to { background-position: -200% 0; } }

  @media (max-width: 420px) {
    .art { width:88px; height:88px; }
    .title { font-size:1.1rem; }
    .controls { gap:6px; }
    .grid { grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap:10px; }
  }
  @media (prefers-reduced-motion: reduce) { * { animation:none !important; transition:none !important; } }
`;

const css = (v) => String(v).replace(/["\\]/g, '\\$&');
// For element.style.cssText …
const bgCss = (url) => (url ? `background-image:url("${css(url)}")` : '');
// … and for a style="" attribute in markup.
const bgImage = (url) => escapeHtml(bgCss(url));

if (typeof HTMLElement !== 'undefined' && !customElements.get('media-hub-card')) {
  class MediaHubCard extends HTMLElement {
    static getStubConfig(hass) {
      const players = Object.keys((hass && hass.states) || {}).filter((id) => id.startsWith('media_player.'));
      return {
        entities: players.slice(0, 3),
        stations: [{ name: 'Radio', url: 'https://example.com/stream.mp3' }],
      };
    }

    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._picked = null;
      this._tab = null;
      this._lists = {};
      this._search = { query: '', loading: false, sections: [], error: null };
      this._dragging = null;
    }

    setConfig(config) {
      if (!config) throw new Error('Brak konfiguracji');
      const speakers = normalizeSpeakers(config);
      if (!speakers.length) throw new Error('Podaj co najmniej jeden media_player w `entities`');
      this._config = config;
      this._speakers = speakers;
      this._stations = normalizeStations(config.stations);
      this._picked = config.default || null;
      this._lists = {};
      this._tab = null;
      this.shadowRoot.innerHTML = '';
      if (this._hass) this._render();
    }

    set hass(hass) {
      const first = !this._hass;
      this._hass = hass;
      if (!this._config) return;
      if (!this.shadowRoot.firstChild) this._render();
      else this._update();
      if (first) this._detectMa();
    }

    get hass() {
      return this._hass;
    }

    getCardSize() {
      return 8;
    }

    getGridOptions() {
      return { columns: 12, min_columns: 6, rows: 'auto' };
    }

    connectedCallback() {
      clearInterval(this._timer);
      this._timer = setInterval(() => this._tick(), 1000);
    }

    disconnectedCallback() {
      clearInterval(this._timer);
    }

    get _entity() {
      return pickSpeaker(this._hass, this._speakers, this._picked);
    }

    get _stateObj() {
      return this._hass.states[this._entity];
    }

    // The queue's owner: playback controls go to the group leader.
    get _target() {
      return leaderOf(this._hass, this._entity);
    }

    async _detectMa() {
      if (this._config.music_assistant === false) {
        this._ma = null;
        return this._renderTabs();
      }
      try {
        this._ma = this._config.ma_config_entry_id || (await findMaEntryId(this._hass));
      } catch (err) {
        this._ma = null;
      }
      this._renderTabs();
    }

    // --- render ---

    _render() {
      const c = this._config;
      this.shadowRoot.innerHTML = `
        <style>${STYLE}</style>
        <ha-card>
          <div class="hero">
            <div class="bg"></div>
            <div class="top">
              <div class="card-name">${escapeHtml(c.name || 'Muzyka')}</div>
              <button class="speaker-btn" aria-expanded="false" title="Wybierz głośniki">
                <ha-icon icon="mdi:speaker"></ha-icon><span class="sn"></span><span class="count"></span>
                <ha-icon class="chev" icon="mdi:chevron-down"></ha-icon>
              </button>
            </div>
            <div class="main">
              <div class="art"><ha-icon icon="mdi:music-note"></ha-icon></div>
              <div class="meta">
                <div class="title"></div>
                <div class="artist"></div>
                <div class="album"></div>
                <div class="hint"></div>
              </div>
            </div>
            <div class="progress">
              <div class="bar"><div class="fill"></div><div class="knob"></div></div>
              <div class="times"><span class="live">NA ŻYWO</span><span class="pos">0:00</span><span class="dur">0:00</span></div>
            </div>
            <div class="controls">
              <button class="toggle shuffle" title="Losowo"><ha-icon icon="mdi:shuffle-variant"></ha-icon></button>
              <button class="prev" title="Poprzedni"><ha-icon icon="mdi:skip-previous"></ha-icon></button>
              <button class="play" title="Odtwórz / pauza"><ha-icon icon="mdi:play"></ha-icon></button>
              <button class="next" title="Następny"><ha-icon icon="mdi:skip-next"></ha-icon></button>
              <button class="toggle repeat" title="Powtarzaj"><ha-icon icon="mdi:repeat"></ha-icon></button>
            </div>
            <div class="volume">
              <button class="mute" title="Wycisz"><ha-icon icon="mdi:volume-high"></ha-icon></button>
              <input class="vol" type="range" min="0" max="1" step="0.01" aria-label="Głośność">
              <span class="pct"></span>
            </div>
          </div>
          <div class="speakers"></div>
          <div class="alert-host"></div>
          <div class="browse">
            <div class="tabbar"><div class="tabs"></div><div class="tab-end"></div></div>
            <div class="pane"></div>
          </div>
        </ha-card>`;
      this._bind();
      this._update();
      this._renderTabs();
    }

    _bind() {
      const $ = (s) => this.shadowRoot.querySelector(s);
      $('.speaker-btn').addEventListener('click', () => {
        const open = !this.hasAttribute('data-speakers');
        this.toggleAttribute('data-speakers', open);
        $('.speaker-btn').setAttribute('aria-expanded', String(open));
        $('.chev').setAttribute('icon', open ? 'mdi:chevron-up' : 'mdi:chevron-down');
        this._speakersKey = null;
        this._renderSpeakers();
      });
      const media = (service, data = {}) => this._call('media_player', service, data, { entity_id: this._target });
      $('.play').addEventListener('click', () => {
        const st = this._hass.states[this._target];
        if (!st || !ACTIVE.includes(st.state)) {
          // Nothing queued: start the first station, if there is one.
          if (this._stations.length && (!st || !st.attributes.media_title)) return this._playStation(0);
          return media('media_play');
        }
        return media(has(st, F.PAUSE) || st.state !== 'playing' ? 'media_play_pause' : 'media_stop');
      });
      $('.prev').addEventListener('click', () => media('media_previous_track'));
      $('.next').addEventListener('click', () => media('media_next_track'));
      $('.shuffle').addEventListener('click', () => media('shuffle_set', { shuffle: !nowPlayingInfo(this._hass.states[this._target]).shuffle }));
      $('.repeat').addEventListener('click', () => media('repeat_set', { repeat: nextRepeat(nowPlayingInfo(this._hass.states[this._target]).repeat) }));
      $('.mute').addEventListener('click', () => {
        const st = this._stateObj;
        if (has(st, F.VOLUME_MUTE)) this._call('media_player', 'volume_mute', { is_volume_muted: !st.attributes.is_volume_muted }, { entity_id: this._entity });
        else this._call('media_player', 'volume_set', { volume_level: 0 }, { entity_id: this._entity });
      });
      this._bindRange($('.vol'), (v) => this._call('media_player', 'volume_set', { volume_level: v }, { entity_id: this._entity }), $('.pct'));
      this._bindSeek($('.bar'));
    }

    _bindRange(input, commit, label) {
      const paint = () => {
        input.style.setProperty('--v', `${input.value * 100}%`);
        if (label) label.textContent = `${Math.round(input.value * 100)}%`;
      };
      input.addEventListener('pointerdown', (e) => { e.stopPropagation(); this._dragging = input; });
      input.addEventListener('click', (e) => e.stopPropagation());
      input.addEventListener('input', paint);
      input.addEventListener('change', () => {
        this._dragging = null;
        commit(Number(input.value));
      });
    }

    _bindSeek(bar) {
      const at = (e) => {
        const r = bar.getBoundingClientRect();
        return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      };
      const show = (f) => {
        bar.querySelector('.fill').style.width = `${f * 100}%`;
        bar.querySelector('.knob').style.left = `${f * 100}%`;
        const { duration } = mediaProgress(this._hass.states[this._target]);
        this.shadowRoot.querySelector('.pos').textContent = formatTime(f * duration);
      };
      bar.addEventListener('pointerdown', (e) => {
        const st = this._hass.states[this._target];
        if (!has(st, F.SEEK) || !mediaProgress(st).duration) return;
        bar.setPointerCapture(e.pointerId);
        bar.classList.add('drag');
        this._seeking = at(e);
        show(this._seeking);
      });
      bar.addEventListener('pointermove', (e) => {
        if (this._seeking == null) return;
        this._seeking = at(e);
        show(this._seeking);
      });
      const end = () => {
        if (this._seeking == null) return;
        const { duration } = mediaProgress(this._hass.states[this._target]);
        const pos = Math.round(this._seeking * duration);
        this._seeking = null;
        bar.classList.remove('drag');
        this._call('media_player', 'media_seek', { seek_position: pos }, { entity_id: this._target });
      };
      bar.addEventListener('pointerup', end);
      bar.addEventListener('pointercancel', end);
    }

    _update() {
      const root = this.shadowRoot;
      if (!root.querySelector('.hero')) return;
      const $ = (s) => root.querySelector(s);
      const entity = this._entity;
      const self = this._hass.states[entity];
      const lead = this._hass.states[this._target] || self;
      const np = nowPlayingInfo(lead);
      this.toggleAttribute('data-playing', np.playing);

      $('.title').innerHTML = `<span class="eq"><i></i><i></i><i></i></span>${escapeHtml(np.title)}`;
      $('.artist').textContent = np.artist;
      $('.album').textContent = np.album;
      $('.hint').textContent = !self ? 'Głośnik niedostępny'
        : self.state === 'unavailable' ? 'Głośnik niedostępny'
          : np.active ? '' : 'Wybierz stację albo playlistę poniżej';
      const art = $('.art');
      if (art.dataset.pic !== String(np.picture)) {
        art.dataset.pic = String(np.picture);
        art.style.cssText = bgCss(np.picture);
        art.querySelector('ha-icon').style.display = np.picture ? 'none' : '';
        $('.bg').style.cssText = np.picture ? bgCss(np.picture) : '';
      }

      // Speaker button: name, and how many play together.
      const members = ((self && self.attributes.group_members) || []).filter((m) => this._hass.states[m]);
      $('.sn').textContent = speakerName(this._hass, this._speakers, entity);
      $('.count').textContent = members.length > 1 ? `+${members.length - 1}` : '';
      $('.speaker-btn').style.display = this._speakers.length > 1 || members.length > 1 ? '' : 'none';

      // Controls follow what the player can do; unknown features (0) show everything.
      const feats = lead && lead.attributes.supported_features;
      const can = (bit) => !feats || has(lead, bit);
      $('.prev').hidden = !can(F.PREVIOUS);
      $('.next').hidden = !can(F.NEXT);
      $('.shuffle').hidden = !feats || !has(lead, F.SHUFFLE);
      $('.repeat').hidden = !feats || !has(lead, F.REPEAT);
      $('.shuffle').classList.toggle('on', np.shuffle);
      $('.repeat').classList.toggle('on', np.repeat !== 'off');
      $('.repeat ha-icon').setAttribute('icon', np.repeat === 'one' ? 'mdi:repeat-once' : 'mdi:repeat');
      const pauseIcon = lead && has(lead, F.PAUSE) ? 'mdi:pause' : 'mdi:stop';
      $('.play ha-icon').setAttribute('icon', np.playing ? (feats ? pauseIcon : 'mdi:pause') : 'mdi:play');

      // Volume: this speaker.
      const selfNp = nowPlayingInfo(self);
      const vol = $('.vol');
      if (this._dragging !== vol) {
        vol.value = String(selfNp.volume);
        vol.style.setProperty('--v', `${selfNp.volume * 100}%`);
        $('.pct').textContent = `${Math.round(selfNp.volume * 100)}%`;
      }
      $('.mute ha-icon').setAttribute('icon', selfNp.muted || selfNp.volume === 0 ? 'mdi:volume-off'
        : selfNp.volume < 0.34 ? 'mdi:volume-low' : selfNp.volume < 0.67 ? 'mdi:volume-medium' : 'mdi:volume-high');
      vol.disabled = !!feats && self && !has(self, F.VOLUME_SET);

      this._tick();
      this._renderSpeakers();
      this._markActive();
    }

    _tick() {
      if (!this._hass || !this._config) return;
      const root = this.shadowRoot;
      const bar = root.querySelector('.bar');
      if (!bar || this._seeking != null) return;
      const lead = this._hass.states[this._target];
      const np = nowPlayingInfo(lead);
      const p = mediaProgress(lead);
      const progress = root.querySelector('.progress');
      progress.classList.toggle('is-live', np.active && !p.duration);
      progress.style.display = np.active ? '' : 'none';
      bar.classList.toggle('static', !has(lead, F.SEEK));
      bar.querySelector('.fill').style.width = `${p.pct}%`;
      bar.querySelector('.knob').style.left = `${p.pct}%`;
      root.querySelector('.pos').textContent = formatTime(p.position);
      root.querySelector('.dur').textContent = p.duration ? formatTime(p.duration) : '';
    }

    _renderSpeakers() {
      const host = this.shadowRoot.querySelector('.speakers');
      if (!host || !this.hasAttribute('data-speakers')) return;
      const hass = this._hass;
      const current = this._entity;
      const cur = hass.states[current];
      const curMembers = (cur && cur.attributes.group_members) || [current];
      const canGroupCur = has(cur, F.GROUPING);
      const rows = this._speakers.map((s) => {
        const st = hass.states[s.entity];
        const np = nowPlayingInfo(st);
        const joined = s.entity !== current && (curMembers.includes(s.entity) || ((st && st.attributes.group_members) || []).includes(current));
        return {
          entity: s.entity,
          name: speakerName(hass, this._speakers, s.entity),
          icon: s.icon || 'mdi:speaker',
          state: st ? st.state : 'unavailable',
          sub: !st || st.state === 'unavailable' ? 'Niedostępny'
            : np.active ? `${np.playing ? 'Gra' : 'Pauza'} · ${np.title}${np.artist ? ' – ' + np.artist : ''}`
              : st.state === 'off' ? 'Wyłączony' : 'Wolny',
          volume: np.volume,
          current: s.entity === current,
          playing: np.playing,
          joined,
          canGroup: canGroupCur && has(st, F.GROUPING) && s.entity !== current,
        };
      });
      const key = JSON.stringify(rows.map(({ volume, ...r }) => r));
      if (key === this._speakersKey) {
        rows.forEach((r) => {
          const input = host.querySelector(`.sp[data-entity="${CSS.escape(r.entity)}"] input`);
          if (input && this._dragging !== input) {
            input.value = String(r.volume);
            input.style.setProperty('--v', `${r.volume * 100}%`);
            input.nextElementSibling.textContent = `${Math.round(r.volume * 100)}%`;
          }
        });
        return;
      }
      this._speakersKey = key;
      host.innerHTML = rows.map((r) => `
        <div class="sp ${r.current ? 'current' : ''} ${r.playing ? 'playing' : ''} ${r.state === 'unavailable' ? 'unavailable' : ''}"
             data-entity="${escapeHtml(r.entity)}" role="button" tabindex="0" aria-pressed="${r.current}">
          <div class="ic"><ha-icon icon="${escapeHtml(r.icon)}"></ha-icon></div>
          <div class="nm"><b>${escapeHtml(r.name)}</b><small>${escapeHtml(r.sub)}</small></div>
          ${r.current ? '' : `<button class="link ${r.joined ? 'on' : ''}" ${r.canGroup ? '' : 'disabled title="Grupowanie niedostępne"'}
              aria-pressed="${r.joined}" title="${r.joined ? 'Odłącz od grupy' : 'Graj razem'}">
              <ha-icon icon="${r.joined ? 'mdi:link-variant' : 'mdi:plus'}"></ha-icon>${r.joined ? 'Razem' : 'Dołącz'}</button>`}
          <div class="vol"><input type="range" min="0" max="1" step="0.01" value="${r.volume}" style="--v:${r.volume * 100}%" aria-label="Głośność ${escapeHtml(r.name)}"><span>${Math.round(r.volume * 100)}%</span></div>
        </div>`).join('');
      host.querySelectorAll('.sp').forEach((el) => {
        const entity = el.dataset.entity;
        const pick = () => {
          this._picked = entity;
          this._speakersKey = null;
          this._update();
        };
        el.addEventListener('click', pick);
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
        const input = el.querySelector('input');
        this._bindRange(input, (v) => this._call('media_player', 'volume_set', { volume_level: v }, { entity_id: entity }), input.nextElementSibling);
        const link = el.querySelector('.link');
        if (link) {
          link.addEventListener('click', async (e) => {
            e.stopPropagation();
            link.classList.add('busy');
            const ok = link.classList.contains('on')
              ? await this._call('media_player', 'unjoin', {}, { entity_id: entity })
              : await this._call('media_player', 'join', { group_members: [entity] }, { entity_id: this._target });
            link.classList.remove('busy');
            if (!ok) { this._speakersKey = null; this._renderSpeakers(); }
          });
        }
      });
    }

    _renderTabs() {
      const host = this.shadowRoot.querySelector('.tabs');
      if (!host) return;
      const tabs = visibleTabs(this._config, { stations: this._stations.length, ma: !!this._ma });
      const browse = this.shadowRoot.querySelector('.browse');
      browse.style.display = tabs.length ? '' : 'none';
      if (!tabs.includes(this._tab)) this._tab = tabs[0] || null;
      const bar = this.shadowRoot.querySelector('.tabbar');
      bar.style.display = tabs.length > 1 ? '' : 'none';
      // Search is a round button on the right; the other tabs scroll next to it.
      const btn = (t) => (t === 'search'
        ? `<button class="tab icon ${t === this._tab ? 'on' : ''}" data-tab="${t}" title="${TABS[t].label}" aria-label="${TABS[t].label}"><ha-icon icon="${TABS[t].icon}"></ha-icon></button>`
        : `<button class="tab ${t === this._tab ? 'on' : ''}" data-tab="${t}"><ha-icon icon="${TABS[t].icon}"></ha-icon>${TABS[t].label}</button>`);
      host.innerHTML = tabs.filter((t) => t !== 'search').map(btn).join('');
      bar.querySelector('.tab-end').innerHTML = tabs.includes('search') ? btn('search') : '';
      bar.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
        this._tab = b.dataset.tab;
        bar.querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x === b));
        this._renderPane();
      }));
      this._renderPane();
    }

    async _load(tab) {
      if (this._lists[tab]) return;
      this._lists[tab] = { loading: true, items: [], error: null };
      this._renderPane();
      try {
        const limit = this._config.limit || 24;
        this._lists[tab] = { loading: false, items: await maLibrary(this._hass, this._ma, TAB_TYPE[tab], limit), error: null };
      } catch (err) {
        console.warn('media-hub-card: get_library failed', err);
        this._lists[tab] = { loading: false, items: [], error: err };
      }
      if (this._tab === tab) this._renderPane();
    }

    _renderPane() {
      const pane = this.shadowRoot.querySelector('.pane');
      if (!pane || !this._tab) return;
      const tab = this._tab;
      if (tab === 'search') return this._renderSearch(pane);
      if (tab === 'radio') return this._renderRadio(pane);
      if (!this._ma) { pane.innerHTML = ''; return; }
      if (!this._lists[tab]) { this._load(tab); return; }
      const list = this._lists[tab];
      if (list.loading) pane.innerHTML = this._skeleton();
      else if (list.error) pane.innerHTML = '<div class="msg">Nie udało się pobrać biblioteki Music Assistant.</div>';
      else if (!list.items.length) pane.innerHTML = '<div class="msg">Pusto – nic tu jeszcze nie ma.</div>';
      else {
        pane.innerHTML = tab === 'tracks' ? this._rowsHtml(list.items) : this._tilesHtml(list.items);
        this._bindItems(pane, list.items);
      }
      this._markActive();
    }

    _skeleton() {
      return `<div class="grid">${'<div class="tile skeleton"><div class="cover"></div><div class="tn"></div></div>'.repeat(6)}</div>`;
    }

    _renderRadio(pane) {
      const ma = this._ma && this._config.ma_radio !== false;
      if (ma && !this._lists.radio) this._load('radio');
      const fromMa = (ma && this._lists.radio && this._lists.radio.items) || [];
      const stationTiles = this._stations.map((s, i) => `
        <button class="tile station" data-station="${i}" title="${escapeHtml(s.name)}">
          <div class="cover" style="${s.image ? bgImage(safeImageUrl(s.image)) : `background:linear-gradient(135deg, ${escapeHtml(s.colors[0])}, ${escapeHtml(s.colors[1])})`}">
            ${s.image ? '' : `<ha-icon icon="${escapeHtml(s.icon)}"></ha-icon>`}
            <span class="badge"><ha-icon icon="mdi:play"></ha-icon></span>
          </div>
          <div class="tn">${escapeHtml(s.name)}</div>
        </button>`).join('');
      let html = '';
      if (this._stations.length) {
        html += `${fromMa.length ? '<div class="section-label">Moje stacje</div>' : ''}<div class="grid">${stationTiles}</div>`;
      }
      if (fromMa.length) html += `<div class="section-label">Z Music Assistant</div>${this._tilesHtml(fromMa)}`;
      if (!html) html = this._lists.radio && this._lists.radio.loading ? this._skeleton() : '<div class="msg">Dodaj stacje w konfiguracji karty (`stations`).</div>';
      pane.innerHTML = html;
      pane.querySelectorAll('.station').forEach((b) => b.addEventListener('click', () => {
        this._starting(b);
        this._playStation(Number(b.dataset.station));
      }));
      this._bindItems(pane, fromMa);
      this._markActive();
    }

    _tilesHtml(items, offset = 0) {
      return `<div class="grid">${items.map((it, i) => `
        <button class="tile ${it.type === 'artist' ? 'round' : ''}" data-item="${i + offset}" title="${escapeHtml(it.name)}">
          <div class="cover" style="${bgImage(safeImageUrl(it.image))}">
            ${it.image ? '' : `<ha-icon icon="${{ playlist: 'mdi:playlist-music', album: 'mdi:album', artist: 'mdi:account-music', radio: 'mdi:radio', track: 'mdi:music-note' }[it.type] || 'mdi:music'}"></ha-icon>`}
            <span class="badge"><ha-icon icon="mdi:play"></ha-icon></span>
          </div>
          <div class="tn">${escapeHtml(it.name)}</div>
          ${it.subtitle ? `<div class="ts">${escapeHtml(it.subtitle)}</div>` : ''}
        </button>`).join('')}</div>`;
    }

    _rowsHtml(items, offset = 0) {
      return `<div class="rows">${items.map((it, i) => `
        <button class="row" data-item="${i + offset}">
          <div class="rc" style="${bgImage(safeImageUrl(it.image))}">${it.image ? '' : '<ha-icon icon="mdi:music-note"></ha-icon>'}</div>
          <div class="rm"><b>${escapeHtml(it.name)}</b>${it.subtitle ? `<small>${escapeHtml(it.subtitle)}</small>` : ''}</div>
          <ha-icon icon="mdi:play-circle-outline"></ha-icon>
        </button>`).join('')}</div>`;
    }

    _bindItems(root, items) {
      root.querySelectorAll('[data-item]').forEach((b) => b.addEventListener('click', () => {
        const item = items[Number(b.dataset.item)];
        if (!item) return;
        this._starting(b);
        const [d, s, data, target] = playItemCall(item, this._target);
        this._call(d, s, data, target).then((ok) => { if (!ok) b.classList.remove('starting'); });
      }));
    }

    _starting(el) {
      this.shadowRoot.querySelectorAll('.starting').forEach((x) => x.classList.remove('starting'));
      el.classList.add('starting');
      clearTimeout(this._startTimer);
      this._startTimer = setTimeout(() => el.classList.remove('starting'), 6000);
    }

    // Highlight the station that is on air.
    _markActive() {
      const idx = activeStationIndex(this._stations, this._hass.states[this._target]);
      this.shadowRoot.querySelectorAll('.station').forEach((b) => {
        const on = Number(b.dataset.station) === idx;
        b.classList.toggle('on', on);
        if (on) b.classList.remove('starting');
        const icon = b.querySelector('.badge ha-icon');
        if (icon) icon.setAttribute('icon', on && nowPlayingInfo(this._hass.states[this._target]).playing ? 'mdi:equalizer' : 'mdi:play');
      });
    }

    async _playStation(i) {
      const station = this._stations[i];
      if (!station) return false;
      for (const [d, s, data, target] of stationCalls(station, this._target)) {
        if (!(await this._call(d, s, data, target))) return false;
      }
      return true;
    }

    _renderSearch(pane) {
      if (!pane.querySelector('.search')) {
        pane.innerHTML = `<label class="search"><ha-icon icon="mdi:magnify"></ha-icon>
            <input type="search" placeholder="Utwór, album, wykonawca, stacja…" aria-label="Szukaj"></label>
          <div class="results"></div>`;
        const input = pane.querySelector('input');
        input.value = this._search.query;
        input.addEventListener('input', () => {
          clearTimeout(this._searchTimer);
          this._searchTimer = setTimeout(() => this._runSearch(input.value.trim()), 400);
        });
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { clearTimeout(this._searchTimer); this._runSearch(input.value.trim()); }
        });
      }
      this._renderResults();
    }

    async _runSearch(query) {
      if (query === this._search.query && !this._search.error) return;
      this._search = { query, loading: query.length >= 2, sections: [], error: null };
      this._renderResults();
      if (query.length < 2) return;
      try {
        const sections = await maSearch(this._hass, this._ma, query, this._config.search_limit || 8);
        if (this._search.query !== query) return;
        this._search = { query, loading: false, sections, error: null };
      } catch (err) {
        console.warn('media-hub-card: search failed', err);
        if (this._search.query !== query) return;
        this._search = { query, loading: false, sections: [], error: err };
      }
      this._renderResults();
    }

    _renderResults() {
      const host = this.shadowRoot.querySelector('.results');
      if (!host) return;
      const s = this._search;
      if (s.query.length < 2) { host.innerHTML = '<div class="msg">Wpisz co najmniej 2 znaki.</div>'; return; }
      if (s.loading) { host.innerHTML = this._skeleton(); return; }
      if (s.error) { host.innerHTML = '<div class="msg">Wyszukiwanie nie powiodło się.</div>'; return; }
      if (!s.sections.length) { host.innerHTML = `<div class="msg">Nic nie znaleziono dla „${escapeHtml(s.query)}”.</div>`; return; }
      const all = [];
      host.innerHTML = s.sections.map((sec) => {
        const offset = all.length;
        all.push(...sec.items);
        return `<div class="section-label">${escapeHtml(sec.label)}</div>${sec.key === 'tracks' ? this._rowsHtml(sec.items, offset) : this._tilesHtml(sec.items, offset)}`;
      }).join('');
      this._bindItems(host, all);
    }

    // --- service calls and errors ---

    async _call(domain, service, data = {}, target) {
      try {
        await this._hass.callService(domain, service, data, target, false);
        this._setAlert(null);
        return true;
      } catch (err) {
        console.warn(`media-hub-card: ${domain}.${service} failed`, err);
        this._setAlert({ ...friendlyError(err), retry: () => this._call(domain, service, data, target) });
        return false;
      }
    }

    _setAlert(alert) {
      const host = this.shadowRoot.querySelector('.alert-host');
      if (!host) return;
      if (!alert) { host.innerHTML = ''; return; }
      const others = alert.kind === 'stream_limit'
        ? this._speakers.filter((s) => s.entity !== this._entity && !((this._stateObj && this._stateObj.attributes.group_members) || []).includes(s.entity)
          && this._hass.states[s.entity] && this._hass.states[s.entity].state === 'playing')
        : [];
      host.innerHTML = `<div class="alert" role="alert"><span>${escapeHtml(alert.text)}</span>
        ${others.map((o) => `<button class="primary" data-stop="${escapeHtml(o.entity)}">Zatrzymaj: ${escapeHtml(speakerName(this._hass, this._speakers, o.entity))}</button>`).join('')}
        <button class="x" aria-label="Zamknij">✕</button></div>`;
      host.querySelector('.x').addEventListener('click', () => this._setAlert(null));
      host.querySelectorAll('[data-stop]').forEach((b) => b.addEventListener('click', async () => {
        if (await this._call('media_player', 'media_stop', {}, { entity_id: b.dataset.stop })) alert.retry();
      }));
    }
  }

  customElements.define('media-hub-card', MediaHubCard);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'media-hub-card',
    name: 'Media Hub – odtwarzacz',
    description: 'Teraz gra, sterowanie, głośność, wybór i grupowanie głośników, radio, playlisty i wyszukiwarka Music Assistant',
    preview: true,
  });
}
