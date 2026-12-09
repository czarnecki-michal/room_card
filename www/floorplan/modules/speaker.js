// Speaker module: Music Assistant media_player with a "recently played playlists" popup.
import { BASE_STYLE } from './popup-style.js';
import { registerModule } from './registry.js';
import { findMaEntryId, recentPlaylists } from '../ma-api.js';
import { escapeHtml } from '../plan-render.js';

export function nowPlaying(stateObj) {
  const a = (stateObj && stateObj.attributes) || {};
  return {
    title: a.media_title || 'Nic nie gra',
    artist: a.media_artist || '',
    picture: a.entity_picture || null,
    playing: !!stateObj && stateObj.state === 'playing',
    volume: typeof a.volume_level === 'number' ? a.volume_level : 0,
  };
}

export function playlistViewState({ loading, error, items }) {
  if (loading) return 'loading';
  if (error) return 'error';
  return items.length ? 'list' : 'empty';
}

// MediaPlayerEntityFeature.GROUPING
export const GROUPING = 524288;

const STREAM_LIMIT_RE = /simultaneous streams|reached its limit/i;

export function friendlyError(err) {
  const message = (err && err.message) || String(err);
  if (STREAM_LIMIT_RE.test(message)) {
    return {
      kind: 'stream_limit',
      text: 'Spotify pozwala na 1 strumień naraz – muzyka gra już na innym odtwarzaczu.',
    };
  }
  return { kind: 'generic', text: `Nie udało się: ${message}` };
}

export function groupCandidates(hass, selfId, entityConfs) {
  const self = hass.states[selfId];
  const members = (self && self.attributes.group_members) || [];
  const canSelf = !!self && (self.attributes.supported_features & GROUPING) !== 0;
  return entityConfs
    .filter((c) => c.entity !== selfId && String(c.entity).startsWith('media_player.') && hass.states[c.entity])
    .map((c) => {
      const st = hass.states[c.entity];
      return {
        entity: c.entity,
        name: c.name || st.attributes.friendly_name || c.entity,
        joined: members.includes(c.entity) || (st.attributes.group_members || []).includes(selfId),
        playing: st.state === 'playing',
        title: st.attributes.media_title || '',
        canGroup: canSelf && (st.attributes.supported_features & GROUPING) !== 0,
      };
    });
}

const round2 = (v) => Math.round(v * 100) / 100;

// What the volume slider controls: the speaker alone, or its whole group.
export function volumeTargets(hass, selfId, entityConfs = []) {
  const nameOf = (id) => {
    const conf = entityConfs.find((c) => c.entity === id);
    const st = hass.states[id];
    return (conf && conf.name) || (st && st.attributes.friendly_name) || id;
  };
  const volOf = (id) => {
    const v = hass.states[id] && hass.states[id].attributes.volume_level;
    return typeof v === 'number' ? v : 0;
  };
  const self = hass.states[selfId];
  const ids = ((self && self.attributes.group_members) || []).filter((id) => hass.states[id]);
  if (ids.length < 2) {
    return { grouped: false, volume: volOf(selfId), members: [{ entity: selfId, name: nameOf(selfId), volume: volOf(selfId) }] };
  }
  const members = ids.map((id) => ({ entity: id, name: nameOf(id), volume: volOf(id) }));
  return { grouped: true, volume: round2(members.reduce((s, m) => s + m.volume, 0) / members.length), members };
}

// New per-member volumes so the group average becomes `target`, keeping proportions.
export function scaleGroupVolume(members, target) {
  const avg = members.reduce((s, m) => s + m.volume, 0) / members.length;
  return members.map((m) => ({
    entity: m.entity,
    volume_level: round2(avg <= 0.001 ? target : Math.min(1, Math.max(0, (m.volume * target) / avg))),
  }));
}

// Other speakers on the card that are playing and not grouped with `selfId`.
export function playbackConflicts(hass, selfId, entityConfs) {
  return groupCandidates(hass, selfId, entityConfs).filter((c) => c.playing && !c.joined);
}

