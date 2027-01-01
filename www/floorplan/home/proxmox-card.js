// Proxmox VE: the server's processor, memory and disk with the last day as a line, what runs on it
// (virtual machines and containers) and how full the storages are. Finds everything through the
// device registry, from Home Assistant's own integration (proxmoxve) or the HACS one (proxmoxve_custom).
import { paint } from '../paint.js';
import { BASE, HomeCard, escapeHtml, moreInfo, plural } from './common.js';
import { historyPoints, sparkPath } from './room-card.js';
import { PROXMOX_PIGMENT } from '../pigment.js';

const PLATFORMS = ['proxmoxve', 'proxmoxve_custom'];

// What each value is called: the core integration's keys (without node_ / vm_ / container_), then the HACS ones.
const KEYS = {
  cpu: ['cpu', 'cpu_used'],
  mem: ['memory_percentage', 'memory_used_perc'],
  memUsed: ['memory', 'memory_used'],
  memTotal: ['max_memory', 'memory_total'],
  disk: ['disk_used_perc', 'storage_used_percentage'],
  diskUsed: ['disk', 'disk_used', 'storage_used'],
  diskTotal: ['max_disk', 'disk_total', 'storage_total'],
  status: ['status', 'status_raw'],
  uptime: ['uptime'],
  temp: ['temperature'],
  updates: ['updates_total'],
};

const num = (st) => {
  const v = st && st.state !== '' ? Number(st.state) : NaN;
  return Number.isFinite(v) ? v : null;
};
const UNIT = { B: 1, kB: 1e3, KB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 2 ** 10, MiB: 2 ** 20, GiB: 2 ** 30, TiB: 2 ** 40 };
const bytes = (st) => {
  const v = num(st);
  return v === null ? null : v * (UNIT[st.attributes.unit_of_measurement] || 1);
};

export function kindOf(device, keys) {
  const m = String((device && device.model) || '').toLowerCase();
  if (/storage/.test(m) || keys.some((k) => k.startsWith('storage_'))) return 'storage';
  if (/container|lxc/.test(m) || keys.some((k) => k.startsWith('container_'))) return 'container';
  if (/\bvm\b|virtual|qemu/.test(m) || keys.some((k) => k.startsWith('vm_'))) return 'vm';
  if (/node/.test(m) || keys.some((k) => k.startsWith('node_') || k === 'qemu_on')) return 'node';
  return null;
}

// 1.5 TB, 28 GB, 640 MB.
export function sizeText(b) {
  if (b === null || b === undefined) return '';
  const [d, u] = b >= 2 ** 40 ? [2 ** 40, 'TB'] : b >= 2 ** 30 ? [2 ** 30, 'GB'] : [2 ** 20, 'MB'];
  const v = b / d;
  return `${v.toLocaleString('pl-PL', { maximumFractionDigits: v < 10 ? 1 : 0 })} ${u}`;
}

// "12 dni", "5 h", "20 min" since a moment.
export function sinceText(iso, now = Date.now()) {
  const min = Math.floor((now - Date.parse(iso)) / 60000);
  if (!Number.isFinite(min) || min < 0) return '';
  if (min >= 2880) return `${Math.floor(min / 1440)} dni`;
  if (min >= 60) return `${Math.floor(min / 60)} h`;
  return `${min} min`;
}

// Entity registry → [{ id, kind, name, parts: { cpu: entity id, … } }]. Only its shape; values come later.
export function findServers(hass, config = {}) {
  const reg = (hass && hass.entities) || {};
  const devices = (hass && hass.devices) || {};
  const hidden = config.hide || [];
  const by = new Map();
  for (const [id, e] of Object.entries(reg)) {
    if (!PLATFORMS.includes(e.platform) || !e.device_id || !hass.states[id]) continue;
    if (!by.has(e.device_id)) by.set(e.device_id, []);
    by.get(e.device_id).push([id, String(e.translation_key || '')]);
  }
  const out = [];
  for (const [dev, list] of by) {
    const kind = kindOf(devices[dev], list.map(([, k]) => k));
    if (!kind) continue;
    const d = devices[dev] || {};
    const name = (d.name_by_user || d.name || dev).replace(/^Storage \((.*)\)$/, '$1').replace(/^(?:QEMU|LXC) (.+) \(\d+\)$/, '$1').replace(/^(Node|QEMU|LXC|Storage) /, '');
    if (hidden.includes(name)) continue;
    const parts = {};
    const sensors = list.filter(([id]) => id.startsWith('sensor.'));
    for (const [part, keys] of Object.entries(KEYS)) {
      const hit = keys.map((k) => sensors.find(([, tk]) => tk.replace(/^(node|vm|container)_/, '') === k)).find(Boolean);
      if (hit) parts[part] = hit[0];
    }
    // The core integration names its uptime by device class alone.
    if (!parts.uptime) parts.uptime = (sensors.find(([id]) => ['uptime', 'timestamp'].includes(hass.states[id].attributes.device_class) && !reg[id].translation_key) || [])[0];
    if (!parts.status) parts.status = (list.find(([id, k]) => id.startsWith('binary_sensor.') && k === 'status') || [])[0];
    out.push({ id: dev, kind, name, parts });
  }
  const order = { node: 0, vm: 1, container: 2, storage: 3 };
  return out.sort((a, b) => order[a.kind] - order[b.kind] || a.name.localeCompare(b.name, 'pl', { numeric: true }));
}

