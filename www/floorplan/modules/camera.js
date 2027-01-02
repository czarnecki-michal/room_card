// Cameras: a tap opens a live view (Home Assistant's own stream player, else a refreshing snapshot).
import { registerModule } from './registry.js';
import { escapeHtml } from '../plan-render.js';
import { BASE_STYLE } from './popup-style.js';

export const cameraModule = {
  badge(stateObj, conf) {
    if (!stateObj) return { icon: 'mdi:help', active: false, pulse: false, unavailable: true };
    return {
      icon: conf.icon || 'mdi:cctv',
      active: ['recording', 'streaming'].includes(stateObj.state),
      pulse: false,
      unavailable: stateObj.state === 'unavailable',
    };
  },
  tap(ctx) {
    const el = document.createElement('floorplan-camera-popup');
    el.conf = ctx.conf;
    el.card = ctx.card;
    el.hass = ctx.hass;
    ctx.card.openPopup(el, ctx.anchor);
  },
};

registerModule('camera', cameraModule);

// Home Assistant's MJPEG stream of the camera (works for every camera, no video player needed).
export function streamUrl(stateObj) {
  const token = stateObj && stateObj.attributes.access_token;
  return token ? `/api/camera_proxy_stream/${stateObj.entity_id}?token=${encodeURIComponent(token)}` : null;
}

// The snapshot url, with a cache-busting stamp so the picture refreshes.
export function snapshotUrl(stateObj, now = Date.now()) {
  const pic = stateObj && stateObj.attributes.entity_picture;
  if (!pic) return null;
  return `${pic}${pic.includes('?') ? '&' : '?'}t=${now}`;
}

// Plays a camera in an <img>: the current snapshot at once, then the live MJPEG stream over it; if the stream
// fails, a fresh snapshot every 2 s. `onLive(true|false)`: the picture is a stream / only snapshots. Returns stop().
export function playCamera(img, state, onLive = () => {}) {
  const live = streamUrl(state());
  let mode = 'snap';
  let triedLive = false;
  let timer = null;
  const snap = () => { const url = snapshotUrl(state()); if (url) img.src = url; };
  const poll = () => { onLive(false); if (!timer) timer = setInterval(snap, 2000); };
  const goLive = () => { triedLive = true; mode = 'live'; img.src = live; onLive(true); };
  const onLoad = () => { if (mode === 'snap' && !triedLive && live && !timer) goLive(); };
  const onError = () => {
    if (mode === 'live') { mode = 'snap'; snap(); }
    poll();
  };
  img.addEventListener('load', onLoad);
  img.addEventListener('error', onError);
  if (snapshotUrl(state())) snap(); else if (live) goLive();
  if (!live) poll();
  return () => {
    clearInterval(timer);
    img.removeEventListener('load', onLoad);
    img.removeEventListener('error', onError);
    img.removeAttribute('src'); // an <img> keeps an MJPEG connection open until its src goes
  };
}

const STYLE = BASE_STYLE + `
  .view { position:relative; margin-top:12px; border-radius:14px; overflow:hidden; background:#000; aspect-ratio:16/9; }
  .view > * { display:block; width:100%; height:100%; object-fit:contain; }
  .view .msg { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; font-size:.85rem; opacity:.7; }
  .actions { display:flex; justify-content:flex-end; margin-top:10px; }
  .actions button { font:inherit; font-size:.8rem; color:inherit; border:0; cursor:pointer; border-radius:14px; padding:7px 12px;
                    background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 8%, transparent); }
  .actions button:hover { background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 14%, transparent); }
`;

if (typeof HTMLElement !== 'undefined' && !customElements.get('floorplan-camera-popup')) {
  class FloorplanCameraPopup extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this.wide = true;
    }

    set hass(hass) {
      this._hass = hass;
      const st = hass.states[this.conf.entity];
      if (!this._built) this._build(st);
      this._st = st;
    }

    _build(st) {
      this._built = true;
      const name = this.conf.name || (st && st.attributes.friendly_name) || this.conf.entity;
      const state = !st ? 'niedostępna' : { recording: 'Nagrywa', streaming: 'Na żywo', idle: 'Gotowa', unavailable: 'Niedostępna' }[st.state] || st.state;
      this.shadowRoot.innerHTML = `<style>${STYLE}</style>
        <div class="head"><h2>${escapeHtml(name)}<div class="sub">${escapeHtml(state)}</div></h2></div>
        <div class="view"></div>
        <div class="actions"><button class="more">Szczegóły i nagrania</button></div>`;
      this.shadowRoot.querySelector('.more').addEventListener('click', () => {
        if (this.card && this.card.fireMoreInfo) this.card.fireMoreInfo(this.conf.entity);
      });
      const view = this.shadowRoot.querySelector('.view');
      if (!st || st.state === 'unavailable') {
        view.innerHTML = '<div class="msg">Kamera jest niedostępna</div>';
        return;
      }
      if (!snapshotUrl(st) && !streamUrl(st)) {
        view.innerHTML = '<div class="msg">Kamera nie podaje obrazu</div>';
        return;
      }
      const img = document.createElement('img');
      img.alt = name;
      this._stop = playCamera(img, () => this._hass.states[this.conf.entity]);
      view.appendChild(img);
    }

    disconnectedCallback() {
      if (this._stop) this._stop();
      this._stop = null;
    }
  }
  customElements.define('floorplan-camera-popup', FloorplanCameraPopup);
}
