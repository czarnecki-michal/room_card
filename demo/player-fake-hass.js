// Fake Home Assistant for demo/player.html: four Music Assistant speakers, a library and search.
window.__calls = [];

const cover = (a, b, shape = 'circle') =>
  'data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>` +
    `<rect width="100" height="100" fill="url(#g)"/>` +
    (shape === 'circle' ? `<circle cx="66" cy="36" r="20" fill="rgba(255,255,255,.22)"/><circle cx="30" cy="74" r="12" fill="rgba(0,0,0,.15)"/>`
      : `<path d="M0 70 L35 40 L60 62 L80 45 L100 60 L100 100 L0 100Z" fill="rgba(0,0,0,.2)"/>`) + `</svg>`);

const scene = 'data:image/svg+xml,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1">` +
  `<stop offset="0" stop-color="#3b2a6b"/><stop offset=".55" stop-color="#e2557a"/><stop offset="1" stop-color="#ffb36b"/></linearGradient></defs>` +
  `<rect width="100" height="100" fill="url(#s)"/><circle cx="62" cy="58" r="12" fill="#ffd9a0" opacity=".9"/>` +
  `<path d="M0 78 L22 48 L34 62 L50 36 L68 64 L80 52 L100 74 L100 100 L0 100Z" fill="#2a1f45"/>` +
  `<path d="M50 36 L44 46 L50 44 L56 47Z M22 48 L18 54 L23 53Z" fill="#f3e8ff" opacity=".85"/>` +
  `<path d="M0 88 L30 72 L55 84 L78 70 L100 82 L100 100 L0 100Z" fill="#160f28"/></svg>`);

const item = (media_type, i, name, image, extra = {}) => ({ media_type, uri: `library://${media_type}/${i}`, name, image, ...extra });
const LIB = {
  playlist: [
    ['Poranna kawa', cover('#f6a85b', '#c2410c')], ['Deep Focus', cover('#38bdf8', '#1e3a8a', 'hill')],
    ['Sobotnie sprzątanie', cover('#f472b6', '#7c3aed')], ['Lo-fi wieczór', null], ['Polskie klasyki', cover('#facc15', '#b91c1c', 'hill')],
    ['Jazz na kolację', cover('#34d399', '#065f46')], ['Dla Oliwki', cover('#fda4af', '#9333ea')],
  ].map(([n, img], i) => item('playlist', i + 1, n, img, { owner: 'Michał' })),
  album: [
    ['Viva la Vida', 'Coldplay', cover('#a78bfa', '#be185d')], ['Random Access Memories', 'Daft Punk', cover('#fde68a', '#78350f', 'hill')],
    ['Kind of Blue', 'Miles Davis', cover('#60a5fa', '#0c4a6e')], ['Lato', 'Dawid Podsiadło', cover('#fb923c', '#7f1d1d', 'hill')],
    ['Currents', 'Tame Impala', cover('#f0abfc', '#4338ca')], ['Abbey Road', 'The Beatles', cover('#86efac', '#14532d', 'hill')],
  ].map(([n, a, img], i) => item('album', i + 1, n, img, { artists: [{ name: a }] })),
  artist: [
    ['Coldplay', cover('#a78bfa', '#312e81')], ['Daft Punk', cover('#fde68a', '#78350f')], ['Dawid Podsiadło', cover('#fb923c', '#7f1d1d')],
    ['Miles Davis', cover('#60a5fa', '#0c4a6e')], ['Tame Impala', cover('#f0abfc', '#4338ca')],
  ].map(([n, img], i) => item('artist', i + 1, n, img)),
  track: [
    ['Strawberry Swing', 'Coldplay', cover('#a78bfa', '#be185d')], ['Get Lucky', 'Daft Punk', cover('#fde68a', '#78350f', 'hill')],
    ['So What', 'Miles Davis', cover('#60a5fa', '#0c4a6e')], ['Małomiasteczkowy', 'Dawid Podsiadło', cover('#fb923c', '#7f1d1d', 'hill')],
  ].map(([n, a, img], i) => item('track', i + 1, n, img, { artists: [{ name: a }] })),
  radio: [
    ['Radio Paradise', cover('#22d3ee', '#155e75')], ['FIP', cover('#f43f5e', '#4c0519', 'hill')],
  ].map(([n, img], i) => item('radio', i + 1, n, img)),
};