export const speakerModule = {
  badge(stateObj, conf) {
    if (!stateObj) return { icon: 'mdi:help', active: false, pulse: false, unavailable: true };
    const playing = stateObj.state === 'playing';
    return {
      icon: conf.icon || 'mdi:speaker',
      active: playing,
      pulse: playing,
      unavailable: stateObj.state === 'unavailable',
    };
  },
  tap(ctx) {
    const el = document.createElement('floorplan-speaker-popup');
    el.conf = ctx.conf;
    el.entryId = ctx.card.maEntryId || null;
    el.speakers = (ctx.card._config && ctx.card._config.entities) || [];
    el.hass = ctx.hass;
    if (ctx.card.openPopup(el, ctx.anchor)) el.load();
  },
};

registerModule('speaker', speakerModule);

const STYLE = BASE_STYLE + `
  :host { font-family: var(--paper-font-body1_-_font-family, inherit); }
  .head { margin-bottom:12px; }
  .np { display:flex; gap:12px; align-items:center; padding:10px; border-radius:14px; background: rgba(255,255,255,.05); }
  .np .art { width:56px; height:56px; border-radius:10px; flex:none; background:#2b333e center/cover no-repeat;
             display:flex; align-items:center; justify-content:center; color:#7d8794; }
  .np .meta { flex:1; min-width:0; }
  .np .title { font-weight:500; font-size:.92rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .np .artist { opacity:.65; font-size:.8rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; margin-top:2px; }
  .controls { display:flex; align-items:center; gap:4px; flex:none; }
  .controls button { border:0; color:inherit; cursor:pointer; border-radius:50%; display:flex; align-items:center;
                     justify-content:center; width:36px; height:36px; background:none; padding:0; }
  .controls button:hover { background: rgba(255,255,255,.08); }
  .controls .playpause { width:42px; height:42px; background: var(--primary-color, #4fa3ff); color:#fff; }
  .controls .playpause:hover { background: var(--primary-color, #4fa3ff); filter: brightness(1.1); }
  :host([data-off]) .np, :host([data-off]) .vol-host { opacity:.45; }
  .vol { display:flex; align-items:center; gap:10px; font-size:.8rem; margin-top:12px; }
  .vol ha-icon { --mdc-icon-size:18px; opacity:.7; flex:none; }
  .vol input { flex:1; min-width:0; accent-color: var(--primary-color, #4fa3ff); margin:0; }
  .vol .vl { flex:none; opacity:.7; font-size:.75rem; }
  .pct { width:34px; flex:none; text-align:right; opacity:.6; font-size:.75rem; }
  .grid { display:flex; gap:10px; overflow-x:auto; scroll-snap-type:x mandatory; padding-bottom:4px; scrollbar-width: thin; }
  .tile { flex:none; width:76px; scroll-snap-align:start; background:none; border:0; padding:0; color:inherit;
          cursor:pointer; text-align:left; font:inherit; }
  .tile .cover { width:76px; height:76px; border-radius:10px; background:#2b333e center/cover no-repeat;
                 display:flex; align-items:center; justify-content:center; color:#7d8794;
                 transition: transform .15s ease, box-shadow .15s ease; }
  .tile:hover .cover { transform: translateY(-2px); box-shadow: 0 6px 14px rgba(0,0,0,.35); }
  .tile.starting .cover { box-shadow: 0 0 0 3px var(--primary-color, #4fa3ff); }
  .tile .name { margin-top:5px; font-size:.72rem; line-height:1.2; display:-webkit-box; -webkit-line-clamp:2;
                -webkit-box-orient:vertical; overflow:hidden; }
  .msg { opacity:.65; padding:8px 2px; font-size:.85rem; }
  .alert { margin-top:12px; padding:10px 12px; border-radius:12px; font-size:.82rem; line-height:1.35;
           background: rgba(255,107,107,.12); border:1px solid rgba(255,107,107,.35); }
  .alert .actions { display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }
  .alert button, .alert .x { font:inherit; font-size:.78rem; border:0; border-radius:14px; padding:5px 10px; cursor:pointer;
           background: rgba(255,255,255,.1); color:inherit; }
  .alert button.primary { background: var(--primary-color, #4fa3ff); color:#fff; }
  .alert-head { display:flex; gap:8px; align-items:flex-start; }
  .alert-head span { flex:1; }
  .alert .x { padding:0 6px; background:none; opacity:.7; }
  details.spk { margin-top:14px; border-top:1px solid rgba(255,255,255,.08); padding-top:10px; }
  details.spk summary { cursor:pointer; list-style:none; display:flex; align-items:center; gap:6px;
                        font-size:.72rem; text-transform:uppercase; letter-spacing:.08em; }
  details.spk summary::-webkit-details-marker { display:none; }
  details.spk summary .t { opacity:.6; }
  details.spk summary .n { opacity:.9; text-transform:none; letter-spacing:0; font-size:.78rem; margin-left:auto;
                           color: var(--primary-color, #4fa3ff); }
  details.spk summary::after { content:'▾'; opacity:.6; transition: transform .2s; }
  details.spk[open] summary::after { transform: rotate(180deg); }
  .group { display:flex; flex-direction:column; gap:4px; margin-top:8px; }
  .spk-row { padding:6px 8px; border-radius:10px; background: rgba(255,255,255,.04); }
  .spk-row label { display:flex; align-items:center; gap:10px; cursor:pointer; font-size:.86rem; }
  .spk-row.disabled label { opacity:.45; cursor:not-allowed; }
  .spk-row input[type=checkbox] { accent-color: var(--primary-color, #4fa3ff); width:16px; height:16px; margin:0; }
  .spk-row .who { flex:1; min-width:0; }
  .spk-row .sub { display:block; font-size:.72rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .spk-row .vol { margin:6px 0 0 26px; }
`;

