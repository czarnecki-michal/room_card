// Home header: date, greeting, what is on, a big clock, and a row of chips for everything running.
import { on as listen, paint } from '../paint.js';
import {
  BASE, TILE, HomeCard, escapeHtml, colorOf, isActive, timeLeft, clock, plural, greeting, nameOf, ids, stateText,
  moreInfo, domainOf,
} from './common.js';
import { safeImageUrl } from '../image-url.js';

const LIGHT_WORDS = ['światło włączone', 'światła włączone', 'świateł włączonych'];

export function lightsOnList(hass, lights) {
  const list = lights && lights.length ? ids(lights) : Object.keys(hass.states).filter((id) => id.startsWith('light.'));
  return list.filter((id) => hass.states[id] && hass.states[id].state === 'on');
}

// One chip: { key, icon, color, image, title, sub, action: { icon, calls } , entity }.
export function chipFor(hass, conf, now = Date.now()) {
  if (conf.type === 'lights') {
    const on = lightsOnList(hass, conf.entities);
    if (!on.length) return [];
    return [{
      key: 'lights', icon: conf.icon || 'mdi:lightbulb-on', on: true,
      title: `${on.length} ${plural(on.length, ...LIGHT_WORDS)}`,
      sub: on.slice(0, 2).map((id) => nameOf(hass, id)).join(', ') + (on.length > 2 ? ` +${on.length - 2}` : ''),
      action: { icon: 'mdi:power', title: 'Zgaś wszystkie', calls: [['light', 'turn_off', {}, { entity_id: on }]] },
    }];
  }
  if (conf.type === 'media') {
    const players = conf.entities ? ids(conf.entities) : Object.keys(hass.states).filter((id) => id.startsWith('media_player.'));
    const seen = new Set();
    return players.map((id) => hass.states[id]).filter((st) => st && (st.state === 'playing' || st.state === 'paused'))
      .filter((st) => {
        // A group shows once, as its leader.
        const m = st.attributes.group_members || [];
        const lead = m.length > 1 ? m[0] : st.entity_id;
        if (seen.has(lead)) return false;
        seen.add(lead);
        return !!st.attributes.media_title;
      })
      .map((st) => ({
        key: st.entity_id, entity: st.entity_id, icon: 'mdi:music',
        image: safeImageUrl(st.attributes.entity_picture, st),
        title: st.attributes.media_title,
        sub: [st.attributes.media_artist, nameOf(hass, st.entity_id)].filter(Boolean).join(' · '),
        action: { icon: st.state === 'playing' ? 'mdi:pause' : 'mdi:play', title: 'Pauza / graj',
          calls: [['media_player', st.state === 'playing' ? 'media_pause' : 'media_play', {}, { entity_id: st.entity_id }]] },
      }));
  }
  const id = conf.entity;
  const st = hass.states[id];
  if (!st) return [];
  const gate = conf.active ? hass.states[conf.active] : st;
  if (conf.show !== 'always' && !isActive(gate, now)) return [];
  const name = conf.name || st.attributes.friendly_name || id;
  const a = st.attributes;
  let title = name;
  let sub = stateText(hass, st);
  const domain = domainOf(id);
  if (a.device_class === 'timestamp') {
    title = `${timeLeft(st.state, now)} do końca`;
    sub = `${name} · ${clock(new Date(st.state))}`;
  } else if (domain === 'climate') {
    title = `${name}`;
    sub = [a.current_temperature != null && `${a.current_temperature}°`, a.temperature != null && `→ ${a.temperature}°`,
      a.hvac_action && { heating: 'grzeje', cooling: 'chłodzi', idle: 'czeka', fan: 'wentylator', drying: 'osusza' }[a.hvac_action]]
      .filter(Boolean).join(' ');
  } else if (domain === 'media_player') {
    title = `${name} ${st.state === 'off' ? '' : 'włączony'}`.trim();
    sub = a.app_name || a.source || a.media_title || stateText(hass, st);
  } else if (domain === 'vacuum') {
    sub = [stateText(hass, st), a.battery_level != null && `${a.battery_level}%`].filter(Boolean).join(' · ');
  }
  return [{ key: id, entity: id, icon: conf.icon || a.icon || 'mdi:information-outline', color: conf.color ? colorOf(conf.color) : null,
    title: conf.title || title, sub: conf.sub || sub }];
}