const ALL_F = 1 | 2 | 4 | 8 | 16 | 32 | 512 | 4096 | 8192 | 16384 | 32768 | 262144 | 524288 | 128 | 256;
const player = (id, name, extra = {}) => ({
  entity_id: id, state: 'idle',
  attributes: { friendly_name: name, supported_features: ALL_F, volume_level: 0.4, group_members: [id], ...extra },
});

const now = () => new Date().toISOString();
let states = {
  'media_player.salon': { ...player('media_player.salon', 'Głośnik salon', {
    volume_level: 0.42, group_members: ['media_player.salon', 'media_player.kuchnia'],
    media_title: 'Strawberry Swing', media_artist: 'Coldplay', media_album_name: 'Viva la Vida',
    entity_picture: scene, media_duration: 249, media_position: 83, media_position_updated_at: now(),
    shuffle: false, repeat: 'all',
  }), state: 'playing' },
  'media_player.kuchnia': player('media_player.kuchnia', 'Kuchnia', { volume_level: 0.3, group_members: ['media_player.salon', 'media_player.kuchnia'] }),
  'media_player.sypialnia': player('media_player.sypialnia', 'Sypialnia', { volume_level: 0.18 }),
  'media_player.oliwka': { ...player('media_player.oliwka', 'Pokój Oliwki'), state: 'off' },
};
// Grouped followers mirror the leader.
const mirror = () => {
  for (const s of Object.values(states)) {
    const m = s.attributes.group_members || [];
    if (m.length > 1 && m[0] !== s.entity_id && states[m[0]]) {
      const L = states[m[0]];
      const { media_title, media_artist, media_album_name, entity_picture, media_duration, media_position, media_position_updated_at } = L.attributes;
      states[s.entity_id] = { ...s, state: L.state, attributes: { ...s.attributes, media_title, media_artist, media_album_name, entity_picture, media_duration, media_position, media_position_updated_at } };
    }
  }
};
// ?stray=1: another speaker plays something else.
if (new URLSearchParams(location.search).get('stray')) {
  states['media_player.sypialnia'] = { ...states['media_player.sypialnia'], state: 'playing',
    attributes: { ...states['media_player.sypialnia'].attributes, media_title: 'Poranek Radia TOK FM', media_artist: 'TOK FM' } };
}
mirror();

const STATIONS = {
  'https://radiostream.pl/tuba10-1.mp3': ['TOK FM', 'Poranek Radia TOK FM'],
  'https://example.com/rmfclassic': ['RMF Classic', 'Muzyka filmowa'],
  'https://example.com/357': ['Radio 357', 'Lista Przebojów'],
  'https://example.com/ns': ['Radio Nowy Świat', 'Audycja poranna'],
};

function set(id, patch, attrs = {}) {
  states = { ...states, [id]: { ...states[id], ...patch, attributes: { ...states[id].attributes, ...attrs } } };
}

function publish() {
  mirror();
  document.querySelectorAll('media-hub-card').forEach((c) => (c.hass = makeHass()));
}

const LAG = Number(new URLSearchParams(location.search).get('lag')) || 0;

