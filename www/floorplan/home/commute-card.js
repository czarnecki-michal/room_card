// "Can I go by bike today?": the verdict for the way to work and back, both rides' weather and a rain radar.
import { BASE, TILE, HomeCard, escapeHtml, clock } from './common.js';
import { condition } from './weather-card.js';
import { DEFAULTS, minutesOf, mergeHours, mm, verdict } from './commute.js';
import { RADAR_STYLE, startRadar } from './radar.js';
import { COMMUTE_PIGMENT } from '../pigment.js';
import { LEAD_COMMUTE, addLead, dropLead } from './pages.js';

const ICON = { go: 'mdi:bike', care: 'mdi:bike', no: 'mdi:bus', unknown: 'mdi:bike' };

const STYLE = BASE + RADAR_STYLE + `
  :host { container-type: inline-size; }
  :host([hidden]) { display:none; }
  .box { ${TILE} overflow:hidden; --c: var(--h-muted); }
  .box.go { --c: #2f9e6e; } .box.care { --c: #e0892b; } .box.no { --c: #e05555; }
  .top { display:flex; align-items:center; gap:12px; width:100%; box-sizing:border-box; padding:10px 14px 10px 10px; text-align:left; }
  div.top { cursor:default; }
  .top:focus-visible { outline:2px solid var(--h-accent); outline-offset:-2px; border-radius:22px; }
  .top .dot { width:44px; height:44px; color:var(--c); background: color-mix(in srgb, var(--c) 18%, transparent); }
  .top .dot ha-icon { --mdc-icon-size:25px; }
  .say { flex:1; min-width:0; }
  .say b { display:block; font-weight:600; letter-spacing:-.01em; line-height:1.25; }
  .say span { display:block; font-size:.85em; color:var(--h-muted); line-height:1.3; margin-top:1px; }
  .mini { display:flex; gap:16px; font-size:.82em; }
  .mini span { display:flex; align-items:center; gap:5px; white-space:nowrap; }
  .mini ha-icon { --mdc-icon-size:18px; color:var(--h-muted); }
  .chev { color:var(--h-muted); transition: transform .2s; }
  .open .chev { transform: rotate(180deg); }
  .more { display:none; gap:12px; padding:2px 14px 14px; grid-template-columns:minmax(0,1fr); }
  .open .more { display:grid; }
  .open .mini { display:none; }
  .rides { display:grid; grid-template-columns:repeat(auto-fit, minmax(135px,1fr)); gap:10px; align-content:start; }
  .ride { padding:12px 14px; border-radius:18px; background: var(--home-tile, rgba(127,127,127,.08)); }
  .ride .h { display:flex; justify-content:space-between; gap:6px; font-size:.8em; color:var(--h-muted); }
  .ride .w { display:flex; align-items:center; gap:9px; margin:8px 0 6px; }
  .ride .w ha-icon { --mdc-icon-size:30px; color:var(--h-muted); }
  .ride .w b { font-size:1.35em; font-weight:500; letter-spacing:-.02em; }
  .ride .r { font-size:.88em; font-weight:600; }
  .ride .x { font-size:.76em; color:var(--h-muted); margin-top:2px; }
  .ride.dry { --c:#2f9e6e; } .ride.wet { --c:#e0892b; } .ride.bad { --c:#e05555; }
  .ride .r::before { content:''; display:inline-block; width:8px; height:8px; border-radius:50%; margin-right:7px; background:var(--c); }
  @container (max-width: 620px) { .mini { display:none; } }
  @container (min-width: 760px) { .more.map { grid-template-columns:minmax(0,1fr) minmax(0,2fr); } .map .rides { grid-template-columns:minmax(0,1fr); align-content:stretch; } }
` + COMMUTE_PIGMENT + LEAD_COMMUTE;

