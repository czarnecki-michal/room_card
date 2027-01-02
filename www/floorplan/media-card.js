// Media Hub Card: one player for the whole home. What is playing (cover, progress, controls,
// volume), which speakers play it (pick, group, per-speaker volume) and what to play next:
// radio stations from the config, Music Assistant playlists, albums, artists and search.
import { live, actual, expect } from './live.js';
import { on, paint, holdRange } from './paint.js';
import { followLook } from './look.js';
import { MEDIA_PIGMENT } from './pigment.js';
import { LEAD_MEDIA, addLead, dropLead } from './home/pages.js';
import './press.js';
import { escapeHtml } from './plan-render.js';
import { safeImageUrl } from './image-url.js';
import { findMaEntryId } from './ma-api.js';
import { friendlyError, GROUPING } from './modules/speaker.js';

// MediaPlayerEntityFeature bits.
export const F = {
  PAUSE: 1, SEEK: 2, VOLUME_SET: 4, VOLUME_MUTE: 8, PREVIOUS: 16, NEXT: 32,
  PLAY_MEDIA: 512, STOP: 4096, CLEAR_PLAYLIST: 8192, PLAY: 16384, SHUFFLE: 32768, REPEAT: 262144, GROUPING,
};

export const has = (stateObj, bit) => !!stateObj && ((stateObj.attributes.supported_features || 0) & bit) !== 0;

// --- config -------------------------------------------------------------------------------

export function normalizeSpeakers(config) {
  const list = config.entities || (config.entity ? [config.entity] : []);
  return list
    .map((e) => (typeof e === 'string' ? { entity: e } : { ...e }))
    .filter((e) => e && typeof e.entity === 'string' && e.entity.startsWith('media_player.'));
}