function makeHass() {
  return {
    states,
    async callWS(msg) {
      await new Promise((r) => setTimeout(r, 250));
      if (msg.type === 'config_entries/get') return [{ entry_id: 'ma1', state: 'loaded' }];
      if (msg.type === 'call_service' && msg.service === 'get_library') {
        return { response: { items: (LIB[msg.service_data.media_type] || []).slice(0, msg.service_data.limit) } };
      }
      if (msg.type === 'call_service' && msg.service === 'search') {
        if (LAG) await new Promise((r) => setTimeout(r, LAG));
        const q = msg.service_data.name.toLowerCase();
        const hit = (x) => x.name.toLowerCase().includes(q) || (x.artists || []).some((a) => a.name.toLowerCase().includes(q));
        return { response: { tracks: LIB.track.filter(hit), albums: LIB.album.filter(hit), artists: LIB.artist.filter(hit),
          playlists: LIB.playlist.filter(hit), radio: LIB.radio.filter(hit) } };
      }
      throw new Error('unknown ws ' + msg.type);
    },
    async callService(domain, service, data = {}, target = {}) {
      window.__calls.push([domain, service, data, target]);
      if (LAG) await new Promise((r) => setTimeout(r, LAG)); // ?lag=1500: a slow speaker
      const id = target.entity_id || data.entity_id;
      const s = states[id];
      const start = (attrs) => set(id, { state: 'playing' }, { media_position: 0, media_position_updated_at: now(), ...attrs });
      if (domain === 'script') {
        set('media_player.salon', { state: 'playing' }, { media_title: 'Radio Szczecin', media_artist: 'Na żywo', media_album_name: '',
          entity_picture: null, media_duration: undefined, media_content_id: 'http://stream.radioszczecin.pl' });
      } else if (domain === 'media_player' && service === 'play_media') {
        const [name, show] = STATIONS[data.media_content_id] || ['Strumień', ''];
        start({ media_title: show, media_artist: name, media_album_name: '', entity_picture: null, media_duration: undefined,
          media_content_id: data.media_content_id });
      } else if (domain === 'music_assistant' && service === 'play_media') {
        const it = Object.values(LIB).flat().find((x) => x.uri === data.media_id);
        start({ media_title: it.media_type === 'track' ? it.name : `${it.name} – utwór 1`, media_artist: (it.artists && it.artists[0].name) || 'Music Assistant',
          media_album_name: it.media_type === 'album' ? it.name : '', entity_picture: it.image, media_duration: it.media_type === 'radio' ? undefined : 214,
          media_content_id: it.uri });
      } else if (service === 'media_play_pause' || service === 'media_play' || service === 'media_pause') {
        const p = s.state === 'playing' && service !== 'media_play';
        const pos = Number(s.attributes.media_position || 0) + (s.state === 'playing' ? (Date.now() - new Date(s.attributes.media_position_updated_at)) / 1000 : 0);
        set(id, { state: p ? 'paused' : 'playing' }, { media_position: pos, media_position_updated_at: now() });
      } else if (service === 'transfer_queue') {
        const from = states[data.source_player];
        const { group_members, volume_level, friendly_name, supported_features, ...music } = from.attributes;
        await new Promise((ok) => setTimeout(ok, 300));
        set(id, { state: from.state }, music);
        const empty = Object.fromEntries(Object.keys(music).map((k) => [k, undefined]));
        for (const m of group_members) set(m, { state: 'idle' }, { ...empty, group_members: [m] });
      } else if (service === 'media_stop') set(id, { state: 'paused' });
      else if (service === 'clear_playlist') set(id, { state: 'idle' }, { media_title: undefined, media_artist: undefined, entity_picture: undefined });
      else if (service === 'media_seek') set(id, {}, { media_position: data.seek_position, media_position_updated_at: now() });
      else if (service === 'media_next_track' || service === 'media_previous_track') {
        const t = LIB.track[Math.floor(Math.random() * LIB.track.length)];
        start({ media_title: t.name, media_artist: t.artists[0].name, entity_picture: t.image, media_duration: 200 });
      } else if (service === 'volume_set') set(id, {}, { volume_level: data.volume_level, is_volume_muted: false });
      else if (service === 'volume_mute') set(id, {}, { is_volume_muted: data.is_volume_muted });
      else if (service === 'shuffle_set') set(id, {}, { shuffle: data.shuffle });
      else if (service === 'repeat_set') set(id, {}, { repeat: data.repeat });
      else if (service === 'join') {
        const members = [...new Set([...(s.attributes.group_members || [id]), ...data.group_members])];
        members.forEach((m) => set(m, states[m].state === 'off' ? { state: 'idle' } : {}, { group_members: members }));
      } else if (service === 'unjoin') {
        const leader = Object.values(states).find((o) => o.entity_id !== id && (o.attributes.group_members || []).includes(id));
        set(id, { state: 'idle' }, { group_members: [id], media_title: undefined, entity_picture: undefined });
        if (leader) leader.attributes.group_members.filter((m) => m !== id).forEach((m) =>
          set(m, {}, { group_members: leader.attributes.group_members.filter((x) => x !== id) }));
      }
      publish();
    },
  };
}

window.fakeHass = makeHass;
