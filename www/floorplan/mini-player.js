// Mini player rows: what is playing (or paused) on the card's speakers, one row per group.
import { safeImageUrl } from './image-url.js';

export function miniPlayerRows(hass, entityConfs) {
  const confs = entityConfs.filter((c) => String(c.entity).startsWith('media_player.') && hass.states[c.entity]);
  const onCard = new Set(confs.map((c) => c.entity));
  const nameOf = (id) => {
    const conf = confs.find((c) => c.entity === id);
    const st = hass.states[id];
    return (conf && conf.name) || (st && st.attributes.friendly_name) || id;
  };
  const rows = [];
  for (const c of confs) {
    const st = hass.states[c.entity];
    if (st.state !== 'playing' && st.state !== 'paused') continue;
    const members = st.attributes.group_members || [];
    const leader = members.length > 1 ? members[0] : c.entity;
    if (leader !== c.entity && onCard.has(leader)) continue; // shown in the leader's row
    const a = st.attributes;
    rows.push({
      entity: c.entity,
      title: a.media_title || 'Bez tytułu',
      artist: a.media_artist || '',
      picture: safeImageUrl(a.entity_picture, st),
      playing: st.state === 'playing',
      speakers: (members.length > 1 ? members.filter((m) => onCard.has(m)) : [c.entity]).map(nameOf),
    });
  }
  return rows;
}
