// One source for everything: the Sweet Home 3D file (.sh3d) in Home Assistant's www folder.
// The 2D plan is computed from it in the browser (and cached), the 3D twin reads the same bytes.
import { sh3dToPlan } from './sh3d.js';

// Bump when the plan format computed from a .sh3d changes: cached plans are recomputed.
const PLAN_CACHE_VERSION = 1;

// Turns what a user types into a URL Home Assistant serves. Files in the "www" folder of the
// config directory are served under /local/. The File editor add-on shows the config directory
// as "homeassistant/" (on other installs it is "config/"), so all of these work:
//   homeassistant/www/flat.sh3d, /config/www/flat.sh3d, www/flat.sh3d, flat.sh3d, /local/flat.sh3d
export function modelUrl(path) {
  let p = String(path || '').trim().replace(/\\/g, '/');
  if (!p) return null;
  if (/^(https?:|blob:|data:)/i.test(p)) return p;
  p = p.replace(/^\/+/, '').replace(/^(homeassistant|config)\//i, '');
  if (/^(local|hacsfiles|api)\//i.test(p)) return `/${p}`;
  if (/^www\//i.test(p)) return `/local/${p.slice(4)}`;
  return `/local/${p}`;
}

// The model path of a config: `model`, or the older `twin` key.
export function configModel(config) {
  return (config && (config.model || config.twin)) || null;
}

// Room names: the card's own names (room_names, set in the editor) win over names kept in an
// older plan_data, which win over the names in the Sweet Home file.
export function withRoomNames(plan, config) {
  const own = (config && config.room_names) || {};
  const legacy = new Map(((config && config.plan_data && config.plan_data.rooms) || []).map((r) => [r.id, r.name]));
  return {
    ...plan,
    rooms: plan.rooms.map((r) => {
      const name = own[r.id] !== undefined ? own[r.id] : legacy.has(r.id) && legacy.get(r.id) ? legacy.get(r.id) : r.name;
      return { ...r, name: name || null };
    }),
  };
}

// Cheap fingerprint of the file (FNV-1a over 32-bit words): tells whether the cached plan is current.
export function fingerprint(buffer) {
  const n = buffer.byteLength;
  const words = new Uint32Array(buffer, 0, n >> 2);
  let h = 0x811c9dc5 ^ n;
  for (let i = 0; i < words.length; i++) h = Math.imul(h ^ words[i], 16777619);
  const tail = new Uint8Array(buffer, words.length * 4);
  for (let i = 0; i < tail.length; i++) h = Math.imul(h ^ tail[i], 16777619);
  return `${n}:${(h >>> 0).toString(16)}`;
}

function storage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch (e) {
    return null;
  }
}

const inflight = new Map(); // url -> promise, shared by the card and the editor on one page
const memory = new Map(); // url -> { url, buffer, plan, sig }: the last load on this page

// What is known about the model without waiting for the network: the last load on this page
// (with the file's bytes) or the plan the browser keeps from an earlier visit (bytes: null).
export function cachedModel(path) {
  const url = modelUrl(path);
  if (!url) return null;
  if (memory.has(url)) return memory.get(url);
  try {
    const store = storage();
    const cached = store && JSON.parse(store.getItem(`floorplan-plan:${url}`) || 'null');
    if (cached && cached.v === PLAN_CACHE_VERSION && cached.plan) return { url, buffer: null, plan: cached.plan, sig: cached.sig };
  } catch (e) {
    /* no storage */
  }
  return null;
}

// Downloads the model and returns { url, buffer, plan }. The plan (with furniture shapes, the slow
// part) comes from the browser cache when the file has not changed.
export function loadModel(path, { onProgress } = {}) {
  const url = modelUrl(path);
  if (!url) return Promise.reject(new Error('Brak ścieżki do pliku .sh3d'));
  const hit = inflight.get(url);
  if (hit && Date.now() - hit.at < 3000) return hit.promise;
  const promise = (async () => {
    let res;
    try {
      res = await fetch(url, { cache: 'no-cache' });
    } catch (err) {
      throw new Error(`Nie udało się pobrać ${url} (${err.message})`);
    }
    if (res.status === 404) {
      throw new Error(`Nie ma pliku ${url}. Wrzuć go do folderu www (w File editor: homeassistant/www/). `
        + 'Jeśli folder www jest nowy, uruchom Home Assistant ponownie.');
    }
    if (!res.ok) throw new Error(`Nie udało się pobrać ${url} (HTTP ${res.status})`);
    const buffer = await res.arrayBuffer();
    const sig = fingerprint(buffer);
    const store = storage();
    const key = `floorplan-plan:${url}`;
    let plan = null;
    try {
      const cached = store && JSON.parse(store.getItem(key) || 'null');
      if (cached && cached.sig === sig && cached.v === PLAN_CACHE_VERSION) plan = cached.plan;
    } catch (e) {
      plan = null;
    }
    if (!plan) {
      plan = await sh3dToPlan(buffer, {}, { shapes: true, onProgress });
      try {
        if (store) store.setItem(key, JSON.stringify({ v: PLAN_CACHE_VERSION, sig, plan }));
      } catch (e) {
        /* storage full or private mode: compute again next time */
      }
    }
    const result = { url, buffer, plan, sig };
    memory.set(url, result);
    return result;
  })();
  inflight.set(url, { at: Date.now(), promise });
  promise.catch(() => inflight.delete(url));
  return promise;
}
