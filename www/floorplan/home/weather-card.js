// Weather: now (big), the next hours in a strip and the next days as temperature bars.
import { BASE, HomeCard, escapeHtml, moreInfo } from './common.js';
import { WEATHER_PIGMENT } from '../pigment.js';
import { LEAD_WEATHER, addLead, dropLead } from './pages.js';

export const CONDITIONS = {
  'clear-night': ['Bezchmurnie', 'mdi:weather-night', '#7c86d8'],
  cloudy: ['Pochmurno', 'mdi:weather-cloudy', '#9aa4b2'],
  exceptional: ['Uwaga', 'mdi:alert-circle-outline', '#ef4444'],
  fog: ['Mgła', 'mdi:weather-fog', '#9aa4b2'],
  hail: ['Grad', 'mdi:weather-hail', '#60a5fa'],
  lightning: ['Burza', 'mdi:weather-lightning', '#8b5cf6'],
  'lightning-rainy': ['Burza z deszczem', 'mdi:weather-lightning-rainy', '#8b5cf6'],
  partlycloudy: ['Częściowe zachmurzenie', 'mdi:weather-partly-cloudy', '#f5a524'],
  pouring: ['Ulewa', 'mdi:weather-pouring', '#3b82f6'],
  rainy: ['Deszcz', 'mdi:weather-rainy', '#3b82f6'],
  snowy: ['Śnieg', 'mdi:weather-snowy', '#7dd3fc'],
  'snowy-rainy': ['Deszcz ze śniegiem', 'mdi:weather-snowy-rainy', '#7dd3fc'],
  sunny: ['Słonecznie', 'mdi:weather-sunny', '#f5a524'],
  windy: ['Wietrznie', 'mdi:weather-windy', '#9aa4b2'],
  'windy-variant': ['Wietrznie', 'mdi:weather-windy-variant', '#9aa4b2'],
};
export const condition = (c) => CONDITIONS[c] || [c || '', 'mdi:weather-cloudy', '#9aa4b2'];

// Quiet icons: the sun in its own colour, everything else in the text colour.
const iconColor = (c, colors) => (colors ? condition(c)[2] : ['sunny', 'partlycloudy'].includes(c) ? 'var(--home-sun, #f2b544)' : 'var(--h-muted)');

const num = (v) => (Math.round(v * 10) / 10).toLocaleString('pl-PL');
const DAYS = ['Nd', 'Pn', 'Wt', 'Śr', 'Cz', 'Pt', 'So'];

// Days → rows with the bar's place on the week's scale (0–100 %).
export function dailyRows(forecast, today = new Date()) {
  const days = (forecast || []).filter((d) => typeof d.temperature === 'number');
  if (!days.length) return [];
  const lows = days.map((d) => (typeof d.templow === 'number' ? d.templow : d.temperature));
  const min = Math.min(...lows);
  const max = Math.max(...days.map((d) => d.temperature));
  const span = Math.max(1, max - min);
  return days.map((d, i) => {
    const date = new Date(d.datetime);
    const low = lows[i];
    const sameDay = date.toDateString() === today.toDateString();
    return {
      label: sameDay ? 'Dziś' : DAYS[date.getDay()],
      condition: d.condition, high: Math.round(d.temperature), low: Math.round(low),
      precipitation: d.precipitation || 0,
      from: ((low - min) / span) * 100, to: ((d.temperature - min) / span) * 100,
    };
  });
}

export function hourlyItems(forecast, count = 8) {
  return (forecast || []).slice(0, count).map((h, i) => ({
    label: i === 0 ? 'Teraz' : String(new Date(h.datetime).getHours()).padStart(2, '0'),
    condition: h.condition, temp: Math.round(h.temperature), precipitation: h.precipitation || 0,
  }));
}

// Bar colour along the temperature: cold blue → mild teal → warm orange.
export function tempColor(t) {
  // Kept for the `colors: true` option; by default bars use the accent only.
  if (t <= 0) return '#60a5fa';
  if (t <= 10) return '#2dd4bf';
  if (t <= 20) return '#a3e635';
  if (t <= 27) return '#fbbf24';
  return '#f97316';
}