// A station from the config, ready to play: { name, icon, image, colors, kind, ... }.
//   url:     a stream address, played with media_player.play_media
//   uri:     a Music Assistant item (library://radio/3, tunein://…), played with music_assistant.play_media
//   script:  a script that starts the station itself
//   service: any service, with data (and the speaker as target)
export function normalizeStations(list = []) {
  return (list || [])
    .filter((s) => s && (s.url || s.uri || s.script || s.service || s.media_content_id || s.search))
    .map((s, i) => {
      const name = s.name || s.url || s.uri || s.script || `Stacja ${i + 1}`;
      const base = { name, icon: s.icon || 'mdi:radio', image: s.image || null, match: s.match || null,
        colors: s.color ? [s.color, s.color] : null };
      if (s.search) return { ...base, kind: 'search', query: s.search === true ? name : String(s.search) };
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
// A player of the Music Assistant integration (the entity registry knows the platform).
export const isMaPlayer = (hass, id) => !!(hass.entities && hass.entities[id] && hass.entities[id].platform === 'music_assistant');

export function pickSpeaker(hass, speakers, picked) {
  const ok = (id) => id && hass.states[id] && hass.states[id].state !== 'unavailable';
  if (picked && hass.states[picked] && speakers.some((s) => s.entity === picked)) return picked;
  const by = (states) => speakers.find((s) => ok(s.entity) && states.includes(hass.states[s.entity].state));
  // Nothing playing: a Music Assistant player first, it can play playlists and group.
  const found = by(['playing', 'buffering']) || by(['paused'])
    || speakers.find((s) => ok(s.entity) && isMaPlayer(hass, s.entity)) || speakers.find((s) => ok(s.entity)) || speakers[0];
  return found ? found.entity : null;
}

// One music for the whole home: the card follows it, whichever speaker it is on. The speaker chosen here keeps
// the card while it has something loaded; an empty one gives way to the speaker that plays.
export function pickSession(hass, speakers, picked, fallback) {
  const st = picked && speakers.some((s) => s.entity === picked) ? hass.states[picked] : null;
  if (st && st.state !== 'unavailable' && nowPlayingInfo(hass.states[leaderOf(hass, picked)]).active) return picked;
  const playing = speakers.find((s) => hass.states[s.entity] && ['playing', 'buffering'].includes(hass.states[s.entity].state));
  if (playing) return leaderIn(hass, speakers, playing.entity);
  if (st && st.state !== 'unavailable') return picked;
  return pickSpeaker(hass, speakers, fallback);
}
// The group's leader when it is on the card, else the speaker itself.
const leaderIn = (hass, speakers, id) => {
  const lead = leaderOf(hass, id);
  return speakers.some((s) => s.entity === lead) ? lead : id;
};

// What a tap on speaker `to` does while `from` holds the music:
//   move: Music Assistant hands the queue over; pick: nothing to hand over; foreign: a player it does not run.
export function moveKind(hass, from, to) {
  const lead = hass.states[from];
  if (from === to || !nowPlayingInfo(lead).active) return 'pick';
  const other = (id) => !!(hass.entities && hass.entities[id]) && !isMaPlayer(hass, id);
  return other(from) || other(to) ? 'foreign' : 'move';
}

// New volume of every speaker of the group when the main slider goes from `from` to `to`: the balance stays.
export function groupVolumes(hass, members, from, to) {
  return members.filter((id) => hass.states[id] && typeof hass.states[id].attributes.volume_level === 'number')
    .map((id) => [id, Math.round(Math.max(0, Math.min(1, hass.states[id].attributes.volume_level + to - from)) * 100) / 100]);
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
  // Some players (Music Assistant, Cast…) report "idle" or "on" while paused: with a track still
  // loaded that is a pause, not silence.
  const active = !!stateObj && (ACTIVE.includes(stateObj.state)
    || (['idle', 'on', 'standby'].includes(stateObj.state) && !!a.media_title));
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

// Music Assistant's page: `ma_url` from the config, else its panel in Home Assistant's sidebar
// (the add-on's ingress panel or the integration's), found by its title or address.
export function maPanelUrl(hass, configured) {
  if (configured) return configured;
  const panels = (hass && hass.panels) || {};
  const hit = Object.values(panels).find((p) => /music[ _-]?assistant/i.test(`${p.title || ''} ${p.url_path || ''}`));
  return hit ? `/${hit.url_path}` : null;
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

// Players to stop before `target` starts: card speakers (and extra players) that play,
// leaving out the target's own group.
export function stopTargets(hass, target, speakers, extra = []) {
  const st = hass.states[target];
  const group = new Set([target, ...((st && st.attributes.group_members) || [])]);
  const ids = [...speakers.map((s) => s.entity), ...(extra || [])];
  return [...new Set(ids)].filter((id) => !group.has(id) && hass.states[id]
    && ['playing', 'buffering'].includes(hass.states[id].state)
    && !((hass.states[id].attributes.group_members || []).includes(target)));
}

async function maRadioUri(hass, entryId, query) {
  const res = await hass.callWS({
    type: 'call_service', domain: 'music_assistant', service: 'search',
    service_data: { config_entry_id: entryId, name: query, media_type: ['radio'], limit: 5 }, return_response: true,
  });
  const list = (res && res.response && res.response.radio) || [];
  const want = query.toLowerCase();
  const hit = list.find((r) => String(r.name || '').toLowerCase() === want) || list[0];
  return hit ? hit.uri : null;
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
  :host { display:block; font-size: var(--media-hub-font-size, 16.5px); --mh-accent: var(--primary-color, #5b6cf0); }
  ha-card { overflow:hidden; position:relative; }
  button { font:inherit; color:inherit; background:none; border:0; padding:0; cursor:pointer; }
  ha-icon { --mdc-icon-size: 20px; display:inline-flex; }

  /* A dark card with a soft wash of the cover's colours; a clear cover, the text beside it,
     then progress, controls and volume in one even column. */
  ha-card { position:relative; overflow:hidden; isolation:isolate; color:#fff;
            /* the card is dark in both themes: a lighter accent for marks, dark text on it */
            --mh-mark: color-mix(in srgb, var(--mh-accent) 60%, #fff); --mh-on-mark: #14161f;
            --primary-text-color:#fff; --secondary-text-color: rgba(255,255,255,.66); --divider-color: rgba(255,255,255,.08);
            /* no cover: the theme's accent, so the card belongs to the dashboard */
            background: linear-gradient(140deg, color-mix(in srgb, var(--mh-accent) 42%, rgb(20,24,40)) 0%, rgb(22,26,44) 60%, color-mix(in srgb, var(--mh-accent) 18%, rgb(16,19,32)) 100%) !important;
            /* Mobile Chrome and Safari let blurred or animated children spill over rounded corners:
               cut the card to its own shape. */
            clip-path: inset(0 round var(--ha-card-border-radius, 24px));
            -webkit-mask-image: -webkit-radial-gradient(white, black); }
  /* the cover stays in its square: no picture behind the card */
  .bg { display:none !important; }
  ha-card::after { content:''; position:absolute; inset:0; z-index:0; pointer-events:none;
                   background: linear-gradient(180deg, transparent 0%, rgba(12,14,24,.25) 70%, rgba(12,14,24,.45) 100%); }
  .hero, .speakers, .alert-host, .browse { position:relative; z-index:1; }
  ha-card { container: mh / inline-size; }
  .hero { padding: 12px 14px 4px; display:grid; grid-template-columns: minmax(0,1fr) auto; grid-template-areas: "head icons" "deck deck"; column-gap:8px; }
  .head { grid-area:head; min-width:0; }
  .deck { grid-area:deck; min-width:0; }
  .hero > .icons { grid-area:icons; }

  .head { display:flex; gap:12px; align-items:center; }
  .art { width:64px; height:64px; flex:none; border-radius:12px; background: rgba(255,255,255,.07) center/cover no-repeat;
         box-shadow: 0 8px 22px rgba(0,0,0,.35); display:flex; align-items:center; justify-content:center; color: rgba(255,255,255,.35); }
  .art ha-icon { --mdc-icon-size:28px; }
  .art.empty { box-shadow:none; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.1); color: rgba(255,255,255,.55); }
  .meta { flex:1; min-width:0; min-height:58px; display:flex; flex-direction:column; justify-content:center; gap:3px; }
  .title { font-size:1.08em; font-weight:700; letter-spacing:-.015em; line-height:1.2; display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; overflow:hidden; }
  .title:empty { display:none; }
  .sub { font-size:.88em; color: rgba(255,255,255,.62); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .sub:has(.artist:empty) { display:none; }
  .album:not(:empty)::before { content:' · '; }
  .hint { font-size:.82em; color: rgba(255,255,255,.55); }
  .hint:empty { display:none; }
  .speaker-btn { align-self:flex-start; display:inline-flex; align-items:center; gap:5px; margin-top:2px; height:24px; padding:0 10px 0 7px; border-radius:13px;
                 font-size:.76em; font-weight:600; color: rgba(255,255,255,.85); background: rgba(255,255,255,.09); max-width:100%; }
  .speaker-btn:hover, .speaker-btn.open { background: rgba(255,255,255,.16); }
  .speaker-btn ha-icon { --mdc-icon-size:15px; }
  .speaker-btn .sn { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .speaker-btn .count { min-width:16px; height:16px; border-radius:8px; background: var(--mh-mark); color: var(--mh-on-mark); font-size:.85em;
                        display:inline-flex; align-items:center; justify-content:center; padding:0 4px; box-sizing:border-box; }
  .speaker-btn .count:empty { display:none; }
  .icons { align-self:flex-start; flex:none; display:flex; gap:2px; }
  .icons button[hidden] { display:none; }
  .icons button { position:relative; width:36px; height:36px; border-radius:50%; display:flex; align-items:center; justify-content:center; color: rgba(255,255,255,.7); }
  .icons button::after { content:''; position:absolute; inset:-4px -1px; }
  .icons button:hover { background: rgba(255,255,255,.1); color:#fff; }
  .icons ha-icon { --mdc-icon-size:20px; }
  .eq { display:none; align-items:flex-end; gap:2px; height:11px; margin-right:6px; vertical-align:baseline; }
  :host([data-playing]) .eq { display:inline-flex; }
  .eq i { width:3px; border-radius:1px; background: var(--mh-mark); animation: eq 1s ease-in-out infinite; }
  .eq i:nth-child(2) { animation-delay:-.35s; } .eq i:nth-child(3) { animation-delay:-.7s; }
  @keyframes eq { 0%,100% { height:3px; } 50% { height:11px; } }

  .progress { margin-top:10px; font-size:.72em; font-variant-numeric: tabular-nums; }
  .progress .times { display:flex; justify-content:space-between; margin-top:3px; color: rgba(255,255,255,.55); }
  .bar { position:relative; height:4px; border-radius:2px; background: rgba(255,255,255,.14); cursor:pointer; touch-action:none; }
  .bar::before { content:''; position:absolute; inset:-10px 0; }
  .bar .fill { position:absolute; left:0; top:0; bottom:0; border-radius:2px; width:0; background: var(--mh-mark); }
  .bar .knob { position:absolute; top:50%; width:12px; height:12px; margin:-6px 0 0 -6px; border-radius:50%; background:#fff; left:0;
               box-shadow: 0 1px 4px rgba(0,0,0,.4); opacity:0; transition: opacity .15s; }
  .bar:hover .knob, .bar.drag .knob { opacity:1; }
  .bar.static { cursor:default; }
  .bar.static .knob { display:none; }
  .progress.is-live .bar, .progress.is-live .times { visibility:hidden; }

  .controls { display:flex; align-items:center; justify-content:center; gap: clamp(8px, 4cqw, 24px); margin-top:2px; }
  .controls button { flex:none; width:38px; height:38px; border-radius:50%; display:flex; align-items:center; justify-content:center;
                     color: rgba(255,255,255,.88); transition: background .15s, transform .1s; }
  .controls button { position:relative; }
  .controls button::before { content:''; position:absolute; inset:-3px; } /* 44 px to touch */
  .controls button:hover { background: rgba(255,255,255,.08); }
  .controls button:active { transform: scale(.92); }
  .controls button[hidden] { display:none; }
  .controls .prev ha-icon, .controls .next ha-icon { --mdc-icon-size:26px; }
  .controls .play { width:46px; height:46px; background:#fff; color:#14161f; }
  .controls .play:hover { background:#fff; filter: brightness(.94); }
  .controls .play ha-icon { --mdc-icon-size:26px; }

  .volume { display:flex; align-items:center; gap:8px; margin-top:0; }
  .volume button { width:36px; height:36px; border-radius:50%; display:flex; align-items:center; justify-content:center; flex:none; color: rgba(255,255,255,.75); margin-left:-8px; }
  .volume button:hover { background: rgba(255,255,255,.08); }
  .volume ha-icon { --mdc-icon-size:20px; }
  .volume .pct { width:34px; text-align:right; font-size:.72em; color: rgba(255,255,255,.55); font-variant-numeric: tabular-nums; flex:none; }
  .toggle { color: rgba(255,255,255,.55) !important; position:relative; }
  .toggle.on { color: var(--mh-mark) !important; }
  .toggle.on::after { content:''; position:absolute; bottom:5px; left:50%; width:4px; height:4px; margin-left:-2px; border-radius:50%; background: currentColor; }
  .toggle ha-icon { --mdc-icon-size:21px; }

  /* nothing plays: the same layout, controls greyed out (play still starts the first station) */
  :host([data-idle]) .controls button { opacity:.3; pointer-events:none; }
  :host([data-idle]) .controls .play { opacity:.4; pointer-events:auto; }
  :host([data-idle]) .bar { cursor:default; }
  :host([data-idle]) .bar .fill, :host([data-idle]) .bar .knob { display:none; }
  :host([data-idle]) .progress .times { visibility:hidden; }

  /* Sliders: the whole row takes the pointer; a thin track, a big thumb. */
  input[type=range] { -webkit-appearance:none; appearance:none; flex:1; min-width:0; height:36px; margin:0; padding:0; background:transparent; cursor:pointer; touch-action:none; }
  input[type=range]:focus { outline:none; }
  input[type=range]:focus-visible, button:focus-visible { outline:2px solid var(--mh-mark); outline-offset:1px; }
  input[type=range]::-webkit-slider-runnable-track { height:4px; border-radius:2px;
        background: linear-gradient(to right, var(--fill, rgba(255,255,255,.85)) var(--v, 0%), var(--rest, rgba(255,255,255,.14)) var(--v, 0%)); }
  input[type=range]::-moz-range-track { height:4px; border-radius:2px;
        background: linear-gradient(to right, var(--fill, rgba(255,255,255,.85)) var(--v, 0%), var(--rest, rgba(255,255,255,.14)) var(--v, 0%)); }
  input[type=range]::-webkit-slider-thumb { -webkit-appearance:none; width:18px; height:18px; margin-top:-7px; border-radius:50%; background:#fff; box-shadow: 0 1px 4px rgba(0,0,0,.45); transition: transform .1s; }
  input[type=range]::-moz-range-thumb { width:18px; height:18px; border:0; border-radius:50%; background:#fff; box-shadow: 0 1px 4px rgba(0,0,0,.45); }
  input[type=range]:active::-webkit-slider-thumb { transform: scale(1.15); }

  @container mh (max-width: 340px) {
    .art { width:56px; height:56px; }
    .controls button { width:34px; height:34px; }
    .controls .play { width:42px; height:42px; }
  }

  /* speakers */
  .speakers { display:none; padding:4px 8px 6px; margin: 0 10px; border-radius:16px; background: rgba(20,18,28,.55); -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); }
  :host([data-speakers]) .speakers { display:block; }
  .sp { display:grid; grid-template-columns: 32px 1fr auto; grid-template-areas: "ic name act" "ic vol vol"; column-gap:10px; row-gap:0;
        align-items:center; padding:6px; border-radius:12px; }
  .sp.current { background: color-mix(in srgb, var(--mh-accent) 14%, transparent); }
  /* the icon and the name pick the speaker; the volume row never does */
  .sp .ic, .sp .nm { position:relative; cursor:pointer; }
  .sp .ic::after { content:''; position:absolute; inset:-12px -6px; }
  .sp .nm::after { content:''; position:absolute; inset:-8px 0 -4px; }
  .sp .nm:hover b { text-decoration: underline; text-underline-offset:3px; }
  .sp .ic { grid-area:ic; width:32px; height:32px; border-radius:10px; display:flex; align-items:center; justify-content:center;
            background: rgba(127,127,127,.14); color: var(--secondary-text-color, #9aa3ad); }
  .sp .ic ha-icon { --mdc-icon-size:18px; }
  .sp.playing .ic { color: var(--mh-mark); }
  .sp.current .ic { background: color-mix(in srgb, var(--mh-accent) 25%, transparent); color: var(--mh-mark); }
  .sp .nm { grid-area:name; min-width:0; min-height:30px; text-align:left; display:flex; align-items:center; gap:8px; }
  .sp .nm b { font-weight:500; font-size:.84em; white-space:nowrap; }
  .sp .nm small { font-size:.7em; color: var(--secondary-text-color, #9aa3ad); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .sp .link, .sp .off, .speaker-btn { position:relative; }
  .sp .link::after, .sp .off::after { content:''; position:absolute; inset:-12px -4px -5px; } /* clear of the volume below */
  .speaker-btn::after { content:''; position:absolute; inset:-9px -4px; } /* about 40 px to touch */
  .sp .link { grid-area:act; display:flex; align-items:center; gap:4px; font-size:.74em; padding:4px 10px; border-radius:999px;
              border:1px solid var(--divider-color, rgba(127,127,127,.3)); color: var(--secondary-text-color, #9aa3ad); }
  .sp .link ha-icon { --mdc-icon-size:14px; }
  .sp .off { grid-area:act; display:flex; align-items:center; gap:4px; font-size:.74em; padding:4px 10px; border-radius:999px; background: rgba(255,255,255,.12); }
  .sp .off ha-icon { --mdc-icon-size:14px; }
  .speakers .how { padding:6px 8px 4px; font-size:.74em; color: rgba(255,255,255,.62); }
  .sp .link.on { background: var(--mh-mark); border-color: var(--mh-mark); color: var(--mh-on-mark); }
  .sp .link[disabled] { opacity:.35; cursor:not-allowed; }
  .sp .link.busy { opacity:.5; pointer-events:none; }
  .sp .vol input { height:28px; }
  .sp .vol { grid-area:vol; display:flex; align-items:center; gap:8px; height:28px; }
  .sp .vol input { --fill: var(--mh-mark); --rest: rgba(127,127,127,.25); }
  .sp .vol span { width:30px; text-align:right; font-size:.66em; color: var(--secondary-text-color, #9aa3ad); font-variant-numeric: tabular-nums; }
  .sp.unavailable { opacity:.45; pointer-events:none; }

  /* alert */
  .alert { margin:8px 10px 0; padding:8px 10px; border-radius:12px; font-size:.78em; line-height:1.35;
           background: rgba(229,57,53,.12); border:1px solid rgba(229,57,53,.35); display:flex; flex-wrap:wrap; gap:6px; align-items:center; }
  .alert span { flex:1 1 200px; }
  .alert button { font-size:.74em; padding:4px 9px; border-radius:12px; background: rgba(127,127,127,.18); }
  .alert button.primary { background: var(--mh-mark); color: var(--mh-on-mark); }

  /* browse: tabs as quiet text, covers as large pills */
  .browse { padding:2px 14px 12px; }
  .tabbar { display:flex; gap:2px; align-items:center; margin-bottom:6px; }
  .tabs { display:flex; gap:2px; overflow-x:auto; scrollbar-width:none; flex:1; min-width:0; padding:4px 0; margin:-4px 0;
          -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 20px), transparent); mask-image: linear-gradient(to right, #000 calc(100% - 20px), transparent); padding-right:16px; }
  .tabs::-webkit-scrollbar { display:none; }
  .tab { display:flex; align-items:center; gap:5px; flex:none; position:relative; height:36px; min-width:42px; box-sizing:border-box; justify-content:center; padding:0 11px; border-radius:999px; font-size:.82em;
         color: rgba(255,255,255,.55); transition: background .15s, color .15s; }
  .tab::after { content:''; position:absolute; inset:-4px 0; }
  .tab ha-icon { --mdc-icon-size:18px; }
  .tab:not(.on) .tl { display:none; } /* only the open tab has its name, so all of them fit */
  .tab:hover { color:#fff; background: rgba(255,255,255,.06); }
  .tab.on { color:#fff; background: rgba(255,255,255,.1); }
  .tab.icon { padding:0; }
  .pane { min-height:50px; }
  .grid { display:flex; gap:8px; overflow-x:auto; scrollbar-width:none; padding: 2px 0 4px; scroll-snap-type:x proximity; }
  .grid::-webkit-scrollbar { display:none; }
  .tile { flex:none; display:flex; align-items:center; gap:10px; height:44px; max-width:220px; padding:4px 14px 4px 4px; border-radius:12px;
          background: rgba(20,18,28,.35); -webkit-backdrop-filter: blur(10px); backdrop-filter: blur(10px);
          color:#fff; text-align:left; scroll-snap-align:start; transition: background .15s; border:1px solid rgba(255,255,255,.06); }
  .tile:hover { background: rgba(255,255,255,.1); }
  .tile .cover { position:relative; width:36px; height:36px; flex:none; border-radius:9px; background:#2a2635 center/cover no-repeat;
         display:flex; align-items:center; justify-content:center; color:#fff; box-shadow: 0 4px 12px rgba(0,0,0,.35); }
  .tile .cover ha-icon { --mdc-icon-size:19px; }
  .tile.round .cover { border-radius:50%; }
  .tile .cover.plain { background: linear-gradient(135deg, color-mix(in srgb, var(--mh-accent) 35%, #2a2635), #221f2c); }
  .tile .txt { min-width:0; }
  .tile .tn { font-size:.88em; font-weight:500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .tile .ts { font-size:.7em; color: rgba(255,255,255,.55); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-top:1px; }
  .tile .badge { display:none; color:#fff; margin-left:6px; }
  .tile .badge ha-icon { --mdc-icon-size:18px; }
  .tile.on, .tile.starting { background: color-mix(in srgb, var(--mh-accent) 18%, rgba(20,18,28,.35));
          border-color: color-mix(in srgb, var(--mh-accent) 50%, transparent); }
  .tile.on .badge, .tile.starting .badge { display:inline-flex; }
  .tile.starting .cover { animation: pulse 1s ease-in-out infinite; }
  @keyframes pulse { 50% { box-shadow: 0 0 0 3px var(--mh-accent); } }
  .skeleton { width:170px; }
  .skeleton .cover { background: linear-gradient(90deg, rgba(255,255,255,.06), rgba(255,255,255,.12), rgba(255,255,255,.06)); background-size:200% 100%;
         animation: shimmer 1.2s linear infinite; box-shadow:none; }
  .skeleton .tn { height:9px; width:80px; border-radius:4px; background: rgba(255,255,255,.1); }
  .rows { display:flex; flex-direction:column; }
  .row { display:flex; align-items:center; gap:10px; padding:4px; border-radius:8px; text-align:left; color: var(--primary-text-color); }
  .row:hover { background: rgba(127,127,127,.1); }
  .row .rc { width:34px; height:34px; border-radius:6px; flex:none; background:#2b333e center/cover no-repeat; display:flex; align-items:center; justify-content:center; color:rgba(255,255,255,.6); }
  .row .rm { flex:1; min-width:0; }
  .row .rm b { display:block; font-weight:500; font-size:.8em; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .row .rm small { display:block; font-size:.7em; color: var(--secondary-text-color, #9aa3ad); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .row > ha-icon { opacity:.5; --mdc-icon-size:18px; }
  .row.starting { background: color-mix(in srgb, var(--mh-accent) 16%, transparent); }
  .section-label { font-size:.64em; letter-spacing:.08em; text-transform:uppercase; color: var(--secondary-text-color, #9aa3ad); margin:8px 2px 5px; }
  .section-label:first-child { margin-top:0; }
  .search { display:flex; align-items:center; gap:6px; padding:0 10px; height:40px; box-sizing:border-box; border-radius:10px; background: rgba(127,127,127,.1); margin-bottom:6px; }
  .search input { flex:1; min-width:0; border:0; outline:0; background:none; color: var(--primary-text-color); font:inherit; font-size:16px; } /* less than 16 px makes an iPhone zoom in */
  .search ha-icon { opacity:.6; --mdc-icon-size:17px; }
  .results { max-height:260px; overflow-y:auto; }
  .msg { color: var(--secondary-text-color, #9aa3ad); font-size:.78em; padding:10px 4px; text-align:center; }
  @keyframes shimmer { to { background-position: -200% 0; } }
  /* Phone: no empty place where the progress would be. */
  @container mh (max-width: 499px) {
    .progress.is-live { display:none; }
    .progress.is-live + .controls { margin-top:12px; }
    :host([data-idle]) .progress .times { display:none; }
  }
  /* Wide card: cover and title on the left, progress, controls and volume on the right;
     below, the tabs as icons and the stations in one row, Music Assistant and more at its end. */
  @container mh (min-width: 500px) {
    .hero { grid-template-columns: clamp(230px, 39cqw, 320px) minmax(0, 1fr); grid-template-areas: "head deck"; column-gap:16px; align-items:center;
            padding: 8px 16px 5px; min-height:125px; box-sizing:border-box; }
    :host(:not([data-browse])) .hero { grid-template-columns: clamp(230px, 39cqw, 320px) minmax(0, 1fr) auto; grid-template-areas: "head deck icons"; }
    /* the icons sit at the end of the browse row: placed against the card, not the hero */
    :host([data-browse]) .hero { position:static; }
    :host([data-browse]) .hero > .head, :host([data-browse]) .hero > .deck { position:relative; z-index:1; }
    :host([data-browse]) .hero > .icons { position:absolute; right:10px; top: calc(var(--mh-browse-top, 126px) + 10px); z-index:2; }
    .hero > .icons button { width:32px; height:36px; border-radius:10px; }
    .art { width:76px; height:76px; }
    .meta { min-height:0; }
    .title { font-size:1.03em; }
    .sub { font-size:.82em; line-height:1.3; }
    .hint { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; line-height:1.2; }
    .speaker-btn { margin-top:4px; height:26px; }
    .progress { margin-top:2px; }
    .controls { gap:4px; margin-top:0; }
    .controls button { width:36px; height:36px; }
    .controls .play { width:42px; height:42px; }
    .volume button { width:28px; height:28px; margin-left:0; }
    .speakers { margin: 0 16px 10px; }
    .volume input { height:28px; }
    .browse { display:flex; align-items:flex-start; gap:8px; padding: 8px 84px 12px 14px; border-top: 1px solid rgba(255,255,255,.07); }
    .tabbar { flex:none; margin:2px 0 0; }
    .search { margin:0; }
    .tip { display:none; }
    .results:not(:has(.tip)) { margin-top:8px; }
    .tabs { -webkit-mask-image:none; mask-image:none; padding-right:0; overflow:visible; }
    .tab { min-width:36px; padding:0 8px; border-radius:10px; }
    .tab ha-icon { --mdc-icon-size:19px; }
    .pane { flex:1; min-width:0; min-height:0; }
    .grid { padding:0; gap:6px; -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent); mask-image: linear-gradient(to right, #000 calc(100% - 24px), transparent); }
    .tile { height:40px; padding:3px 12px 3px 3px; border-radius:11px; }
    .tile .cover { width:32px; height:32px; border-radius:8px; box-shadow:none; }
    .tile .tn { font-size:.85em; }
  }

  @media (prefers-reduced-motion: reduce) { * { animation:none !important; transition:none !important; } }
` + MEDIA_PIGMENT + LEAD_MEDIA;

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
      this._turn = 0; // counts starts and stops: an older one that is still on its way gives up
      this._linking = new Set();
    }

    setConfig(config) {
      if (!config) throw new Error('Brak konfiguracji');
      const speakers = normalizeSpeakers(config);
      if (!speakers.length) throw new Error('Podaj co najmniej jeden media_player w `entities`');
      this._config = config;
      this._speakers = speakers;
      this._stations = normalizeStations(config.stations);
      this._shared = config.single_stream !== false;
      this._picked = this._shared ? null : config.default || null;
      this._lists = {};
      this._tab = null;
      this.shadowRoot.innerHTML = '';
      if (this._hass) this._render();
    }

    set hass(hass) {
      const first = !this._hass;
      this._hass = live(hass, this);
      followLook(this, hass);
      if (!this._config) return;
      if (!this.shadowRoot.firstChild) this._render();
      else this._update();
      if (first) this._detectMa();
    }

    get hass() {
      return this._hass;
    }

    getCardSize() {
      return 4;
    }

    getGridOptions() {
      return { columns: 12, min_columns: 6, rows: 'auto' };
    }

    // On a phone that shows the home screen by screen the card keeps its height: speakers and search results open
    // inside it, in place of the controls, and scroll there.
    _keepHeight(open) {
      const card = this.shadowRoot.querySelector('ha-card');
      if (!open) { this.removeAttribute('data-keep'); card.style.removeProperty('--keep'); } else if (this.hasAttribute('page') && !this.hasAttribute('data-keep')) {
        card.style.setProperty('--keep', `${card.offsetHeight}px`);
        this.setAttribute('data-keep', '');
      }
    }

    connectedCallback() {
      addLead(this);
      clearInterval(this._timer);
      this._timer = setInterval(() => this._tick(), 1000);
    }

    disconnectedCallback() {
      dropLead(this);
      clearInterval(this._timer);
    }

    get _entity() {
      if (!this._shared) return pickSpeaker(this._hass, this._speakers, this._picked);
      if (this._moving) return this._moveFrom; // until the queue has arrived there
      return pickSession(this._hass, this._speakers, this._picked, this._config.default);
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
      // Home Assistant may still be starting: look again for a while.
      if (!this._ma && (this._maTries = (this._maTries || 0) + 1) < 20) {
        clearTimeout(this._maTimer);
        this._maTimer = setTimeout(() => this.isConnected && this._detectMa(), 30000);
      }
      const now = `${this._ma}`;
      if (now === this._maShown) return; // nothing new: leave the tab as it is
      this._maShown = now;
      this._renderTabs();
    }

    // --- what is on its way: a station being started, the next track, the music changing speakers

    _sign() {
      const a = ((actual(this._hass, this._target) || {}).attributes) || {};
      return JSON.stringify([a.media_title, a.media_artist, a.media_content_id]);
    }

    _begin(kind, text, key = null) {
      const st = actual(this._hass, this._target);
      const l = { kind, text, key, base: this._sign(), silent: !st || st.state !== 'playing' };
      if (kind === 'start') l.turn = ++this._turn;
      clearTimeout(this._loadTimer);
      this._loading = l;
      if (kind !== 'move') {
        this._loadTimer = setTimeout(() => {
          if (this._loading !== l) return;
          const now = actual(this._hass, this._target);
          this._end(l);
          if (kind === 'start' && !(now && now.state === 'playing')) this._setAlert({ kind: 'generic', text: 'Głośnik nie zaczął grać. Spróbuj jeszcze raz.' });
        }, kind === 'start' ? 20000 : 6000);
      }
      this._update();
      return l;
    }

    _end(l) {
      if (!l || this._loading !== l) return;
      clearTimeout(this._loadTimer);
      this._loading = null;
      this._update();
    }

    // Has it arrived? (the real state counts, not what we expect)
    _arrived() {
      const l = this._loading;
      if (!l || l.kind === 'move') return;
      const st = actual(this._hass, this._target);
      const playing = !!st && st.state === 'playing';
      const fresh = this._sign() !== l.base;
      const done = l.kind === 'skip' ? fresh : playing && (fresh || l.silent || (l.sentAt && Date.now() - l.sentAt > 4000));
      if (!done) return;
      clearTimeout(this._loadTimer);
      this._loading = null;
    }

    _stale(l) {
      return l.turn !== this._turn;
    }

    // --- render ---

    _render() {
      this.shadowRoot.innerHTML = `
        <style>${STYLE}</style>
        <ha-card>
          <div class="bg"></div>
          <div class="hero">
            <div class="head">
              <div class="art empty"><ha-icon icon="mdi:music-note"></ha-icon></div>
              <div class="meta">
                <div class="title"></div>
                <div class="sub"><span class="artist"></span><span class="album"></span></div>
                <div class="hint"></div>
                <button class="speaker-btn" aria-expanded="false" title="Głośniki"><ha-icon icon="mdi:speaker"></ha-icon><span class="sn"></span><span class="count"></span><ha-icon class="chev" icon="mdi:chevron-down"></ha-icon></button>
              </div>
            </div>
            <div class="icons">
              <button class="ma" title="Otwórz Music Assistant" hidden><ha-icon icon="mdi:music-box-multiple-outline"></ha-icon></button>
              <button class="more" title="Więcej"><ha-icon icon="mdi:dots-vertical"></ha-icon></button>
            </div>
            <div class="deck">
            <div class="progress">
              <div class="bar"><div class="fill"></div><div class="knob"></div></div>
              <span class="times"><span class="pos">0:00</span><span class="dur"></span></span>
            </div>
            <div class="controls">
              <button class="toggle shuffle" title="Losowo"><ha-icon icon="mdi:shuffle-variant"></ha-icon></button>
              <button class="prev" title="Poprzedni"><ha-icon icon="mdi:skip-previous"></ha-icon></button>
              <button class="play" title="Odtwórz / pauza"><ha-icon icon="mdi:play"></ha-icon></button>
              <button class="stop" title="Wyłącz muzykę"><ha-icon icon="mdi:stop"></ha-icon></button>
              <button class="next" title="Następny"><ha-icon icon="mdi:skip-next"></ha-icon></button>
              <button class="toggle repeat" title="Powtarzaj"><ha-icon icon="mdi:repeat"></ha-icon></button>
            </div>
            <div class="volume">
              <button class="mute" title="Wycisz"><ha-icon icon="mdi:volume-high"></ha-icon></button>
              <input class="vol" type="range" min="0" max="1" step="0.01" aria-label="Głośność">
              <span class="pct"></span>
            </div>
            </div>
          </div>
          <div class="speakers"></div>
          <div class="alert-host"></div>
          <div class="browse"${this._config.browse === false ? ' hidden' : ''}>
            <div class="tabbar"><div class="tabs"></div><div class="tab-end"></div></div>
            <div class="pane"></div>
          </div>
        </ha-card>`;
      this._bind();
      this._update();
      this._renderTabs();
      // Wide card: the menu stays level with the tabs whatever the height above or below them.
      if (this._sizes) this._sizes.disconnect();
      if (typeof ResizeObserver !== 'undefined') {
        const $ = (sel) => this.shadowRoot.querySelector(sel);
        this._sizes = new ResizeObserver(() => $('ha-card').style.setProperty('--mh-browse-top', `${$('.browse').offsetTop}px`));
        ['.hero', '.speakers', '.alert-host'].forEach((sel) => this._sizes.observe($(sel)));
      }
    }

    _bind() {
      const $ = (s) => this.shadowRoot.querySelector(s);
      $('.speaker-btn').addEventListener('click', () => {
        const open = !this.hasAttribute('data-speakers');
        this._keepHeight(open || this._tab === 'search');
        this.toggleAttribute('data-speakers', open);
        $('.speaker-btn').setAttribute('aria-expanded', String(open));
        $('.speaker-btn').classList.toggle('open', open);
        $('.chev').setAttribute('icon', open ? 'mdi:chevron-up' : 'mdi:chevron-down');
        this._speakersKey = null;
        this._renderSpeakers();
      });
      const media = (service, data = {}) => {
        if (this._moving) return Promise.resolve(false); // the queue is between two speakers
        this._keep();
        return this._call('media_player', service, data, { entity_id: this._target });
      };
      $('.play').addEventListener('click', () => {
        const st = this._hass.states[this._target];
        if (this._moving) return;
        // Some players take only "play/pause".
        const start = () => media(has(st, F.PAUSE) && !has(st, F.PLAY) ? 'media_play_pause' : 'media_play');
        if (this._loading && this._loading.kind === 'start') return; // being started already
        if (!st || !ACTIVE.includes(st.state)) {
          // Nothing queued: start the first station, if there is one.
          if (this._stations.length && (!st || !st.attributes.media_title)) return this._playStation(0);
          return start();
        }
        if (st.state !== 'playing') return start();
        if (!st.attributes.supported_features || has(st, F.PAUSE)) return media('media_pause');
        return this._turnOff();
      });
      // The new title takes a moment: say what is coming until then.
      const skip = (service, text) => {
        if (this._moving) return;
        const wait = !this._loading || this._loading.kind === 'skip' ? this._begin('skip', text) : null;
        media(service).then((ok) => { if (!ok) this._end(wait); });
      };
      $('.prev').addEventListener('click', () => skip('media_previous_track', 'Poprzedni utwór…'));
      $('.more').addEventListener('click', () => this.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId: this._entity }, bubbles: true, composed: true })));
      $('.next').addEventListener('click', () => skip('media_next_track', 'Następny utwór…'));
      // Stop (not pause): the speaker and the ones grouped with it.
      $('.stop').addEventListener('click', () => this._turnOff());
      $('.ma').addEventListener('click', () => {
        const url = maPanelUrl(this._hass, this._config.ma_url);
        if (!url) return;
        if (/^https?:/.test(url)) window.open(url, '_blank', 'noopener');
        else {
          history.pushState(null, '', url);
          window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
        }
      });
      $('.shuffle').addEventListener('click', () => media('shuffle_set', { shuffle: !nowPlayingInfo(this._hass.states[this._target]).shuffle }));
      $('.repeat').addEventListener('click', () => media('repeat_set', { repeat: nextRepeat(nowPlayingInfo(this._hass.states[this._target]).repeat) }));
      $('.mute').addEventListener('click', () => {
        const st = this._stateObj;
        if (has(st, F.VOLUME_MUTE)) this._call('media_player', 'volume_mute', { is_volume_muted: !st.attributes.is_volume_muted }, { entity_id: this._together() });
        else this._setVolume(0);
      });
      this._bindRange($('.vol'), (v) => this._setVolume(v), $('.pct'));
      this._bindSeek($('.bar'));
    }

    // Using the card holds it on this speaker, also when it is paused and another one plays.
    _keep() {
      if (this._shared) this._picked = this._entity;
    }

    // The speakers that play together now (from the card's point of view: one).
    _together() {
      const st = this._stateObj;
      const members = ((st && st.attributes.group_members) || []).filter((id) => this._hass.states[id]);
      return this._shared && members.length > 1 ? members : [this._entity];
    }

    async _setVolume(v) {
      const members = this._together();
      if (members.length < 2) return this._call('media_player', 'volume_set', { volume_level: v }, { entity_id: this._entity });
      const from = nowPlayingInfo(this._stateObj).volume;
      const done = await Promise.all(groupVolumes(this._hass, members, from, v)
        .map(([id, level]) => this._call('media_player', 'volume_set', { volume_level: level }, { entity_id: id })));
      return done.every(Boolean);
    }

    // The music goes to `entity` and leaves the speaker it was on.
    async _moveTo(entity) {
      if (this._moving) { // after this one
        this._nextMove = entity;
        this._redrawSpeakers();
        return;
      }
      const from = this._target;
      const kind = moveKind(this._hass, from, entity);
      if (kind === 'move') {
        this._moveFrom = this._entity;
        this._moving = entity;
        const l = this._begin('move', `Przenoszę: ${speakerName(this._hass, this._speakers, entity)}…`);
        this._redrawSpeakers();
        const late = new Promise((ok) => setTimeout(() => ok(null), 10000));
        const ok = await Promise.race([this._call('music_assistant', 'transfer_queue', { source_player: from }, { entity_id: entity }), late]);
        // States follow the call by a moment: hold the card there until they do.
        const there = ok !== false && await this._until(() => nowPlayingInfo(actual(this._hass, entity)).active);
        if (ok || there) this._picked = entity;
        else if (ok === null) this._setAlert({ kind: 'generic', text: 'Muzyka nie przeszła na ten głośnik. Spróbuj jeszcze raz.' });
        this._moving = null;
        this._end(l);
        const next = this._nextMove;
        this._nextMove = null;
        this._redrawSpeakers();
        if (next && next !== this._entity) return this._moveTo(next);
        return;
      }
      this._picked = entity;
      this._redrawSpeakers();
      if (kind === 'foreign') this._setAlert({ kind: 'generic', text: 'Tego głośnika nie obsługuje Music Assistant, więc muzyka tam nie przejdzie. Możesz włączyć na nim coś od nowa.' });
    }

    async _joinIn(entity) {
      this._keep();
      const lead = this._target;
      if (!(await this._call('media_player', 'join', { group_members: [entity] }, { entity_id: lead }))) return false;
      const joined = () => ((this._hass.states[lead] || { attributes: {} }).attributes.group_members || []).includes(entity);
      // Speakers of different systems do not group; Music Assistant may skip one without an error.
      if (await this._until(joined, 8000)) return true;
      this._setAlert({ kind: 'generic', text: `${speakerName(this._hass, this._speakers, entity)} nie dołączył. Głośniki różnych systemów (np. Google i Echo) często nie grają razem. Dotknij jego nazwy, a muzyka się tam przeniesie.` });
      return false;
    }

    async _until(test, ms = 5000) {
      const end = Date.now() + ms;
      while (!test() && Date.now() < end) await new Promise((ok) => setTimeout(ok, 150));
      return test();
    }

    _redrawSpeakers() {
      this._speakersKey = null;
      this._update();
    }

    _bindRange(input, commit, label) {
      const show = () => {
        input.style.setProperty('--v', `${input.value * 100}%`);
        if (label) label.textContent = `${Math.round(input.value * 100)}%`;
      };
      holdRange(input, () => { this._speakersKey = null; this._update(); });
      input.addEventListener('pointerdown', (e) => e.stopPropagation());
      input.addEventListener('click', (e) => e.stopPropagation());
      input.addEventListener('input', show);
      input.addEventListener('change', () => {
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
      this._arrived();
      const coming = this._loading;
      const entity = this._entity;
      const self = this._hass.states[entity];
      const lead = this._hass.states[this._target] || self;
      const np = nowPlayingInfo(lead);
      this.toggleAttribute('data-playing', np.playing);
      const idle = !!self && self.state !== 'unavailable' && !np.active && !coming;
      this.toggleAttribute('data-idle', idle);

      $('.title').innerHTML = idle ? '' : `<span class="eq"><i></i><i></i><i></i></span>${escapeHtml(coming ? coming.text : np.title)}`;
      $('.artist').textContent = coming ? '' : np.artist;
      $('.album').textContent = coming ? '' : np.album;
      $('.hint').textContent = !self ? 'Głośnik niedostępny'
        : self.state === 'unavailable' ? 'Głośnik niedostępny'
          : this._strayText();
      const art = $('.art');
      if (art.dataset.pic !== String(np.picture)) {
        art.dataset.pic = String(np.picture);
        art.style.cssText = bgCss(np.picture);
        art.classList.toggle('empty', !np.picture);
        art.querySelector('ha-icon').style.display = np.picture ? 'none' : '';
        $('.bg').style.cssText = np.picture ? bgCss(np.picture) : 'display:none';
        this.toggleAttribute('data-noart', !np.picture);
      }
      // No cover: a radio for live streams, a note otherwise.
      const live = np.active && !mediaProgress(lead).duration;
      art.querySelector('ha-icon').setAttribute('icon', live ? 'mdi:radio' : np.active ? 'mdi:music-note' : 'mdi:music-note-eighth');

      // Speaker button: name, and how many play together.
      const members = ((self && self.attributes.group_members) || []).filter((m) => this._hass.states[m]);
      $('.sn').textContent = speakerName(this._hass, this._speakers, this._moving || entity);
      $('.count').textContent = members.length > 1 ? `+${members.length - 1}` : '';
      $('.speaker-btn').style.display = this._speakers.length > 1 || members.length > 1 ? '' : 'none';

      // Controls follow what the player can do; unknown features (0) show everything.
      const feats = lead && lead.attributes.supported_features;
      const can = (bit) => !feats || has(lead, bit);
      $('.prev').hidden = !can(F.PREVIOUS);
      $('.next').hidden = !can(F.NEXT);
      // A player without pause already stops from the big button: no second stop next to it.
      $('.stop').hidden = !can(F.STOP) || (!!feats && !has(lead, F.PAUSE) && np.playing);
      $('.ma').hidden = !maPanelUrl(this._hass, this._config.ma_url);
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
      if (!vol._held) {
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

    // Other music still playing elsewhere (started by voice or in another app).
    _strays() {
      return this._shared ? stopTargets(this._hass, this._target, this._speakers) : [];
    }

    _strayText() {
      const names = this._moving ? [] : this._strays().map((id) => speakerName(this._hass, this._speakers, id));
      return names.length ? `Co innego gra: ${names.join(', ')}` : '';
    }

    _tick() {
      if (!this._hass || !this._config) return;
      const root = this.shadowRoot;
      const bar = root.querySelector('.bar');
      if (!bar || this._seeking != null) return;
      if (this._loading) { this._arrived(); if (!this._loading) { this._update(); return; } }
      const lead = this._hass.states[this._target];
      const np = nowPlayingInfo(lead);
      // Something else is about to play: its bar starts from zero.
      const p = this._loading && this._loading.kind !== 'move' ? { position: 0, duration: 0, pct: 0 } : mediaProgress(lead);
      const progress = root.querySelector('.progress');
      progress.classList.toggle('is-live', np.active && !this._loading && !p.duration);
      progress.style.display = '';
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
      const shared = this._shared;
      const strays = this._strays();
      const rows = this._speakers.map((s) => {
        const st = hass.states[s.entity];
        const np = nowPlayingInfo(st);
        const joined = s.entity !== current && (curMembers.includes(s.entity) || ((st && st.attributes.group_members) || []).includes(current));
        return {
          entity: s.entity,
          name: speakerName(hass, this._speakers, s.entity),
          icon: s.icon || 'mdi:speaker',
          state: st ? st.state : 'unavailable',
          stray: strays.includes(s.entity),
          leads: shared && s.entity === current && curMembers.length > 1,
          sub: !st || st.state === 'unavailable' ? 'Niedostępny'
            : shared ? (this._moving === s.entity || this._nextMove === s.entity ? 'Przenoszę muzykę…'
              : s.entity === current || joined ? (nowPlayingInfo(hass.states[this._target]).playing ? 'Gra' : nowPlayingInfo(hass.states[this._target]).active ? 'Pauza' : 'Wybrany')
                : strays.includes(s.entity) ? `Gra co innego: ${np.title}` : '')
            : np.active ? `${np.playing ? 'Gra' : 'Pauza'} · ${np.title}${np.artist ? ' – ' + np.artist : ''}`
              : st.state === 'off' ? 'Wyłączony' : 'Wolny',
          volume: np.volume,
          current: s.entity === current,
          playing: shared ? np.playing && (s.entity === current || joined) : np.playing,
          joined,
          busy: this._linking.has(s.entity),
          canGroup: canGroupCur && has(st, F.GROUPING) && s.entity !== current,
        };
      });
      const key = JSON.stringify(rows.map(({ volume, ...r }) => r));
      if (key === this._speakersKey) {
        rows.forEach((r) => {
          const input = host.querySelector(`.sp[data-entity="${CSS.escape(r.entity)}"] input`);
          if (input && !input._held) {
            input.value = String(r.volume);
            input.style.setProperty('--v', `${r.volume * 100}%`);
            input.nextElementSibling.textContent = `${Math.round(r.volume * 100)}%`;
          }
        });
        return;
      }
      this._speakersKey = key;
      const many = rows.length > 1;
      // In place: a slider being moved or a button being pressed stays the same element.
      paint(host, (shared && many ? '<div class="how">Dotknij nazwy głośnika, żeby przenieść tam muzykę. „Dołącz” gra na kilku naraz.</div>' : '') + rows.map((r) => `
        <div class="sp ${r.current || (shared && r.joined) ? 'current' : ''} ${r.playing ? 'playing' : ''} ${r.state === 'unavailable' ? 'unavailable' : ''}"
             data-entity="${escapeHtml(r.entity)}">
          <div class="ic"><ha-icon icon="${escapeHtml(r.icon)}"></ha-icon></div>
          <button class="nm" aria-pressed="${r.current}"><b>${escapeHtml(r.name)}</b><small>${escapeHtml(r.sub)}</small></button>
          ${r.stray ? '<button class="off" title="Wyłącz tę drugą muzykę"><ha-icon icon="mdi:stop"></ha-icon>Wyłącz</button>' : r.current && !r.leads ? '<button hidden></button>' : r.leads
    ? `<button class="link on ${r.busy ? 'busy' : ''}" aria-pressed="true" title="Przestań grać tutaj"><ha-icon icon="mdi:link-variant"></ha-icon>Razem</button>` : `<button class="link ${r.joined ? 'on' : ''} ${r.busy ? 'busy' : ''}" ${r.canGroup ? '' : 'disabled title="Grupowanie niedostępne"'}
              aria-pressed="${r.joined}" title="${r.joined ? 'Odłącz od grupy' : 'Graj razem'}">
              <ha-icon icon="${r.joined ? 'mdi:link-variant' : 'mdi:plus'}"></ha-icon>${r.joined ? 'Razem' : 'Dołącz'}</button>`}
          <div class="vol"><input type="range" min="0" max="1" step="0.01" value="${r.volume}" style="--v:${r.volume * 100}%" aria-label="Głośność ${escapeHtml(r.name)}"><span>${Math.round(r.volume * 100)}%</span></div>
        </div>`).join(''));
      host.querySelectorAll('.sp').forEach((el) => {
        const entity = el.dataset.entity;
        const row = rows.find((x) => x.entity === entity);
        const pick = () => {
          if (shared) {
            // A speaker that already plays this music has nothing to take over.
            if (!row.current && !row.joined) this._moveTo(entity);
            return;
          }
          this._picked = entity;
          this._speakersKey = null;
          this._update();
        };
        on(el.querySelector('.nm'), 'click', pick);
        on(el.querySelector('.ic'), 'click', pick);
        const input = el.querySelector('input');
        if (!input._range) this._bindRange(input, (v) => this._call('media_player', 'volume_set', { volume_level: v }, { entity_id: entity }), input.nextElementSibling);
        const off = el.querySelector('.off');
        if (off) on(off, 'click', (e) => { e.stopPropagation(); this._call('media_player', 'media_stop', {}, { entity_id: entity }); });
        const link = el.querySelector('.link');
        if (link) {
          on(link, 'click', async (e) => {
            e.stopPropagation();
            if (this._linking.has(entity)) return;
            this._linking.add(entity);
            this._renderSpeakers();
            if (row.joined || row.leads) await this._call('media_player', 'unjoin', {}, { entity_id: entity });
            else if (shared) await this._joinIn(entity);
            else await this._call('media_player', 'join', { group_members: [entity] }, { entity_id: this._target });
            this._linking.delete(entity);
            this._speakersKey = null;
            this._renderSpeakers();
          });
        }
      });
    }

    _renderTabs() {
      const host = this.shadowRoot.querySelector('.tabs');
      if (!host) return;
      const tabs = visibleTabs(this._config, { stations: this._stations.length, ma: !!this._ma });
      const browse = this.shadowRoot.querySelector('.browse');
      browse.style.display = tabs.length && this._config.browse !== false ? '' : 'none';
      this.toggleAttribute('data-browse', !!tabs.length && this._config.browse !== false);
      if (!tabs.includes(this._tab)) this._tab = tabs[0] || null;
      const bar = this.shadowRoot.querySelector('.tabbar');
      bar.style.display = tabs.length > 1 ? '' : 'none';
      // Search is a round button on the right; the other tabs scroll next to it.
      const btn = (t) => (t === 'search'
        ? `<button class="tab icon ${t === this._tab ? 'on' : ''}" data-tab="${t}" title="${TABS[t].label}" aria-label="${TABS[t].label}" aria-pressed="${t === this._tab}"><ha-icon icon="${TABS[t].icon}"></ha-icon></button>`
        : `<button class="tab ${t === this._tab ? 'on' : ''}" data-tab="${t}" title="${TABS[t].label}" aria-label="${TABS[t].label}" aria-pressed="${t === this._tab}"><ha-icon icon="${TABS[t].icon}"></ha-icon><span class="tl">${TABS[t].label}</span></button>`);
      host.innerHTML = tabs.filter((t) => t !== 'search').map(btn).join('');
      bar.querySelector('.tab-end').innerHTML = tabs.includes('search') ? btn('search') : '';
      bar.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
        this._tab = b.dataset.tab;
        this._keepHeight(this._tab === 'search' || this.hasAttribute('data-speakers'));
        bar.querySelectorAll('.tab').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
        this._renderPane();
        // Inside the tap, so that a phone opens its keyboard.
        if (this._tab === 'search') this.shadowRoot.querySelector('.search input').focus();
      }));
      this._renderPane();
    }

    async _load(tab) {
      if (this._lists[tab] && !this._lists[tab].error) return;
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
      else if (list.error) pane.innerHTML = '<div class="msg">Nie udało się pobrać biblioteki Music Assistant.<br><button class="tab again">Spróbuj ponownie</button></div>';
      else if (!list.items.length) pane.innerHTML = '<div class="msg">Pusto – nic tu jeszcze nie ma.</div>';
      else {
        pane.innerHTML = tab === 'tracks' ? this._rowsHtml(list.items) : this._tilesHtml(list.items);
        this._bindItems(pane, list.items);
      }
      const again = pane.querySelector('.again');
      if (again) again.addEventListener('click', () => this._load(tab));
      this._markActive();
    }

    _skeleton() {
      return `<div class="grid">${'<div class="tile skeleton"><div class="cover"></div><div class="tn"></div></div>'.repeat(4)}</div>`;
    }

    _renderRadio(pane) {
      const ma = this._ma && this._config.ma_radio !== false;
      if (ma && !this._lists.radio) this._load('radio');
      const fromMa = (ma && this._lists.radio && this._lists.radio.items) || [];
      const stationTiles = this._stations.map((s, i) => `
        <button class="tile station" data-station="${i}" title="${escapeHtml(s.name)}">
          <div class="cover ${s.image || s.colors ? '' : 'plain'}" style="${s.image ? bgImage(safeImageUrl(s.image)) : s.colors ? `background:${escapeHtml(s.colors[0])}` : ''}">
            ${s.image ? '' : `<ha-icon icon="${escapeHtml(s.icon)}"></ha-icon>`}
          </div>
          <div class="txt"><div class="tn">${escapeHtml(s.name)}</div></div>
          <span class="badge"><ha-icon icon="mdi:play"></ha-icon></span>
        </button>`).join('');
      // One row: own stations first, then the ones from Music Assistant.
      let html = stationTiles || fromMa.length ? `<div class="grid">${stationTiles}${this._tilesHtml(fromMa, 0, false)}</div>` : '';
      if (!html) html = this._lists.radio && this._lists.radio.loading ? this._skeleton() : '<div class="msg">Dodaj stacje w konfiguracji karty (`stations`).</div>';
      pane.innerHTML = html;
      pane.querySelectorAll('.station').forEach((b) => b.addEventListener('click', () => this._playStation(Number(b.dataset.station))));
      this._bindItems(pane, fromMa);
      this._markActive();
    }

    _tilesHtml(items, offset = 0, wrap = true) {
      const tiles = items.map((it, i) => `
        <button class="tile ${it.type === 'artist' ? 'round' : ''}" data-item="${i + offset}" data-uri="${escapeHtml(it.uri || '')}" title="${escapeHtml(it.name)}">
          <div class="cover" style="${bgImage(safeImageUrl(it.image))}">
            ${it.image ? '' : `<ha-icon icon="${{ playlist: 'mdi:playlist-music', album: 'mdi:album', artist: 'mdi:account-music', radio: 'mdi:radio', track: 'mdi:music-note' }[it.type] || 'mdi:music'}"></ha-icon>`}
          </div>
          <div class="txt"><div class="tn">${escapeHtml(it.name)}</div>${it.subtitle ? `<div class="ts">${escapeHtml(it.subtitle)}</div>` : ''}</div>
          <span class="badge"><ha-icon icon="mdi:equalizer"></ha-icon></span>
        </button>`).join('');
      return wrap ? `<div class="grid">${tiles}</div>` : tiles;
    }

    _rowsHtml(items, offset = 0) {
      return `<div class="rows">${items.map((it, i) => `
        <button class="row" data-item="${i + offset}" data-uri="${escapeHtml(it.uri || '')}">
          <div class="rc" style="${bgImage(safeImageUrl(it.image))}">${it.image ? '' : '<ha-icon icon="mdi:music-note"></ha-icon>'}</div>
          <div class="rm"><b>${escapeHtml(it.name)}</b>${it.subtitle ? `<small>${escapeHtml(it.subtitle)}</small>` : ''}</div>
          <ha-icon icon="mdi:play-circle-outline"></ha-icon>
        </button>`).join('')}</div>`;
    }

    _bindItems(root, items) {
      root.querySelectorAll('[data-item]').forEach((b) => b.addEventListener('click', () => {
        const item = items[Number(b.dataset.item)];
        if (!item) return;
        this._playItem(item);
      }));
    }

    async _playItem(item) {
      const l = this._begin('start', `Włączam: ${item.name}…`, `i${item.uri}`);
      if (this._moving) await this._until(() => !this._moving, 15000);
      await this._stopOthers();
      if (this._stale(l)) return;
      const [d, s, data, target] = playItemCall(item, this._target);
      if (await this._call(d, s, data, target)) l.sentAt = Date.now();
      else this._end(l);
    }

    // Highlight the station that is on air.
    _markActive() {
      const coming = this._loading && this._loading.key;
      const idx = coming ? -1 : activeStationIndex(this._stations, this._hass.states[this._target]);
      this.shadowRoot.querySelectorAll('.station, [data-item]').forEach((b) => {
        b.classList.toggle('starting', !!coming && coming === (b.dataset.station !== undefined ? `s${b.dataset.station}` : `i${b.dataset.uri}`));
      });
      this.shadowRoot.querySelectorAll('.station').forEach((b) => {
        const on = Number(b.dataset.station) === idx;
        b.classList.toggle('on', on);
        const icon = b.querySelector('.badge ha-icon');
        if (icon) icon.setAttribute('icon', on && nowPlayingInfo(this._hass.states[this._target]).playing ? 'mdi:equalizer' : 'mdi:play');
      });
    }

    // Music off. Music Assistant's stop keeps the queue, so the track stays there as if paused:
    // clearing the queue ends it and the card goes back to its idle look.
    async _turnOff() {
      const turn = ++this._turn;
      this._end(this._loading && this._loading.kind !== 'move' ? this._loading : null);
      if (this._moving) await this._until(() => !this._moving, 15000);
      this._picked = this._shared ? this._entity : this._picked;
      const id = this._target;
      const clears = has(this._hass.states[id], F.CLEAR_PLAYLIST);
      const sent = this._call('media_player', 'media_stop', {}, { entity_id: id });
      // Silence at once on the card too; the queue is gone a moment later.
      const undo = clears ? expect(this._hass, this, id, {
        state: { value: 'idle', ok: (s) => !ACTIVE.includes(s), ms: 10000 },
        media_title: { value: undefined, ok: (v, now, base) => v !== base.attributes.media_title, ms: 10000 },
      }) : () => {};
      if (!(await sent)) return undo();
      if (!clears || turn !== this._turn) return; // something new is starting: its queue must stay
      try {
        await this._hass.callService('media_player', 'clear_playlist', {}, { entity_id: id }, false);
      } catch (err) {
        console.warn('media-hub-card: clear_playlist failed', err); // stopped already, the queue just stays
        undo();
      }
    }

    // One thing at a time: stop the other speakers (and `stop_also` players) that play
    // something else, so a station here does not run next to Spotify there.
    async _stopOthers() {
      if (!this._shared) return;
      this._keep();
      const ids = stopTargets(this._hass, this._target, this._speakers, this._config.stop_also);
      // A speaker that does not answer must not keep the music from starting.
      const late = new Promise((ok) => setTimeout(ok, 4000));
      await Promise.race([late, Promise.all(ids.map((id) => this._call('media_player', 'media_stop', {}, { entity_id: id })))]);
    }

    async _playStation(i) {
      const station = this._stations[i];
      if (!station) return false;
      const l = this._begin('start', `Włączam: ${station.name}…`, `s${i}`);
      if (this._moving) await this._until(() => !this._moving, 15000);
      await this._stopOthers();
      if (this._stale(l)) return false; // another station, or stop, was tapped since
      const target = this._target;
      let calls;
      if (station.kind === 'search') {
        // Music Assistant finds the station by name (TuneIn, Radio Browser…) and plays it here.
        try {
          const uri = await maRadioUri(this._hass, this._ma, station.query);
          if (this._stale(l)) return false;
          if (!uri) throw new Error(`Music Assistant nie znalazł stacji „${station.query}”`);
          calls = [['music_assistant', 'play_media', { media_id: uri, media_type: 'radio', enqueue: 'replace' }, { entity_id: target }]];
        } catch (err) {
          if (this._stale(l)) return false;
          this._end(l);
          this._setAlert({ kind: 'generic', text: (err && err.message) || String(err), retry: () => this._playStation(i) });
          return false;
        }
      } else calls = stationCalls(station, target);
      for (const [d, s, data, to] of calls) {
        if (this._stale(l)) return false;
        if (!(await this._call(d, s, data, to))) { this._end(l); return false; }
      }
      l.sentAt = Date.now();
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
      if (s.query.length < 2) { host.innerHTML = '<div class="msg tip">Wpisz co najmniej 2 znaki.</div>'; return; }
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
        // A message goes away when the same thing works or other music starts, not by any success.
        if (this._alertFor && (this._alertFor === service || ['play_media', 'media_play'].includes(service))) this._setAlert(null);
        return true;
      } catch (err) {
        console.warn(`media-hub-card: ${domain}.${service} failed`, err);
        this._setAlert({ ...friendlyError(err), retry: () => this._call(domain, service, data, target) });
        this._alertFor = service;
        return false;
      }
    }

    _setAlert(alert) {
      const host = this.shadowRoot.querySelector('.alert-host');
      if (!host) return;
      this._alertFor = alert ? 'message' : null;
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
