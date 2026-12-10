// Outdoor light for the 3D view from Home Assistant's sun.sun: 1 by day, dim at night,
// a smooth dusk between civil twilight (-6°) and a sun 8° above the horizon.
export const NIGHT_LEVEL = 0.08;

export function daylightFromSun(sunState) {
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
  return { level: Math.round((NIGHT_LEVEL + (1 - NIGHT_LEVEL) * t) * 1000) / 1000, azimuth, elevation };
}