// The numbers of one server / machine / storage.
export function serverInfo(hass, item) {
  const s = (p) => item.parts[p] && hass.states[item.parts[p]];
  const pct = (direct, used, total) => {
    const v = num(s(direct));
    if (v !== null) return v;
    const u = bytes(s(used)); const t = bytes(s(total));
    return u !== null && t ? (u / t) * 100 : null;
  };
  const st = s('status');
  return {
    on: st ? ['on', 'online', 'running'].includes(st.state) : null,
    cpu: num(s('cpu')),
    mem: pct('mem', 'memUsed', 'memTotal'),
    memUsed: bytes(s('memUsed')),
    memTotal: bytes(s('memTotal')),
    disk: pct('disk', 'diskUsed', 'diskTotal'),
    diskUsed: bytes(s('diskUsed')),
    diskTotal: bytes(s('diskTotal')),
    uptime: s('uptime') ? sinceText(s('uptime').state) : '',
    temp: num(s('temp')),
    updates: num(s('updates')),
  };
}

const level = (v) => (v === null ? '' : v >= 90 ? 'bad' : v >= 75 ? 'warn' : '');
const pctText = (v) => (v === null ? '–' : `${Math.round(v)}%`);

const STYLE = BASE + `
  :host { container-type:inline-size; }
  .card { padding:16px 16px 14px; }
  .node + .node { margin-top:18px; padding-top:16px; border-top:1px solid var(--divider-color, rgba(127,127,127,.2)); }
  .top { display:flex; align-items:center; gap:10px; }
  .top .dot { width:38px; height:38px; }
  .name { flex:1; min-width:0; }
  .name b { display:block; font-size:1.02em; font-weight:600; letter-spacing:-.01em; }
  .name span { font-size:.76em; color: var(--h-muted); }
  .run { text-align:right; font-size:.76em; color: var(--h-muted); }
  .run b { display:block; font-size:1.35em; font-weight:500; color: var(--h-text); font-variant-numeric:tabular-nums; }
  .led { display:inline-block; width:8px; height:8px; border-radius:50%; background: rgba(127,127,127,.55); flex:none; }
  .led.on { background:#4caf7d; } .led.off { background:#e05555; }
  .name .led { width:7px; height:7px; margin-right:6px; vertical-align:1px; }

  .meters { display:grid; grid-template-columns:repeat(3, minmax(0,1fr)); gap:8px; margin-top:14px; }
  .m { position:relative; overflow:hidden; border-radius:16px; padding:10px 12px 40px; background: rgba(127,127,127,.08); cursor:pointer; text-align:left; }
  .m small { display:block; font-size:.7em; color: var(--h-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .m b { display:block; font-size:1.45em; font-weight:400; letter-spacing:-.02em; font-variant-numeric:tabular-nums; }
  .m.warn b { color:var(--h-warn-text); } .m.bad b { color:var(--h-bad-text); }
  .m svg { position:absolute; left:0; right:0; bottom:0; width:100%; height:34px; display:block; }
  .m .l { fill:none; stroke: var(--h-accent); stroke-width:2; vector-effect:non-scaling-stroke; }
  .m .f { fill: var(--h-accent); opacity:.14; }
  .m .bar { position:absolute; left:12px; right:12px; bottom:14px; }
  .bar { height:5px; border-radius:3px; background: rgba(127,127,127,.2); overflow:hidden; }
  .bar i { display:block; height:100%; border-radius:3px; background: var(--h-accent); }
  .bar.warn i { background:#d98a2b; } .bar.bad i { background:#e05555; }

  h3 { margin:16px 2px 6px; font-size:.76em; font-weight:600; color: var(--h-muted); }
  .rows { display:grid; grid-template-columns:repeat(auto-fit, minmax(250px, 1fr)); column-gap:32px; }
  .r { display:grid; grid-template-columns:auto minmax(0,1fr) 4.2em 4.2em; align-items:center; gap:10px; padding:8px 2px; font-size:.86em; cursor:pointer; width:100%; text-align:left; }
  .r.st { grid-template-columns:minmax(0,1fr) auto; row-gap:6px; }
  .r.st .bar { grid-column:1 / -1; }
  .r .n { font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .r .v { text-align:right; font-variant-numeric:tabular-nums; white-space:nowrap; }
  .r .v small { color: var(--h-muted); font-size:.82em; margin-right:4px; }
  .r .v.warn { color:var(--h-warn-text); } .r .v.bad { color:var(--h-bad-text); }
  .r.down .n { color: var(--h-muted); font-weight:500; }
  .r .none { grid-column:3 / -1; text-align:right; color: var(--h-muted); font-size:.9em; }
  .empty { display:flex; gap:12px; align-items:center; font-size:.88em; line-height:1.45; color: var(--h-muted); }
  .empty b { display:block; color: var(--h-text); }
  @container (max-width: 340px) { .m b { font-size:1.2em; } }
` + PROXMOX_PIGMENT;

