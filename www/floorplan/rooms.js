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

// Current temperature of a sensor (state) or a thermostat (current_temperature), as "21.3°".
export function temperatureText(stateObj) {
  if (!stateObj) return null;
  const a = stateObj.attributes || {};
  const raw = stateObj.entity_id && stateObj.entity_id.startsWith('climate.') ? a.current_temperature : stateObj.state;
  const t = Number(raw);
  if (raw === null || raw === undefined || raw === '' || !Number.isFinite(t)) return null;
  return `${Math.round(t * 10) / 10}°`;
}

// Entities that can give a room temperature (for the editor's suggestions).
export function temperatureEntities(states) {
  return Object.values(states || {})
    .filter((s) => s.entity_id.startsWith('climate.')
      || (s.entity_id.startsWith('sensor.') && s.attributes && s.attributes.device_class === 'temperature'))
    .map((s) => s.entity_id)
    .sort();
}