const STYLE = BASE + `
  .card { display:grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 22px; }
  .now { display:flex; align-items:center; gap:14px; cursor:pointer; }
  .now .big { --mdc-icon-size: 60px; }
  .temp { font-size: 3.2em; font-weight: 300; letter-spacing: -.05em; line-height: 1; }
  .cond { font-weight: 600; font-size: .95em; margin-top: 4px; }
  .hl { font-size: .78em; color: var(--h-muted); }
  .facts { display:flex; gap:6px; flex-wrap:wrap; margin: 14px 0 12px; }
  .facts span { display:flex; align-items:center; gap:4px; font-size:.75em; padding: 4px 9px; border-radius: 999px; background: rgba(127,127,127,.1); }
  .facts ha-icon { --mdc-icon-size:14px; opacity:.7; }
  .hours { display:grid; grid-template-columns: repeat(8, minmax(0,1fr)); gap: 2px; padding: 10px 6px; border-radius: 16px; background: var(--home-tile, rgba(127,127,127,.07)); }
  .hour { display:flex; flex-direction:column; align-items:center; gap:4px; font-size:.72em; }
  .hour .h { color: var(--h-muted); }
  .hour ha-icon { --mdc-icon-size: 18px; }
  .hour .p { font-size:.92em; color: var(--h-muted); min-height: 9px; }
  .hour .t { font-weight: 600; }
  .days { display:flex; flex-direction:column; justify-content:space-between; gap: 6px; }
  .day { display:grid; grid-template-columns: 42px 22px 44px 28px 1fr 28px; align-items:center; gap: 8px; font-size: .82em; }
  .day .l { font-weight: 600; }
  .day ha-icon { --mdc-icon-size: 18px; }
  .day .p { font-size: .7em; color: var(--h-muted); }
  .day .lo { color: var(--h-muted); text-align:right; }
  .day .hi { font-weight: 600; }
  .track { position:relative; height: 5px; border-radius: 3px; background: rgba(127,127,127,.14); }
  .range { position:absolute; top:0; bottom:0; border-radius: 3px; }
  .empty { color: var(--h-muted); font-size: .8em; }
  /* days: 0 → today only, compact: now and the facts in one row, the hours under them */
  .card.today { grid-template-columns: 1fr; padding: 14px 16px; }
  .card.today .days { display:none; }
  .card.today > div:first-child { display:grid; grid-template-columns: minmax(0,1fr) auto; grid-template-areas: "now facts" "hours hours"; align-items:center; column-gap:10px; }
  .card.today .now { grid-area: now; gap:10px; }
  .card.today .now .big { --mdc-icon-size: 42px; }
  .card.today .temp { font-size: 2.3em; }
  .card.today .cond { font-size: .85em; margin-top:2px; }
  .card.today .hl { font-size: .72em; }
  .card.today .facts { grid-area: facts; flex-direction:column; align-items:flex-end; gap:3px; margin:0; }
  .card.today .facts span { background:none; padding:0; font-size:.72em; color: var(--h-muted); }
  .card.today .hours { grid-area: hours; margin-top:10px; padding: 7px 4px; border-radius: 14px; gap:0; }
  .card.today .hour { gap:2px; font-size:.68em; }
  .card.today .hour ha-icon { --mdc-icon-size: 16px; }
  .card.today .hour .p { min-height:0; }
  @container (max-width: 560px) { .card { grid-template-columns: 1fr; } }
  :host { container-type: inline-size; }
` + WEATHER_PIGMENT + LEAD_WEATHER;