if (typeof HTMLElement !== 'undefined' && !customElements.get('home-proxmox-card')) {
  class HomeProxmoxCard extends HomeCard {
    static getStubConfig() {
      return {};
    }

    getCardSize() {
      return 7;
    }

    // Looked up once, and again when the registry or the set of entities changes.
    _find() {
      const h = this._hass;
      const n = Object.keys(h.states).length;
      if (this._items && this._reg === h.entities && this._devs === h.devices && this._n === n) return this._items;
      this._reg = h.entities;
      this._devs = h.devices;
      this._n = n;
      this._items = findServers(h, this._config);
      return this._items;
    }

    changed(old, hass) {
      const before = this._items;
      const items = this._find();
      return before !== items || items.some((it) => Object.values(it.parts).some((id) => id && old.states[id] !== hass.states[id]));
    }

    connectedCallback() {
      clearInterval(this._timer);
      this._timer = setInterval(() => this._loadHistory(), 5 * 60000);
      if (this._hass && this._config) this._loadHistory();
    }

    disconnectedCallback() {
      clearInterval(this._timer);
    }

    render() {
      this._items = null;
      this._find();
      this.shadowRoot.innerHTML = `<style>${STYLE}</style><div class="card"></div>`;
      this.shadowRoot.querySelector('.card').addEventListener('click', (e) => {
        const el = e.composedPath().find((x) => x.dataset && x.dataset.e);
        if (el) moreInfo(this, el.dataset.e);
      });
      this.update();
      this._loadHistory();
    }

    async _loadHistory() {
      if (!this._hass || !this._hass.callWS) return;
      const ids = this._find().filter((i) => i.kind === 'node').flatMap((i) => [i.parts.cpu, i.parts.mem || i.parts.memUsed]).filter(Boolean);
      if (!ids.length) return;
      const end = Date.now();
      const start = end - (this._config.hours_to_show || 24) * 3600 * 1000;
      try {
        const res = await this._hass.callWS({
          type: 'history/history_during_period', start_time: new Date(start).toISOString(), end_time: new Date(end).toISOString(),
          entity_ids: ids, minimal_response: true, no_attributes: true, significant_changes_only: false,
        });
        this._history = { start, end, by: Object.fromEntries(ids.map((id) => [id, historyPoints(res && res[id])])) };
        this.update();
      } catch (err) {
        this._history = null;
      }
    }

    _spark(id) {
      const h = this._history;
      const pts = h && h.by[id];
      if (!pts || pts.length < 2) return '';
      const d = sparkPath(pts, 200, 34, h.start, h.end, 4, 32);
      return `<svg viewBox="0 0 200 34" preserveAspectRatio="none" aria-hidden="true"><path class="f" d="${d} L200,34 L0,34 Z"/><path class="l" d="${d}"/></svg>`;
    }

    _node(node, guests) {
      const i = serverInfo(this._hass, node);
      const running = guests.filter((g) => serverInfo(this._hass, g).on).length;
      const sub = [i.on === false ? 'nie odpowiada' : i.uptime ? `działa od ${i.uptime}` : i.on ? 'działa' : '', i.temp !== null ? `${Math.round(i.temp)}°C` : '',
        i.updates ? `${i.updates} ${plural(i.updates, 'aktualizacja', 'aktualizacje', 'aktualizacji')}` : ''].filter(Boolean).join(' · ');
      const of = (u, t) => (t ? ` ${sizeText(t)}` : '');
      const bar = (v) => `<div class="bar ${level(v)}"><i style="width:${Math.min(100, v || 0)}%"></i></div>`;
      const p = node.parts;
      const meter = (label, v, id, graph) => (v === null ? '' : `<button class="m ${level(v)}" data-e="${escapeHtml(id || '')}"><small>${label}</small><b>${pctText(v)}</b>${graph || bar(v)}</button>`);
      return `<section class="node"><div class="top"><span class="dot"><ha-icon icon="mdi:server"></ha-icon></span>
          <div class="name"><b>${escapeHtml(node.name)}</b><span><i class="led ${i.on === null ? '' : i.on ? 'on' : 'off'}"></i>${escapeHtml(sub)}</span></div>
          ${guests.length ? `<div class="run"><b>${running} / ${guests.length}</b>działa</div>` : ''}</div>
        <div class="meters">${meter('Procesor', i.cpu, p.cpu, this._spark(p.cpu))}
          ${meter(`Pamięć${of(i.memUsed, i.memTotal)}`, i.mem, p.mem || p.memUsed, this._spark(p.mem || p.memUsed))}
          ${meter(`Dysk${of(i.diskUsed, i.diskTotal)}`, i.disk, p.disk || p.diskUsed)}</div></section>`;
    }

    _guest(g) {
      const i = serverInfo(this._hass, g);
      const id = g.parts.status || g.parts.cpu || Object.values(g.parts).find(Boolean) || '';
      const v = (label, x) => `<span class="v ${level(x)}"><small>${label}</small>${pctText(x)}</span>`;
      return `<button class="r ${i.on === false ? 'down' : ''}" data-e="${escapeHtml(id)}"><i class="led ${i.on ? 'on' : ''}"></i><span class="n">${escapeHtml(g.name)}</span>
        ${i.on === false ? `<span class="none">${g.kind === 'vm' ? 'wyłączona' : 'wyłączony'}</span>` : v('CPU', i.cpu) + v('RAM', i.mem)}</button>`;
    }

    _storage(s) {
      const i = serverInfo(this._hass, s);
      const text = i.diskTotal ? `${sizeText(i.diskUsed)} z ${sizeText(i.diskTotal)}` : pctText(i.disk);
      return `<button class="r st" data-e="${escapeHtml(s.parts.disk || s.parts.diskUsed || '')}"><span class="n">${escapeHtml(s.name)}</span><span class="v ${level(i.disk)}">${text}</span>
        <div class="bar ${level(i.disk)}"><i style="width:${Math.min(100, i.disk || 0)}%"></i></div></button>`;
    }

    update() {
      const card = this.shadowRoot.querySelector('.card');
      if (!card) return;
      const items = this._find();
      const of = (k) => items.filter((i) => i.kind === k);
      const nodes = of('node');
      const vms = of('vm');
      const cts = of('container');
      const stores = this._config.storage === false ? [] : of('storage').filter((s) => serverInfo(this._hass, s).disk !== null);
      let html;
      if (!items.length) {
        html = `<div class="empty"><span class="dot"><ha-icon icon="mdi:server-off"></ha-icon></span><div><b>Nie widzę Proxmoksa w Home Assistant</b>
          Dodaj integrację Proxmox VE w Ustawieniach → Urządzenia oraz usługi, a karta wypełni się sama.</div></div>`;
      } else {
        const devices = this._hass.devices || {};
        // Each node counts its own machines; with one node, all of them.
        const own = (n) => [...vms, ...cts].filter((g) => nodes.length === 1 || (devices[g.id] && devices[g.id].via_device_id === n.id));
        const list = (title, arr, fn) => (arr.length ? `<h3>${title}</h3><div class="rows">${arr.map(fn).join('')}</div>` : '');
        html = nodes.map((n) => this._node(n, own(n))).join('')
          + list('Maszyny wirtualne', vms, (g) => this._guest(g)) + list('Kontenery', cts, (g) => this._guest(g)) + list('Magazyny', stores, (s) => this._storage(s));
      }
      if (html !== this._html || !card.firstChild) {
        this._html = html;
        paint(card, html);
      }
    }
  }
  customElements.define('home-proxmox-card', HomeProxmoxCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'home-proxmox-card', name: 'Home – Proxmox', description: 'Serwer Proxmox VE: procesor, pamięć i dysk z wykresem doby, maszyny, kontenery i magazyny' });
}
