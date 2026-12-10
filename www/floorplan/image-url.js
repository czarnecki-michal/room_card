// Pictures from other servers (Music Assistant covers) must not make the browser reach into the
// home network from a page opened over the internet: Chrome / Edge then ask the user for
// "access to other devices on your local network". Such pictures go through Home Assistant's own
// media player proxy where there is one, otherwise they are left out (an icon shows instead).

export function isLocalHost(host) {
  const h = String(host || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.lan') || h.endsWith('.home') || h.endsWith('.internal')) return true;
  const m = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31) || (a === 169 && b === 254)
      || (a === 100 && b >= 64 && b <= 127);
  }
  if (h.includes(':')) return h === '::1' || /^f[cd]/.test(h) || h.startsWith('fe80');
  return !h.includes('.'); // single-label names (homeassistant, nas) only resolve at home
}

// url: a picture URL; player: the media_player state it belongs to (for the proxy), if any.
export function safeImageUrl(url, player = null, loc = typeof location !== 'undefined' ? location : null) {
  if (!url) return null;
  if (!loc) return url;
  let u;
  try {
    u = new URL(url, loc.href);
  } catch (e) {
    return null;
  }
  if (u.protocol === 'data:' || u.protocol === 'blob:' || u.origin === loc.origin) return url;
  const reachesHome = isLocalHost(u.hostname) && !isLocalHost(loc.hostname);
  const mixed = loc.protocol === 'https:' && u.protocol === 'http:';
  if (!reachesHome && !mixed) return url;
  const token = player && player.attributes && player.attributes.access_token;
  if (player && player.entity_id && token) {
    // Home Assistant fetches the picture itself and serves it from its own address.
    return `/api/media_player_proxy/${player.entity_id}?token=${encodeURIComponent(token)}&cache=${encodeURIComponent(url.slice(-24))}`;
  }
  return null;
}
