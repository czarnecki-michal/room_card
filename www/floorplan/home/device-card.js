// Device card: the floorplan's device popup (dishwasher, vacuum, climate, purifier, light, speaker…)
// shown inline as a dashboard card.
import { BASE, HomeCard } from './common.js';
import { moduleFor } from '../modules/registry.js';

const STYLE = BASE + `
  .card { padding: 16px 18px 18px; }
  .card > * { display:block; }
`;

// What a module expects from the card that opens its popup.
function hostFor(card) {
  return {
    openPopup(el) {
      card._mount(el);
      return true;
    },
    closePopup() {},
    planRooms: [],
    planBounds: null,
    setRoomPicker() {},
    highlightRooms() {},
    setOptimistic() {},
    get _config() { return { entities: card._config.speakers || [{ entity: card._config.entity }] }; },
    get maEntryId() { return card._config.ma_config_entry_id || null; },
  };
}

if (typeof HTMLElement !== 'undefined' && !customElements.get('home-device-card')) {
  class HomeDeviceCard extends HomeCard {
    static getStubConfig(hass) {
      const id = Object.keys((hass && hass.states) || {}).find((e) => /^(vacuum|climate|fan|humidifier)\./.test(e));
      return { entity: id || 'vacuum.robot' };
    }

    validate(config) {
      if (!config.entity) throw new Error('Podaj `entity`');
    }

    getCardSize() {
      return 5;
    }

    render() {
      this.shadowRoot.innerHTML = `<style>${STYLE}</style><div class="card"></div>`;
      this._content = null;
      const conf = { ...this._config };
      delete conf.type;
      const mod = moduleFor(conf);
      const stateObj = this._hass.states[conf.entity];
      // The full view: a light's is behind its hold (its tap only turns it on / off).
      const ctx = { hass: this._hass, conf, stateObj, card: hostFor(this), anchor: null };
      if (mod.hold) mod.hold(ctx);
      else mod.tap(ctx);
      if (!this._content) this.shadowRoot.querySelector('.card').textContent = `Brak widoku dla ${conf.entity}`;
    }

    _mount(el) {
      this._content = el;
      this.shadowRoot.querySelector('.card').replaceChildren(el);
      // The popup keeps room for its close button: not needed in a card.
      const fix = () => {
        if (!el.shadowRoot || el.shadowRoot.querySelector('style[data-card]')) return;
        const s = document.createElement('style');
        s.dataset.card = '';
        s.textContent = '.head { margin-right:0 !important; }';
        el.shadowRoot.appendChild(s);
      };
      fix();
      requestAnimationFrame(fix);
    }

    update() {
      if (this._content) this._content.hass = this._hass;
    }
  }
  customElements.define('home-device-card', HomeDeviceCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'home-device-card', name: 'Home – urządzenie', description: 'Pełne sterowanie urządzeniem: zmywarka, odkurzacz, grzejnik, oczyszczacz, światło' });
}