if (typeof HTMLElement !== 'undefined' && !customElements.get('home-commute-card')) {
  class HomeCommuteCard extends HomeCard {
    static getStubConfig(hass) {
      const w = Object.keys((hass && hass.states) || {}).find((id) => id.startsWith('weather.'));
      return { entity: w || 'weather.home', leave: '8:00', return: '15:30' };
    }

    validate(config) {
      if (!config.entity || !config.entity.startsWith('weather.')) throw new Error('Podaj encję weather.* w `entity`');
      const c = { ...DEFAULTS, ...config };
      const [a, b] = [minutesOf(c.leave), minutesOf(c.return)];
      if (a == null || b == null || a >= b) throw new Error('Podaj godziny `leave` i `return`, np. "8:00" i "15:30"');
      if (!Array.isArray(c.days) || !c.days.length) throw new Error('`days` to lista dni: 1 = poniedziałek … 0 = niedziela');
    }

    getCardSize() {
      return this.hidden ? 0 : this._open ? 6 : 1;
    }

    getGridOptions() {
      return { columns: 'full', rows: 'auto' };
    }

    watched() {
      return [this._config.entity];
    }

    get fitPause() {
      return !!(this._config && this._config.compact && this._open && !this.hidden);
    }

    connectedCallback() {
      addLead(this);
      this._tick = setInterval(() => this._hass && this._config && this.update(), 60000);
      if (this._hass && this.shadowRoot.firstChild) { this._subscribe(); this.update(); }
    }

    disconnectedCallback() {
      dropLead(this);
      clearInterval(this._tick);
      this._unsubscribe();
      this._stopRadar();
    }

    _unsubscribe() {
      if (this._sub) Promise.resolve(this._sub).then((un) => typeof un === 'function' && un()).catch(() => {});
      this._sub = null;
    }

    get _store() {
      return `home-commute:${this._config.entity}`;
    }

    _subscribe() {
      if (this._sub || !this._hass.connection || !this.isConnected) return;
      this._sub = this._hass.connection.subscribeMessage((msg) => {
        this._hours = mergeHours(this._hours, msg.forecast);
        try { localStorage.setItem(this._store, JSON.stringify(this._hours)); } catch (err) { /* private window */ }
        this.update();
      }, { type: 'weather/subscribe_forecast', forecast_type: 'hourly', entity_id: this._config.entity }).catch(() => null);
    }

    render() {
      this._unsubscribe();
      this._stopRadar();
      let kept = {};
      try { kept = JSON.parse(localStorage.getItem(this._store)) || {}; } catch (err) { /* nothing kept */ }
      this._hours = mergeHours(kept, []);
      const compact = !!this._config.compact;
      this._open = !compact;
      const tag = compact ? 'button' : 'div';
      this.shadowRoot.innerHTML = `<style>${STYLE}</style><div class="box">
        <${tag} class="top"><span class="dot"><ha-icon></ha-icon></span><span class="say"><b></b><span></span></span>
          <span class="mini"></span>${compact ? '<ha-icon class="chev" icon="mdi:chevron-down"></ha-icon>' : ''}</${tag}>
        <div class="more"><div class="rides"></div></div></div>`;
      if (compact) this.shadowRoot.querySelector('.top').addEventListener('click', () => { this._open = !this._open; this.update(); });
      this._subscribe();
      this.update();
    }

    update() {
      const root = this.shadowRoot;
      const box = root.querySelector('.box');
      if (!box) return;
      const st = this._hass.states[this._config.entity];
      const toKmh = { 'm/s': 3.6, mph: 1.609, kn: 1.852, 'ft/s': 1.097 }[st && st.attributes.wind_speed_unit] || 1;
      const v = verdict(this._config, this._hours, st, new Date(), toKmh);
      this._rides = v ? v.rides.map((r) => +r.start) : [];
      // The strip shows up only when it has something to say (not on a Saturday, with Monday out of reach).
      this.hidden = !v || (!!this._config.compact && v.level === 'unknown');
      if (this.hidden) { this._stopRadar(); return; }
      box.className = `box ${v.level}${this._open ? ' open' : ''}`;
      root.querySelector('.dot ha-icon').setAttribute('icon', ICON[v.level]);
      root.querySelector('.say b').textContent = v.title;
      root.querySelector('.say span').textContent = v.detail;
      const known = v.rides.filter((r) => r.level !== 'unknown');
      const deg = (r) => (r.temp == null ? '' : `${Math.round(r.temp)}°`);
      root.querySelector('.mini').innerHTML = known.map((r) => `<span><span class="muted">${clock(r.start)}</span>
        <ha-icon icon="${condition(r.condition)[1]}"></ha-icon>${deg(r)}</span>`).join('');
      root.querySelector('.rides').innerHTML = known.map((r) => `<div class="ride ${r.level}">
        <div class="h"><span>${r.kind === 'out' ? 'Do pracy' : 'Do domu'}</span><span>${clock(r.start)}</span></div>
        <div class="w"><ha-icon icon="${condition(r.condition)[1]}"></ha-icon><b>${deg(r)}</b></div>
        <div class="r">${r.rain >= 0.1 ? `${mm(r.rain)} mm ${r.snow ? 'śniegu' : 'deszczu'}` : r.storm ? 'Burza' : 'Sucho'}</div>
        <div class="x">${escapeHtml([condition(r.condition)[0], r.wind != null && `wiatr ${Math.round(r.wind * toKmh)} km/h`].filter(Boolean).join(' · '))}</div></div>`).join('');
      const top = root.querySelector('button.top');
      if (top) top.setAttribute('aria-expanded', String(!!this._open));
      this._syncRadar();
    }

    _syncRadar() {
      const more = this.shadowRoot.querySelector('.more');
      const conf = this._hass.config || {};
      const latitude = Number(this._config.latitude ?? conf.latitude);
      const longitude = Number(this._config.longitude ?? conf.longitude);
      const want = this._open && this.isConnected && this._config.radar !== false && Number.isFinite(latitude) && Number.isFinite(longitude);
      if (!want) return this._stopRadar();
      if (this._radar) return undefined;
      more.classList.add('map');
      const el = document.createElement('div');
      el.className = 'map-box';
      more.appendChild(el);
      // Sized after layout: the tiles must cover the real width.
      const frame = requestAnimationFrame(() => {
        const stop = startRadar(el, { latitude, longitude, rides: () => this._rides || [] });
        this._radar = () => { stop(); el.remove(); };
      });
      this._radar = () => { cancelAnimationFrame(frame); el.remove(); };
      return undefined;
    }

    _stopRadar() {
      if (this._radar) this._radar();
      this._radar = null;
      const more = this.shadowRoot.querySelector('.more');
      if (more) more.classList.remove('map');
    }
  }
  customElements.define('home-commute-card', HomeCommuteCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'home-commute-card', name: 'Home – rowerem do pracy', description: 'Czy jechać rowerem: pogoda w godzinach dojazdu, radar i prognoza opadów na mapie' });
}
