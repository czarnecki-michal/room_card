// Small buttons to the rooms, for the first screen of a phone: it finds the room cards of the view by itself.
import { BASE, TILE, HomeCard, escapeHtml, roomColor, isActive, ids } from './common.js';
import { paint } from '../paint.js';
import { pigmentOf, SHORTCUTS_PIGMENT } from '../pigment.js';
import { roomList, goToRoom, LEAD_SHORTCUTS, addLead, dropLead } from './pages.js';

const STYLE = `${BASE}
  :host([hidden]) { display:none; }
  nav { display:flex; gap:8px; }
  button { ${TILE} position:relative; flex:1 1 0; min-width:0; height:52px; border-radius:18px; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:3px; padding:0 4px; transition: transform .12s; }
  button:active { transform:scale(.96); }
  button ha-icon { --mdc-icon-size:21px; color: var(--c); }
  button span { max-width:100%; font-size:.68em; font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
  button i { position:absolute; top:7px; left:calc(50% + 13px); width:6px; height:6px; border-radius:50%; background: var(--h-accent); }
` + SHORTCUTS_PIGMENT + LEAD_SHORTCUTS;

if (typeof HTMLElement !== 'undefined' && !customElements.get('home-shortcuts-card')) {
  class HomeShortcutsCard extends HomeCard {
    static getStubConfig() {
      return {};
    }

    getCardSize() {
      return 1;
    }

    getGridOptions() {
      return { columns: 'full' };
    }

    connectedCallback() {
      addLead(this);
      // Home Assistant puts the room cards in one by one, some after this one.
      this._timer = setInterval(() => this._config && this._hass && this.update(), 1000);
      this._resize = () => this._config && this._hass && this.update();
      window.addEventListener('resize', this._resize);
    }

    disconnectedCallback() {
      dropLead(this);
      clearInterval(this._timer);
      window.removeEventListener('resize', this._resize);
    }

    render() {
      this.shadowRoot.addEventListener('click', this._onClick ||= (e) => {
        const b = e.target.closest('button');
        if (b) goToRoom(this._rooms[Number(b.dataset.i)]);
      });
      this.update();
    }

    update() {
      this._rooms = roomList();
      // A computer shows all the rooms anyway (`always: true` keeps the buttons there).
      const hide = !this._rooms.length || (window.innerWidth >= 768 && window.innerHeight > 480 && !this._config.always);
      if (this.hidden !== hide) {
        this.hidden = hide;
        this.dispatchEvent(new CustomEvent('card-visibility-changed', { detail: { value: !hide }, bubbles: true, composed: true }));
      }
      if (hide) return;
      const html = `<style>${STYLE}</style><nav aria-label="Pokoje">${this._rooms.map((el, i) => {
        const c = el._config;
        const [deep, tint] = pigmentOf(c.color);
        const lit = ids(c.lights).some((id) => isActive(this._hass.states[id]));
        return `<button data-i="${i}" style="--deep:${escapeHtml(deep)};--tint:${escapeHtml(tint)};--c:${escapeHtml(roomColor(c.color) || 'inherit')}" aria-label="${escapeHtml(c.name || 'Pokój')}${lit ? ', świeci się' : ''}">
          <ha-icon icon="${escapeHtml(c.icon || 'mdi:door')}"></ha-icon><span>${escapeHtml(c.name || 'Pokój')}</span>${lit ? '<i></i>' : ''}</button>`;
      }).join('')}</nav>`;
      if (html === this._html && this.shadowRoot.querySelector('nav')) return;
      this._html = html;
      paint(this.shadowRoot, html);
    }
  }
  customElements.define('home-shortcuts-card', HomeShortcutsCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'home-shortcuts-card', name: 'Home – skróty do pokoi', description: 'Małe przyciski, które na telefonie przewijają do karty pokoju', preview: false });
}
