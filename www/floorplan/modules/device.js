// Other entities of the same device (sensors, switches, selects), found through the entity registry
// HA's frontend keeps in hass.entities / hass.devices. Lets popups show e.g. PM2.5, filter life,
// water level, child lock or LED brightness without configuring each entity.
import { escapeHtml } from '../plan-render.js';
import { on } from '../paint.js';

const SENSOR_ICONS = {
  pm25: 'mdi:blur', pm10: 'mdi:blur-linear', aqi: 'mdi:air-filter', humidity: 'mdi:water-percent',
  temperature: 'mdi:thermometer', carbon_dioxide: 'mdi:molecule-co2', volatile_organic_compounds: 'mdi:chemical-weapon',
};

export function deviceName(hass, entityId) {
  const reg = hass && hass.entities && hass.entities[entityId];
  const dev = reg && reg.device_id && hass.devices && hass.devices[reg.device_id];
  return dev ? dev.name_by_user || dev.name || '' : '';
}

// Friendly name without the device's name in front: "Klarta Child lock" -> "Child lock".
export function shortName(hass, entityId, devName) {
  const st = hass.states[entityId];
  const full = (st && st.attributes.friendly_name) || entityId;
  if (devName && full.toLowerCase().startsWith(devName.toLowerCase() + ' ')) {
    const rest = full.slice(devName.length + 1);
    return rest.charAt(0).toUpperCase() + rest.slice(1);
  }
  return full;
}

// { sensors, switches, selects } of the device `entityId` belongs to, plus `extra` entity ids.
export function deviceSiblings(hass, entityId, extra = []) {
  const out = { sensors: [], switches: [], selects: [], buttons: [] };
  if (!hass) return out;
  const reg = hass.entities || {};
  const mine = reg[entityId];
  const ids = new Set(extra || []);
  if (mine && mine.device_id) {
    for (const [id, e] of Object.entries(reg)) {
      if (id !== entityId && e.device_id === mine.device_id && !e.hidden) ids.add(id);
    }
  }
  const devName = deviceName(hass, entityId);
  const diag = (id) => (reg[id] && reg[id].entity_category === 'diagnostic' ? 1 : 0);
  for (const id of [...ids].sort((a, b) => diag(a) - diag(b) || a.localeCompare(b))) {
    const st = hass.states[id];
    if (!st || st.state === 'unavailable') continue;
    const domain = id.split('.')[0];
    const name = shortName(hass, id, devName);
    if (domain === 'sensor' || domain === 'binary_sensor') {
      const dc = st.attributes.device_class;
      out.sensors.push({ id, name, value: st.state, unit: st.attributes.unit_of_measurement || '', deviceClass: dc || null,
        icon: st.attributes.icon || SENSOR_ICONS[dc] || 'mdi:information-outline' });
    } else if (domain === 'switch') {
      out.switches.push({ id, name, on: st.state === 'on' });
    } else if (domain === 'select') {
      out.selects.push({ id, name, value: st.state, options: st.attributes.options || [] });
    } else if (domain === 'button') {
      out.buttons.push({ id, name });
    }
  }
  return out;
}

const OPTION_NAMES = { bright: 'Jasno', dim: 'Przygaszone', off: 'Wył.', on: 'Wł.', low: 'Niski', medium: 'Średni', high: 'Wysoki', auto: 'Auto' };
export const optionName = (o) => OPTION_NAMES[String(o).toLowerCase()] || o;

export const findSensor = (sib, deviceClass) => sib.sensors.find((x) => x.deviceClass === deviceClass) || null;

const fmtValue = (s) => {
  const n = Number(s.value);
  const v = Number.isFinite(n) && s.value !== '' ? String(Math.round(n * 10) / 10) : s.value;
  return `${escapeHtml(v)}${s.unit ? `<small>${s.unit === '%' ? '' : ' '}${escapeHtml(s.unit)}</small>` : ''}`;
};

export const SIBLING_STYLE = `
  .tiles { display:grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap:8px; }
  .tile { background: color-mix(in srgb, var(--primary-text-color, #e6e9ee) 5%, transparent); border-radius:12px; padding:8px 10px; min-width:0; }
  .tile .v { font-size:1.05rem; font-weight:500; white-space:nowrap; }
  .tile .v small { font-size:.72rem; opacity:.7; font-weight:400; }
  .tile .n { font-size:.72rem; opacity:.6; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:flex; gap:4px; align-items:center; }
  .tile .n ha-icon { --mdc-icon-size:14px; }
  .opts { display:flex; flex-direction:column; gap:6px; }
  .opt { min-height:38px; display:flex; align-items:center; justify-content:space-between; gap:10px; font-size:.85rem; }
  .opt .power { transform: scale(.8); transform-origin: right center; }
  .sel { margin-top:4px; }
  .sel .nm { font-size:.8rem; opacity:.75; margin-bottom:4px; }
`;

export function siblingsHtml(sib, { skipSensors = [] } = {}) {
  const sensors = sib.sensors.filter((s) => !skipSensors.includes(s.id)).slice(0, 6);
  const parts = [];
  if (sensors.length) {
    parts.push(`<div class="label">Odczyty</div><div class="tiles">${sensors
      .map((s) => `<div class="tile" data-sensor="${escapeHtml(s.id)}"><div class="v">${fmtValue(s)}</div>
        <div class="n"><ha-icon icon="${escapeHtml(s.icon)}"></ha-icon>${escapeHtml(s.name)}</div></div>`)
      .join('')}</div>`);
  }
  if (sib.switches.length || sib.selects.length) {
    parts.push(`<div class="label">Ustawienia</div><div class="opts">${sib.switches
      .map((s) => `<div class="opt"><span>${escapeHtml(s.name)}</span>
        <button class="power ${s.on ? 'on' : ''}" data-switch="${escapeHtml(s.id)}" aria-label="${escapeHtml(s.name)}"></button></div>`)
      .join('')}${sib.selects
      .map((s) => `<div class="sel"><div class="nm">${escapeHtml(s.name)}</div><div class="chips">${s.options
        .map((o) => `<button data-select="${escapeHtml(s.id)}" data-option="${escapeHtml(o)}" class="${o === s.value ? 'on' : ''}">${escapeHtml(optionName(o))}</button>`)
        .join('')}</div></div>`)
      .join('')}</div>`);
  }
  return parts.join('');
}

export function bindSiblings(root, call) {
  root.querySelectorAll('button[data-switch]').forEach((b) =>
    on(b, 'click', () => call('switch', b.classList.contains('on') ? 'turn_off' : 'turn_on', { entity_id: b.dataset.switch })));
  root.querySelectorAll('button[data-select]').forEach((b) =>
    on(b, 'click', () => call('select', 'select_option', { entity_id: b.dataset.select, option: b.dataset.option })));
}
