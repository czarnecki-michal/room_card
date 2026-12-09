// Speaker module: Music Assistant media_player with a "recently played playlists" popup.
import { registerModule } from './registry.js';
import { findMaEntryId, recentPlaylists, playPlaylist } from '../ma-api.js';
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
    el.hass = ctx.hass;
    if (ctx.card.openPopup(el, ctx.anchor)) el.load();
  },
};

registerModule('speaker', speakerModule);

const STYLE = `
  :host { display:block; color: var(--primary-text-color, #e6e9ee); font-family: var(--paper-font-body1_-_font-family, inherit); }
  h2 { margin: 0 36px 10px 0; font-size: 1rem; font-weight: 500; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .np { display:flex; gap:12px; align-items:center; }
  .np .art { width:52px; height:52px; border-radius:10px; flex:none; background:#2b333e center/cover no-repeat;
             display:flex; align-items:center; justify-content:center; color:#7d8794; }
  .np .meta { flex:1; min-width:0; }
  .np .title { font-weight:500; font-size:.95rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .np .artist { opacity:.65; font-size:.82rem; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .controls { display:flex; align-items:center; gap:2px; margin-top:8px; }
  .controls button { background:none; border:0; color:inherit; cursor:pointer; padding:5px; border-radius:50%; display:flex; }
  .controls button:hover { background: rgba(255,255,255,.08); }
  .controls input { flex:1; min-width:0; accent-color: var(--primary-color, #4fa3ff); }
  h3 { margin: 14px 0 8px; font-size:.72rem; text-transform:uppercase; letter-spacing:.08em; opacity:.6; font-weight:500; }
  .grid { display:flex; gap:10px; overflow-x:auto; scroll-snap-type:x mandatory; padding-bottom:6px;
          scrollbar-width: thin; }
  .tile { flex:none; width:84px; scroll-snap-align:start; background:none; border:0; padding:0; color:inherit;
          cursor:pointer; text-align:left; font:inherit; }
  .tile .cover { width:84px; height:84px; border-radius:10px; background:#2b333e center/cover no-repeat;
                 display:flex; align-items:center; justify-content:center; color:#7d8794;
                 transition: transform .15s ease, box-shadow .15s ease; }
  .tile:hover .cover { transform: translateY(-2px); box-shadow: 0 6px 14px rgba(0,0,0,.35); }
  .tile.starting .cover { box-shadow: 0 0 0 3px var(--primary-color, #4fa3ff); }
  .tile .name { margin-top:5px; font-size:.75rem; line-height:1.2; display:-webkit-box; -webkit-line-clamp:2;
                -webkit-box-orient:vertical; overflow:hidden; }
  .msg { opacity:.65; padding:10px 2px; font-size:.85rem; }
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
        <h2>${escapeHtml(name)}</h2>
        <div class="np">
          <div class="art"><ha-icon icon="mdi:music"></ha-icon></div>
          <div class="meta">
            <div class="title"></div>
            <div class="artist"></div>
            <div class="controls">
              <button class="playpause" title="Odtwórz / pauza"><ha-icon icon="mdi:play"></ha-icon></button>
              <button class="next" title="Następny"><ha-icon icon="mdi:skip-next"></ha-icon></button>
              <ha-icon icon="mdi:volume-medium" style="opacity:.6"></ha-icon>
              <input class="volume" type="range" min="0" max="1" step="0.01" aria-label="Głośność">
            </div>
          </div>
        </div>
        <h3>Ostatnio odtwarzane playlisty</h3>
        <div class="list"></div>`;
      const $ = (s) => this.shadowRoot.querySelector(s);
      const call = (service, data = {}) =>
        this._hass.callService('media_player', service, { entity_id: this.conf.entity, ...data });
      $('.playpause').addEventListener('click', () => call('media_play_pause'));
      $('.next').addEventListener('click', () => call('media_next_track'));
      const vol = $('.volume');
      vol.addEventListener('pointerdown', () => (this._dragging = true));
      vol.addEventListener('change', () => {
        this._dragging = false;
        call('volume_set', { volume_level: Number(vol.value) });
      });
      vol.addEventListener('blur', () => (this._dragging = false));
      this._renderList();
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
      const vol = root.querySelector('.volume');
      if (!this._dragging && root.activeElement !== vol) vol.value = String(np.volume);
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
            playPlaylist(this._hass, this.conf.entity, item.uri);
          }),
        );
      }
    }
  }
  customElements.define('floorplan-speaker-popup', FloorplanSpeakerPopup);
}
