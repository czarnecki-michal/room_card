// "Needs attention" strip: one chip per alert whose condition holds now; the card hides when none do.
import { BASE, HomeCard, escapeHtml, nameOf, moreInfo, navigate, bindPress } from './common.js';
import { targetPath } from './dock-card.js';
import { ALERTS_PIGMENT } from '../pigment.js';

const STYLE = BASE + `
  :host([hidden]) { display:none; }
  .strip { display:flex; flex-wrap:wrap; gap:8px; }
  .chip { display:flex; align-items:center; gap:9px; min-height:44px; box-sizing:border-box; padding:5px 14px 5px 5px;
          border-radius:22px; background: var(--ha-card-background, var(--card-background-color, #fff));
          border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, rgba(0,0,0,.06)));
          -webkit-backdrop-filter: blur(18px) saturate(1.4); backdrop-filter: blur(18px) saturate(1.4);
          cursor:pointer; user-select:none; font-size:.9em; }
  .chip .dot { width:34px; height:34px; color: var(--c, var(--h-accent-text, var(--h-accent)));
               background: color-mix(in srgb, var(--c, var(--h-accent)) 18%, transparent); }
  .chip b { font-weight:600; }
  .chip.warn { --c: #e0892b; }
  .chip.bad { --c: #e05555; }
  .chip:focus-visible { outline:2px solid var(--h-accent); outline-offset:2px; }
` + ALERTS_PIGMENT;

const NUMERIC = (v) => (v === '' || v == null ? NaN : Number(v));

// Whether `alert` holds for the entity's state now.
export function alertActive(alert, stateObj) {
  if (!stateObj) return false;
  // No reading is not a problem by itself, unless the alert asks for exactly that (`state: unavailable`).
  const asked = !alert.attribute && [].concat(alert.state ?? []).map(String).includes(stateObj.state);
  if (['unavailable', 'unknown'].includes(stateObj.state) && !asked) return false;
  const raw = alert.attribute ? stateObj.attributes[alert.attribute] : stateObj.state;
  const want = alert.state != null ? [].concat(alert.state).map((s) => String(s).toLowerCase()) : null;
  if (want && !want.includes(String(raw).toLowerCase())) return false;
  const notWant = alert.state_not != null ? [].concat(alert.state_not).map((s) => String(s).toLowerCase()) : null;
  if (notWant && notWant.includes(String(raw).toLowerCase())) return false;
  const n = NUMERIC(raw);
  if (alert.above != null && !(n > Number(alert.above))) return false;
  if (alert.below != null && !(n < Number(alert.below))) return false;
  return true;
}

// The chip's text: `{name}`, `{state}` and `{attr.<x>}` are filled in.
export function alertText(hass, alert, stateObj) {
  const tpl = alert.text || '{name}: {state}';
  return tpl.replace(/\{(name|state|attr\.([\w]+))\}/g, (_, k, attr) => {
    if (k === 'name') return nameOf(hass, alert);
    if (k === 'state') {
      const v = stateObj.state;
      const n = Number(v);
      return Number.isFinite(n) && String(v).includes('.') ? String(Math.round(n)) : v;
    }
    const a = stateObj.attributes[attr];
    return a == null ? '' : String(a);
  });
}

if (typeof HTMLElement !== 'undefined' && !customElements.get('home-alerts-card')) {
  class HomeAlertsCard extends HomeCard {
    static getStubConfig() {
      return { alerts: [{ entity: 'todo.lista_zakupow', above: 0, icon: 'mdi:cart-outline', text: 'Zakupy: {state}' }] };
    }

    validate(config) {
      if (!Array.isArray(config.alerts) || !config.alerts.every((a) => a && a.entity)) throw new Error('Podaj `alerts`: listę z polem `entity`');
    }

    getCardSize() {
      return this.hidden ? 0 : 1;
    }

    getGridOptions() {
      return { columns: 'full' };
    }

    watched() {
      return this._config.alerts.map((a) => a.entity);
    }

    render() {
      this.shadowRoot.innerHTML = `<style>${STYLE}</style><div class="strip" role="list"></div>`;
      this._key = null;
      this.update();
    }

    update() {
      const hass = this._hass;
      const shown = this._config.alerts
        .map((a) => ({ a, st: hass.states[a.entity] }))
        .filter(({ a, st }) => alertActive(a, st))
        .map(({ a, st }) => ({ a, text: alertText(hass, a, st) }));
      const key = JSON.stringify(shown.map((s) => [s.a.entity, s.text]));
      if (key === this._key) return;
      this._key = key;
      this.hidden = !shown.length && !this._config.show_empty;
      if (this._config.show_empty && !shown.length) {
        this.shadowRoot.querySelector('.strip').innerHTML = '<span class="muted">Wszystko w porządku</span>';
        return;
      }
      const strip = this.shadowRoot.querySelector('.strip');
      strip.innerHTML = shown.map(({ a, text }, i) => `<div class="chip ${a.level === 'bad' ? 'bad' : a.level === 'warn' ? 'warn' : ''}" role="listitem" tabindex="0" data-i="${i}">
        <span class="dot"><ha-icon icon="${escapeHtml(a.icon || 'mdi:alert-circle-outline')}"></ha-icon></span><b>${escapeHtml(text)}</b></div>`).join('');
      strip.querySelectorAll('.chip').forEach((el) => {
        const { a } = shown[Number(el.dataset.i)];
        const tap = () => {
          const path = a.navigation_path || a.path;
          if (path) navigate(targetPath(path, location.pathname));
          else moreInfo(this, a.entity);
        };
        bindPress(el, tap, () => moreInfo(this, a.entity));
        el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(); } });
      });
    }
  }
  customElements.define('home-alerts-card', HomeAlertsCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'home-alerts-card', name: 'Home – co wymaga uwagi', description: 'Pasek alertów: widoczny tylko, gdy coś wymaga uwagi' });
}
