// Rooms and what is in them: which room an entity belongs to, room temperatures.
import { pointInPolygon } from './labels.js';

function segDist([px, py], [ax, ay], [bx, by]) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

// Id of the room containing (x, y); a point just outside every room (an icon on a wall)
// goes to the nearest room within `tol` cm. null when nothing is close.
export function roomAt(rooms, x, y, tol = 60) {
  let best = null;
  let bestD = tol;
  for (const r of rooms || []) {
    if (!r.points || r.points.length < 3) continue;
    if (pointInPolygon([x, y], r.points)) return r.id;
    for (let i = 0; i < r.points.length; i++) {
      const d = segDist([x, y], r.points[i], r.points[(i + 1) % r.points.length]);
      if (d < bestD) {
        bestD = d;
        best = r.id;
      }
    }
  }
  return best;
}

const fmtNum = (v, digits) => {
  const k = 10 ** digits;
  return String(Math.round(v * k) / k).replace('.', ',');
};

function reading(stateObj, attr, digits, defUnit) {
  if (!stateObj) return null;
  const a = stateObj.attributes || {};
  const domain = String(stateObj.entity_id || '').split('.')[0];
  const fromAttr = ['climate', 'humidifier', 'weather', 'fan'].includes(domain);
  const raw = fromAttr ? a[attr] : stateObj.state;
  const v = Number(raw);
  if (raw === null || raw === undefined || raw === '' || !Number.isFinite(v)) return null;
  const unit = fromAttr ? defUnit : a.unit_of_measurement || defUnit;
  return `${fmtNum(v, digits)}${unit === '%' ? ' %' : ` ${unit}`}`;
}

// Room temperature: a sensor's state or a thermostat's current_temperature, as "21,3 °C".
export function temperatureText(stateObj) {
  return reading(stateObj, 'current_temperature', 1, '°C');
}

// Room humidity: a sensor's state or a humidifier's / thermostat's current_humidity, as "45 %".
export function humidityText(stateObj) {
  return reading(stateObj, 'current_humidity', 0, '%');
}

// Entities that can give a room temperature (for the editor's suggestions).
export function temperatureEntities(states) {
  return Object.values(states || {})
    .filter((s) => s.entity_id.startsWith('climate.')
      || (s.entity_id.startsWith('sensor.') && s.attributes && s.attributes.device_class === 'temperature'))
    .map((s) => s.entity_id)
    .sort();
}

export function humidityEntities(states) {
  return Object.values(states || {})
    .filter((s) => (s.entity_id.startsWith('sensor.') && s.attributes && s.attributes.device_class === 'humidity')
      || ((s.entity_id.startsWith('humidifier.') || s.entity_id.startsWith('climate.')) && s.attributes
        && typeof s.attributes.current_humidity === 'number'))
    .map((s) => s.entity_id)
    .sort();
}

// Entities linked to objects added in the card (objects[].entity) stand where their object is:
// an entity already on the card moves there, others are added. conf.object names the object.
// Points from YAML: `y:` without quotes is the boolean `true` in YAML 1.1, so the key comes as
// "true"; numbers may come as text. Both are read as coordinates.
export function fixPoint(p) {
  if (!p || typeof p !== 'object') return p;
  const out = { ...p };
  if (out.y === undefined && out.true !== undefined) { out.y = out.true; delete out.true; }
  for (const k of ['x', 'y', 'z']) {
    if (typeof out[k] === 'string' && out[k].trim() !== '' && Number.isFinite(Number(out[k]))) out[k] = Number(out[k]);
  }
  return out;
}

export function linkObjectEntities(entities, objects) {
  const linked = (objects || []).filter((o) => o && o.entity && typeof o.x === 'number' && typeof o.y === 'number');
  if (!linked.length) return entities;
  const out = entities.map((e) => {
    const o = linked.find((l) => l.entity === e.entity);
    return o ? { ...e, x: o.x, y: o.y, object: o.id || o.entity } : e;
  });
  for (const o of linked) {
    if (!out.some((e) => e.entity === o.entity)) out.push({ entity: o.entity, x: o.x, y: o.y, object: o.id || o.entity });
  }
  return out;
}