if (typeof HTMLElement !== 'undefined' && !customElements.get('floorplan-speaker-popup')) {
  class FloorplanSpeakerPopup extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._list = { loading: true, error: null, items: [] };
      this._starting = null;
      this._dragging = false;
      this._loaded = false;
    }

    set hass(hass) {
      this._hass = hass;
      if (!this.shadowRoot.firstChild) this._renderShell();
      this._updateNowPlaying();
    }

    get hass() {
      return this._hass;
    }

    async load() {
      if (this._loaded) return;
      this._loaded = true;
      this._list = { loading: true, error: null, items: [] };
      this._renderList();
      try {
        const entryId = this.conf.ma_config_entry_id || this.entryId || (await findMaEntryId(this._hass));
        if (!entryId) throw new Error('Brak integracji Music Assistant');
        this._list = { loading: false, error: null, items: await recentPlaylists(this._hass, entryId) };
      } catch (err) {
        console.warn('floorplan-card: get_library failed', err);
        this._list = { loading: false, error: err, items: [] };
      }
      this._renderList();
    }

    get _stateObj() {
      return this._hass && this._hass.states[this.conf.entity];
    }

    _renderShell() {
      const name =
        this.conf.name || (this._stateObj && this._stateObj.attributes.friendly_name) || this.conf.entity;
      this.shadowRoot.innerHTML = `
        <style>${STYLE}</style>
        <div class="head"><h2>${escapeHtml(name)}<div class="sub state"></div></h2>
          <button class="power" aria-label="Włącz / wyłącz" hidden></button></div>
        <div class="np">
          <div class="art"><ha-icon icon="mdi:music"></ha-icon></div>
          <div class="meta"><div class="title"></div><div class="artist"></div></div>
          <div class="controls">
            <button class="playpause" title="Odtwórz / pauza"><ha-icon icon="mdi:play"></ha-icon></button>
            <button class="next" title="Następny"><ha-icon icon="mdi:skip-next"></ha-icon></button>
          </div>
        </div>
        <div class="vol-host"></div>
        <div class="alert-host"></div>
        <div class="label">Ostatnio odtwarzane</div>
        <div class="list"></div>
        <div class="group-host"></div>`;
      const $ = (s) => this.shadowRoot.querySelector(s);
      const call = (service, data = {}) =>
        this._call('media_player', service, { entity_id: this.conf.entity, ...data });
      $('.playpause').addEventListener('click', () => {
        const playing = nowPlaying(this._stateObj).playing;
        const run = () => this._call('media_player', 'media_play_pause', { entity_id: this.conf.entity }, undefined, run);
        if (playing) run();
        else this._startPlayback(run, { resume: true });
      });
      $('.next').addEventListener('click', () => call('media_next_track'));
      $('.power').addEventListener('click', () => call(this._stateObj && this._stateObj.state === 'off' ? 'turn_on' : 'turn_off'));
      this._renderList();
    }

    // Calls a service; failures become an inline alert instead of an unhandled rejection.
    async _call(domain, service, data = {}, target, retry = null) {
      try {
        // 5th argument: notifyOnError=false — the popup shows its own message.
        await this._hass.callService(domain, service, data, target, false);
        this._setAlert(null);
        return true;
      } catch (err) {
        console.warn(`floorplan-card: ${domain}.${service} failed`, err);
        this._setAlert({ ...friendlyError(err), retry });
        return false;
      }
    }

    // Starts playback via `run` (an async fn returning true/false), asking first when
    // another speaker on the card is already playing (Spotify allows one stream).
    _startPlayback(run, { resume = false } = {}) {
      const conflicts = playbackConflicts(this._hass, this.conf.entity, this.speakers || []);
      if (!conflicts.length) return run();
      const names = conflicts.map((c) => c.name).join(', ');
      this._setAlert({
        kind: 'conflict',
        text: `${names} już gra. Spotify pozwala na 1 strumień naraz – co zrobić?`,
        retry: run,
        resume,
      });
      return Promise.resolve(false);
    }

    async _stopOthersAndRun(sources, run) {
      for (const source of sources) {
        const ok = await this._call('media_player', 'media_stop', {}, { entity_id: source });
        if (!ok) return false;
      }
      return run();
    }

    _setAlert(alert) {
      this._alert = alert;
      this._renderAlert();
    }

    _renderAlert() {
      const host = this.shadowRoot.querySelector('.alert-host');
      if (!host) return;
      const a = this._alert;
      if (!a) {
        host.innerHTML = '';
        this._alertKey = null;
        return;
      }
      const self = this.conf.entity;
      const others = a.kind === 'stream_limit' || a.kind === 'conflict'
        ? groupCandidates(this._hass, self, this.speakers || []).filter((c) => c.playing && !c.joined)
        : [];
      const btn = (action, o, label, primary = false) =>
        `<button class="${primary ? 'primary' : ''}" data-action="${action}" data-source="${escapeHtml(o ? o.entity : '')}">${escapeHtml(label)}</button>`;
      const actions = [
        ...others.map((o) => (a.retry ? btn('stop-play', o, `Zatrzymaj ${o.name} i graj tutaj`, true) : '')),
        ...others.map((o) => (!a.retry || a.resume ? btn('transfer', o, `Przenieś z: ${o.name}`, !a.retry) : '')),
        ...others.map((o) => (o.canGroup ? btn('join', o, `Graj razem z: ${o.name}`) : '')),
        a.kind === 'conflict' ? btn('force', null, 'Graj mimo to') : '',
      ].join('');
      const key = a.text + actions;
      if (key === this._alertKey) return;
      this._alertKey = key;
      host.innerHTML = `<div class="alert" role="alert">
          <div class="alert-head"><span>${escapeHtml(a.text)}</span><button class="x" aria-label="Zamknij">✕</button></div>
          ${actions ? `<div class="actions">${actions}</div>` : ''}
        </div>`;
      host.querySelector('.x').addEventListener('click', () => this._setAlert(null));
      host.querySelectorAll('button[data-action]').forEach((b) =>
        b.addEventListener('click', () => {
          const source = b.dataset.source;
          const action = b.dataset.action;
          const retry = a.retry;
          if (action === 'transfer') {
            this._call('music_assistant', 'transfer_queue', { source_player: source, auto_play: true }, { entity_id: self });
          } else if (action === 'join') {
            this._call('media_player', 'join', { group_members: [self] }, { entity_id: source });
          } else if (action === 'stop-play') {
            this._setAlert(null);
            this._stopOthersAndRun([source], retry);
          } else if (action === 'force') {
            this._setAlert(null);
            retry();
          }
        }),
      );
    }

    _bindSlider(input) {
      const pct = input.parentElement.querySelector('.pct');
      input.addEventListener('pointerdown', () => (this._dragging = input));
      input.addEventListener('input', () => (pct.textContent = `${Math.round(input.value * 100)}%`));
      input.addEventListener('change', () => {
        this._dragging = null;
        const v = Number(input.value);
        const now = volumeTargets(this._hass, this.conf.entity, this.speakers || []);
        const targets = input.classList.contains('member-vol')
          ? [{ entity: input.dataset.entity, volume_level: v }]
          : now.grouped
            ? scaleGroupVolume(now.members, v)
            : [{ entity: this.conf.entity, volume_level: v }];
        targets.forEach((x) =>
          this._call('media_player', 'volume_set', { volume_level: x.volume_level }, { entity_id: x.entity }));
      });
    }

    // Main slider: this speaker alone, or the whole group (proportional) when grouped.
    _renderVolume() {
      const host = this.shadowRoot.querySelector('.vol-host');
      if (!host) return;
      const t = volumeTargets(this._hass, this.conf.entity, this.speakers || []);
      const key = t.grouped ? `g${t.members.length}` : 'single';
      if (key !== this._volKey) {
        this._volKey = key;
        host.innerHTML = `<div class="vol"><ha-icon icon="mdi:volume-medium"></ha-icon>
            ${t.grouped ? `<span class="vl">Grupa (${t.members.length})</span>` : ''}
            <input class="volume ${t.grouped ? 'group-vol' : ''}" type="range" min="0" max="1" step="0.01"
              aria-label="${t.grouped ? 'Głośność grupy' : 'Głośność'}"><span class="pct"></span></div>`;
        this._bindSlider(host.querySelector('input'));
      }
      const set = (input, v) => {
        if (!input || this._dragging === input || this.shadowRoot.activeElement === input) return;
        input.value = String(v);
        input.parentElement.querySelector('.pct').textContent = `${Math.round(v * 100)}%`;
      };
      set(host.querySelector('.volume'), t.volume);
      this.shadowRoot.querySelectorAll('.member-vol').forEach((input) => {
        const m = t.members.find((x) => x.entity === input.dataset.entity);
        if (m) set(input, m.volume);
      });
    }

    // Collapsible "Głośniki" section: who plays together, with each member's own volume.
    _renderGroup() {
      const host = this.shadowRoot.querySelector('.group-host');
      if (!host) return;
      const list = groupCandidates(this._hass, this.conf.entity, this.speakers || []);
      if (!list.length) {
        host.innerHTML = '';
        this._groupKey = null;
        return;
      }
      const key = JSON.stringify(list);
      if (key === this._groupKey) return;
      this._groupKey = key;
      const joined = list.filter((c) => c.joined);
      const self = this._stateObj;
      const selfName = this.conf.name || (self && self.attributes.friendly_name) || this.conf.entity;
      const volRow = (entity, name) => `<div class="vol"><ha-icon icon="mdi:volume-medium"></ha-icon>
          <input class="member-vol" data-entity="${escapeHtml(entity)}" type="range" min="0" max="1" step="0.01"
            aria-label="Głośność: ${escapeHtml(name)}"><span class="pct"></span></div>`;
      const rows = [
        joined.length
          ? `<div class="spk-row"><label><input type="checkbox" checked disabled>
              <span class="who">${escapeHtml(selfName)}<span class="sub">ten głośnik</span></span></label>
              ${volRow(this.conf.entity, selfName)}</div>`
          : '',
        ...list.map((c) => `<div class="spk-row ${c.canGroup ? '' : 'disabled'}" title="${c.canGroup ? '' : 'Ten odtwarzacz nie obsługuje grupowania'}">
            <label><input type="checkbox" data-entity="${escapeHtml(c.entity)}" ${c.joined ? 'checked' : ''} ${c.canGroup ? '' : 'disabled'}>
            <span class="who">${escapeHtml(c.name)}<span class="sub">${c.joined ? 'gra razem' : c.playing ? `gra: ${escapeHtml(c.title || '…')}` : 'nie gra'}</span></span></label>
            ${c.joined ? volRow(c.entity, c.name) : ''}</div>`),
      ].join('');
      const open = this._groupOpen !== undefined ? this._groupOpen : false;
      host.innerHTML = `<details class="spk" ${open ? 'open' : ''}>
          <summary><span class="t">Graj też na</span><span class="n">${joined.length ? `razem: ${joined.length + 1}` : ''}</span></summary>
          <div class="group">${rows}</div></details>`;
      host.querySelector('details').addEventListener('toggle', (e) => (this._groupOpen = e.target.open));
      host.querySelectorAll('.member-vol').forEach((input) => this._bindSlider(input));
      host.querySelectorAll('input[type=checkbox][data-entity]').forEach((box) =>
        box.addEventListener('change', async () => {
          const other = box.dataset.entity;
          const ok = box.checked
            ? await this._call('media_player', 'join', { group_members: [other] }, { entity_id: this.conf.entity })
            : await this._call('media_player', 'unjoin', {}, { entity_id: other });
          if (!ok) {
            this._groupKey = null;
            this._renderGroup();
          }
        }),
      );
    }

    _updateNowPlaying() {
      const root = this.shadowRoot;
      if (!root.querySelector('.np')) return;
      const np = nowPlaying(this._stateObj);
      root.querySelector('.title').textContent = np.title;
      root.querySelector('.artist').textContent = np.artist;
      const art = root.querySelector('.art');
      art.style.backgroundImage = np.picture ? `url("${np.picture}")` : '';
      art.querySelector('ha-icon').style.display = np.picture ? 'none' : '';
      root.querySelector('.playpause ha-icon').setAttribute('icon', np.playing ? 'mdi:pause' : 'mdi:play');
      const st = this._stateObj;
      const off = !!st && st.state === 'off';
      this.toggleAttribute('data-off', off);
      const power = root.querySelector('.power');
      power.hidden = !(st && (st.attributes.supported_features & 384));
      power.classList.toggle('on', !!st && !off && st.state !== 'unavailable');
      const group = volumeTargets(this._hass, this.conf.entity, this.speakers || []);
      const label = { playing: 'Gra', paused: 'Wstrzymany', idle: 'Bezczynny', off: 'Wyłączony', unavailable: 'Niedostępny' };
      root.querySelector('.state').textContent =
        (label[st ? st.state : 'unavailable'] || (st && st.state) || '') + (group.grouped ? ` · grupa ${group.members.length}` : '');
      this._renderGroup();
      this._renderVolume();
      if (this._alert && this._alert.kind === 'stream_limit') this._renderAlert();
      if (this._starting && np.title !== this._starting.title) {
        this._starting = null;
        root.querySelectorAll('.tile.starting').forEach((t) => t.classList.remove('starting'));
      }
    }

    _renderList() {
      const host = this.shadowRoot.querySelector('.list');
      if (!host) return;
      const view = playlistViewState(this._list);
      if (view === 'loading') host.innerHTML = '<div class="msg">Ładowanie…</div>';
      else if (view === 'error') host.innerHTML = '<div class="msg">Nie udało się pobrać playlist.</div>';
      else if (view === 'empty') host.innerHTML = '<div class="msg">Brak ostatnio odtwarzanych playlist.</div>';
      else {
        host.innerHTML = `<div class="grid">${this._list.items
          .map(
            (p, i) => `
            <button class="tile" data-i="${i}" title="${escapeHtml(p.name)}">
              <div class="cover" ${p.image ? `style="background-image:url(&quot;${escapeHtml(p.image)}&quot;)"` : ''}>
                ${p.image ? '' : '<ha-icon icon="mdi:playlist-music"></ha-icon>'}
              </div>
              <div class="name">${escapeHtml(p.name)}</div>
            </button>`,
          )
          .join('')}</div>`;
        host.querySelectorAll('.tile').forEach((tile) =>
          tile.addEventListener('click', () => {
            const item = this._list.items[Number(tile.dataset.i)];
            host.querySelectorAll('.tile.starting').forEach((t) => t.classList.remove('starting'));
            tile.classList.add('starting');
            this._starting = { uri: item.uri, title: nowPlaying(this._stateObj).title };
            const run = () =>
              this._call(
                'music_assistant', 'play_media',
                { media_id: item.uri, media_type: 'playlist', enqueue: 'replace' },
                { entity_id: this.conf.entity }, run,
              ).then((ok) => {
                if (!ok) {
                  tile.classList.remove('starting');
                  this._starting = null;
                }
                return ok;
              });
            this._startPlayback(run).then((started) => {
              if (started === false && this._alert && this._alert.kind === 'conflict') {
                tile.classList.remove('starting');
                this._starting = null;
              }
            });
          }),
        );
      }
    }
  }
  customElements.define('floorplan-speaker-popup', FloorplanSpeakerPopup);
}
