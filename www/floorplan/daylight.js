// Outdoor light for the 3D view from Home Assistant's sun.sun: 1 by day, dim at night,
// a smooth dusk between civil twilight (-6°) and a sun 8° above the horizon.
// How light the home stays at night (0 dark … 1 like day); `night_brightness` in the card overrides it.
export const NIGHT_LEVEL = 0.35;

export function daylightFromSun(sunState, night = NIGHT_LEVEL) {
  if (!sunState) return { level: 1, azimuth: null, elevation: null };
  const a = sunState.attributes || {};
  const elevation = typeof a.elevation === 'number' ? a.elevation : null;
  const azimuth = typeof a.azimuth === 'number' ? a.azimuth : null;
  let t;
  if (elevation === null) t = sunState.state === 'below_horizon' ? 0 : 1;
  else {
    const x = Math.min(1, Math.max(0, (elevation + 6) / 14));
    t = x * x * (3 - 2 * x);
  }
  const n = Math.min(1, Math.max(0, Number.isFinite(night) ? night : NIGHT_LEVEL));
  return { level: Math.round((n + (1 - n) * t) * 1000) / 1000, azimuth, elevation };
}

// The sun in coarse steps (3 degrees, 5 % of light): every new value draws all shadows again.
// Below the horizon its direction does not matter.
export function sunSteps(d) {
  const step = (v, n) => (typeof v === 'number' ? Math.round(v / n) * n : v);
  const up = typeof d.elevation !== 'number' || d.elevation > 0;
  return { level: Math.round(step(d.level, 0.05) * 100) / 100, azimuth: up ? step(d.azimuth, 3) : null, elevation: up && typeof d.elevation === 'number' ? Math.max(1, step(d.elevation, 3)) : up ? d.elevation : -1 };
}