const STYLE = BASE + `
  :host { padding: 4px 2px 0; }
  .top { display:flex; align-items:flex-end; justify-content:space-between; gap:16px; }
  .date { font-size:.85em; color: var(--h-muted); }
  .date::first-letter { text-transform: uppercase; }
  h1 { margin:2px 0 0; font-size: clamp(1.6em, 4vw, 2.3em); font-weight:700; letter-spacing:-.035em; line-height:1.1; }
  .summary { margin-top:4px; font-size:.88em; color: var(--h-muted); }
  .clock { font-size: clamp(2.6em, 7vw, 4em); font-weight:300; letter-spacing:-.04em; line-height:1; font-variant-numeric: tabular-nums; }
  .chips { display:flex; gap:10px; overflow-x:auto; margin: 16px -2px 0; padding: 2px 2px 10px; scrollbar-width:none; scroll-snap-type:x proximity; }
  .chips::-webkit-scrollbar { display:none; }
  .chip { ${TILE} border-radius:999px; display:flex; align-items:center; gap:10px; padding:6px 8px 6px 6px; flex:none; max-width:300px;
          cursor:pointer; scroll-snap-align:start; transition: transform .12s; }
  .chip:active { transform: scale(.97); }
  .chip .dot.img { background-size:cover; background-position:center; }
  .chip .txt { min-width:0; padding-right:6px; }
  .chip b { display:block; font-size:.82em; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  .chip small { display:block; font-size:.72em; color: var(--h-muted); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:200px; }
  .chip .act { width:30px; height:30px; border-radius:50%; flex:none; display:flex; align-items:center; justify-content:center;
               background: rgba(127,127,127,.12); }
  .chip .act:hover { background: rgba(127,127,127,.22); }
  .chip .act ha-icon { --mdc-icon-size:17px; }
  .chips:empty { display:none; }
  @media (max-width: 500px) { .top { align-items:flex-start; flex-direction:column-reverse; gap:4px; } .clock { font-size:2.2em; } }
`;

const DEFAULT_CHIPS = [{ type: 'lights' }, { type: 'media' }];

if (typeof HTMLElement !== 'undefined' && !customElements.get('home-header-card')) {
  class HomeHeaderCard extends HomeCard {
    static getStubConfig() {
      return { chips: DEFAULT_CHIPS };
    }

    connectedCallback() {
      clearInterval(this._timer);
      this._timer = setInterval(() => this._tick(), 15000);
    }

    disconnectedCallback() {
      clearInterval(this._timer);
    }

    getCardSize() {
      return 3;
    }

    getGridOptions() {
      return { columns: 'full', rows: 'auto' };
    }

    // Header text depends on many entities (all lights): redraw on any change, it is cheap.
    render() {
      this.shadowRoot.innerHTML = `<style>${STYLE}</style>
        <div class="top">
          <div><div class="date"></div><h1></h1><div class="summary"></div></div>
          <div class="clock"></div>
        </div>
        <div class="chips"></div>`;
      this.update();
    }

    _tick() {
      if (this._hass && this.shadowRoot.firstChild) this.update();
    }

    update() {
      const hass = this._hass;
      const c = this._config;
      const now = new Date();
      const $ = (s) => this.shadowRoot.querySelector(s);
      $('.date').textContent = now.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
      const user = c.name || (hass.user && hass.user.name ? hass.user.name.split(' ')[0] : '');
      $('h1').textContent = `${greeting(now.getHours())}${user ? `, ${user}` : ''}.`;
      const lightConf = (c.chips || DEFAULT_CHIPS).find((x) => x.type === 'lights');
      const on = lightsOnList(hass, (lightConf && lightConf.entities) || c.lights);
      $('.summary').textContent = c.summary || (on.length ? `${on.length} ${plural(on.length, ...LIGHT_WORDS)}` : 'Wszystkie światła zgaszone');
      $('.clock').textContent = c.clock === false ? '' : clock(now);

      const chips = (c.chips || DEFAULT_CHIPS).flatMap((conf) => chipFor(hass, typeof conf === 'string' ? { entity: conf } : conf, now.getTime()));
      const key = JSON.stringify(chips);
      if (key === this._key) return;
      this._key = key;
      const host = $('.chips');
      paint(host, chips.map((ch, i) => `
        <div class="chip" data-i="${i}" role="button" tabindex="0">
          <span class="dot ${ch.on ? 'on' : ''} ${ch.image ? 'img' : ''}" style="${ch.image ? `--dot:center/cover url(&quot;${escapeHtml(ch.image)}&quot;)` : ch.color ? `--dot:${escapeHtml(ch.color)};color:#fff` : ''}">${ch.image ? '' : `<ha-icon icon="${escapeHtml(ch.icon)}"></ha-icon>`}</span>
          <span class="txt"><b>${escapeHtml(ch.title)}</b><small>${escapeHtml(ch.sub || '')}</small></span>
          ${ch.action ? `<button class="act" title="${escapeHtml(ch.action.title)}"><ha-icon icon="${ch.action.icon}"></ha-icon></button>` : ''}
        </div>`).join(''));
      host.querySelectorAll('.chip').forEach((el) => {
        const ch = chips[Number(el.dataset.i)];
        listen(el, 'click', () => ch.entity && moreInfo(this, ch.entity));
        const act = el.querySelector('.act');
        if (act) listen(act, 'click', (e) => {
          e.stopPropagation();
          ch.action.calls.forEach(([d, s, data, target]) => this.call(d, s, data, target));
        });
      });
    }
  }
  customElements.define('home-header-card', HomeHeaderCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'home-header-card', name: 'Home – nagłówek', description: 'Powitanie, zegar i chipy wszystkiego, co teraz działa' });
}
