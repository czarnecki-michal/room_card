// Web Mercator pixels, as in map tiles.
export const ZOOM = 7; // the closest zoom of the free radar tiles
export const TILE = 256;

export function project(lat, lon, z = ZOOM) {
  const size = 2 ** z * TILE;
  const rad = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
  return [((lon + 180) / 360) * size, ((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * size];
}

export function unproject(x, y, z = ZOOM) {
  const size = 2 ** z * TILE;
  return [(Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / size))) * 180) / Math.PI, (x / size) * 360 - 180];
}