if (typeof HTMLElement !== 'undefined' && !customElements.get('home-weather-card')) {
  class HomeWeatherCard extends HomeCard {
    static getStubConfig(hass) {
      const w = Object.keys((hass && hass.states) || {}).find((id) => id.startsWith('weather.'));
      return { entity: w || 'weather.home' };
    }

    validate(config) {
      if (!config.entity || !config.entity.startsWith('weather.')) throw new Error('Podaj encję weather.* w `entity`');
    }

    getCardSize() {
      return 5;
    }

    getGridOptions() {
      return { columns: 'full', rows: 'auto' };
    }

    watched() {
      return [this._config.entity];
    }

    connectedCallback() {
      addLead(this);
      if (this._hass) this._subscribe();
    }

    disconnectedCallback() {
      dropLead(this);
      this._unsubscribe();
    }

    _unsubscribe() {
      (this._subs || []).forEach((p) => Promise.resolve(p).then((un) => typeof un === 'function' && un()).catch(() => {}));
      this._subs = null;
    }

    // Forecasts come by subscription since HA 2023.9; the old `forecast` attribute is the fallback.
    _subscribe() {
      if (this._subs || !this._hass || !this._hass.connection || !this.isConnected) return;
      this._forecast = this._forecast || {};
      this._subs = ['hourly', 'daily'].map((type) => this._hass.connection.subscribeMessage((msg) => {
        this._forecast[type] = msg.forecast || [];
        this.update();
      }, { type: 'weather/subscribe_forecast', forecast_type: type, entity_id: this._config.entity }).catch(() => null));
    }

    render() {
      this.shadowRoot.innerHTML = `<style>${STYLE}</style>
        <div class="card">
          <div>
            <div class="now"><ha-icon class="big"></ha-icon><div><div class="temp"></div><div class="cond"></div><div class="hl"></div></div></div>
            <div class="facts"></div>
            <div class="hours"></div>
          </div>
          <div class="days"></div>
        </div>`;
      this.shadowRoot.querySelector('.card').classList.toggle('today', this._config.days === 0);
      this.shadowRoot.querySelector('.now').addEventListener('click', () => moreInfo(this, this._config.entity));
      this._subscribe();
      this.update();
    }

    update() {
      const root = this.shadowRoot;
      if (!root.querySelector('.card')) return;
      const st = this._hass.states[this._config.entity];
      if (!st) {
        root.querySelector('.cond').textContent = 'Brak encji pogody';
        return;
      }
      const a = st.attributes;
      const [label, icon] = condition(st.state);
      const fc = this._forecast || {};
      const daily = fc.daily || a.forecast || [];
      const hourly = fc.hourly || [];
      const rows = dailyRows(daily.slice(0, this._config.days === 0 ? 1 : this._config.days || 6));
      const big = root.querySelector('.big');
      big.setAttribute('icon', icon);
      big.style.color = iconColor(st.state, this._config.colors);
      root.querySelector('.temp').textContent = `${Math.round(a.temperature)}°`;
      root.querySelector('.cond').textContent = label;
      root.querySelector('.hl').textContent = rows[0] ? `max ${rows[0].high}° · min ${rows[0].low}°${rows[0].precipitation ? ` · opady ${num(rows[0].precipitation)} mm` : ''}` : '';
      const facts = [
        a.wind_speed != null && ['mdi:weather-windy', `${Math.round(a.wind_speed)} ${a.wind_speed_unit || 'km/h'}`],
        a.humidity != null && ['mdi:water-percent', `${Math.round(a.humidity)}%`],
        a.uv_index != null && ['mdi:white-balance-sunny', `UV ${a.uv_index}`],
        a.pressure != null && ['mdi:gauge', `${Math.round(a.pressure)} ${a.pressure_unit || 'hPa'}`],
      ].filter(Boolean).slice(0, 3);
      root.querySelector('.facts').innerHTML = facts.map(([i, t]) => `<span><ha-icon icon="${i}"></ha-icon>${escapeHtml(t)}</span>`).join('');
      const hours = hourlyItems(hourly, this._config.hours || (this._config.days === 0 ? 10 : 8));
      const hoursEl = root.querySelector('.hours');
      hoursEl.style.display = hours.length ? '' : 'none';
      hoursEl.style.gridTemplateColumns = `repeat(${hours.length || 1}, minmax(0,1fr))`;
      hoursEl.innerHTML = hours.map((h) => {
        const [, ic] = condition(h.condition);
        return `<div class="hour"><span class="h">${h.label}</span><ha-icon icon="${ic}" style="color:${iconColor(h.condition, this._config.colors)}"></ha-icon>
          <span class="p">${h.precipitation ? num(h.precipitation) : ''}</span><span class="t">${h.temp}°</span></div>`;
      }).join('');
      root.querySelector('.days').innerHTML = rows.length ? rows.map((d) => {
        const [, ic] = condition(d.condition);
        const bar = this._config.colors ? `linear-gradient(90deg,${tempColor(d.low)},${tempColor(d.high)})`
          : 'linear-gradient(90deg, color-mix(in srgb, var(--h-accent) 45%, transparent), var(--h-accent))';
        return `<div class="day"><span class="l">${d.label}</span><ha-icon icon="${ic}" style="color:${iconColor(d.condition, this._config.colors)}"></ha-icon>
          <span class="p">${d.precipitation ? `${num(d.precipitation)} mm` : ''}</span><span class="lo">${d.low}°</span>
          <span class="track"><span class="range" style="left:${d.from}%;right:${100 - d.to}%;background:${bar}"></span></span>
          <span class="hi">${d.high}°</span></div>`;
      }).join('') : '<div class="empty">Prognoza się ładuje…</div>';
    }
  }
  customElements.define('home-weather-card', HomeWeatherCard);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: 'home-weather-card', name: 'Home – pogoda', description: 'Teraz, godziny i dni z paskami temperatur' });
}
