import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeHours, minutesOf, nextRides, verdict } from '../../www/floorplan/home/commute.js';
import { gridAround, hoursFrom, rainColor, valueAt } from '../../www/floorplan/home/rain-forecast.js';
import { framesOf, mapSvg, stepAt, stepsOf, tilesAround } from '../../www/floorplan/home/radar.js';

// Tuesday 2026-12-29. `rain`: { hour: mm }, everything else dry.
const at = (h, m = 0, d = 29) => new Date(2026, 11, d, h, m);
const hours = (rain = {}, { d = 29, from = 0, cond = 'rainy', temp = 8, ...rest } = {}) => mergeHours({}, Array.from({ length: 24 - from }, (_, i) => {
  const h = i + from;
  return { datetime: at(h, 0, d).toISOString(), temperature: temp, precipitation: rain[h] || 0, condition: rain[h] ? cond : 'cloudy', ...rest };
}), +at(0, 0, d));
const say = (h, now = at(7), cfg = {}, cur) => { const v = verdict(cfg, h, cur, now); return [v.level, v.title, v.detail]; };

test('the variants of a day', () => {
  assert.deepEqual(say(hours()), ['go', 'Jedź rowerem', 'Dziś nie będzie padać']);
  assert.deepEqual(say(hours({ 8: 0.5 })), ['go', 'Jedź rowerem', 'Rano 0,5 mm deszczu, później sucho']);
  assert.deepEqual(say(hours({ 15: 0.8 })), ['care', 'Jedź rowerem, weź kurtkę', 'Rano sucho, na powrocie 0,8 mm deszczu']);
  assert.deepEqual(say(hours({ 15: 3 })), ['no', 'Dziś lepiej nie rowerem', 'Rano sucho, na powrocie 3 mm deszczu']);
  assert.deepEqual(say(hours({ 8: 2.4 })), ['no', 'Dziś lepiej nie rowerem', 'Rano 2,4 mm deszczu, później sucho']);
  assert.deepEqual(say(hours({ 12: 4 })), ['go', 'Jedź rowerem', 'Popada między przejazdami, ale w drodze sucho']);
});

test('1 mm is still fine, more is not; snow has its own limit', () => {
  assert.equal(say(hours({ 8: 1 }))[0], 'go');
  assert.equal(say(hours({ 8: 1.1 }))[0], 'no');
  assert.deepEqual(say(hours({ 8: 0.8 }, { cond: 'snowy' })), ['no', 'Dziś lepiej nie rowerem', 'Rano 0,8 mm śniegu, później sucho']);
  assert.equal(say(hours({ 15: 0.2 }, { cond: 'lightning-rainy' }))[0], 'no');
});

test('frost and gusts are mentioned', () => {
  assert.deepEqual(say(hours({}, { temp: -2, wind_gust_speed: 50 })), ['care', 'Jedź rowerem', 'Dziś nie będzie padać · może być ślisko (-2°) · wiatr do 50 km/h']);
});

test('after the morning ride only the way back counts, after it tomorrow, over the weekend Monday', () => {
  assert.deepEqual(say(hours({ 8: 5 }), at(12)), ['go', 'Wracasz na sucho', 'O 15:30 bez deszczu']);
  assert.equal(say(hours({ 15: 2 }), at(12))[1], 'Zmokniesz w drodze do domu');
  assert.deepEqual(say(hours({}, { d: 30 }), at(17)), ['go', 'Jedź jutro rowerem', 'Jutro nie będzie padać']);
  assert.equal(nextRides({}, at(10, 0, 26)).day.getDay(), 1);
  assert.equal(say(hours(), at(17))[0], 'unknown');
});

test('the hour of the ride is kept after the forecast drops it, or estimated', () => {
  const kept = hours({ 15: 0.7 });
  const later = mergeHours(kept, [{ datetime: at(16).toISOString(), temperature: 5, precipitation: 0, condition: 'cloudy' }], +at(15, 20));
  assert.equal(verdict({}, later, null, at(15, 20)).rides[0].rain, 0.7);
  const fresh = hours({}, { from: 16 });
  assert.equal(verdict({}, fresh, { state: 'rainy' }, at(15, 20)).rides[0].rain, 0.5);
  assert.equal(verdict({}, fresh, { state: 'cloudy' }, at(15, 20)).level, 'go');
  assert.equal(say(hours({}, { from: 9 }), at(8, 5))[2], 'Dziś nie będzie padać');
});

test('hours in the config: text and unquoted YAML', () => {
  assert.deepEqual(['8:00', '08:00', 930, '25:00', 'x'].map(minutesOf), [480, 480, 930, null, null]);
});

test('radar frames and tiles', () => {
  const tiles = tilesAround(52, 19, 400, 240);
  assert.ok(tiles.some((t) => t.left <= 200 && t.left + 256 > 200 && t.top <= 120 && t.top + 256 > 120));
  assert.ok(Math.min(...tiles.map((t) => t.left)) <= 0 && Math.max(...tiles.map((t) => t.left + 256)) >= 400);
  assert.deepEqual(framesOf({ host: 'https://t.example', radar: { past: [{ time: 1, path: '/a' }, { time: 2, path: '/b' }] } }, 1), [{ time: 2000, base: 'https://t.example/b' }]);
  assert.deepEqual(framesOf(null), []);
  assert.match(mapSvg(52, 19, 400, 240, true), />Łódź</);
  assert.doesNotMatch(mapSvg(52, 19, 400, 240), /NaN/);
});

test('forecast map: grid, hours, values, colours', () => {
  const g = gridAround(52, 19, 400, 240);
  assert.equal(g.at.length, g.cols * g.rows);
  assert.ok(g.at.length < 260 && g.x0 <= 0 && g.x0 + (g.cols - 1) * g.step >= 400);
  assert.ok(g.at[0][0] > 52 && g.at[0][1] < 19);
  // Open-Meteo's sum at 9:00 is the rain between 8:00 and 9:00.
  const h = hoursFrom([1, 2].map((p) => ({ hourly: { time: [at(9) / 1000], precipitation: [p] } })), 2);
  assert.deepEqual(h, [{ time: +at(8), values: [1, 2] }]);
  assert.deepEqual(hoursFrom({ error: true }, 2), []);
  const flat = g.at.map(() => 2);
  assert.equal(valueAt(g, flat, 200, 120).toFixed(6), '2.000000');
  assert.equal(valueAt(g, flat, 400, 240).toFixed(6), '2.000000');
  assert.equal(rainColor(0)[3], 0);
  assert.ok(rainColor(0.5)[3] > 0 && rainColor(50)[0] === 255);
});

test('map slider: radar, then the hours to the evening of the rides; the rides find their hour', () => {
  const now = +at(7, 10);
  const fc = Array.from({ length: 48 }, (_, i) => ({ time: +at(7 + i) }));
  const frames = [{ time: +at(6, 50) }, { time: +at(7) }];
  const s = stepsOf(frames, fc, [+at(8), +at(15, 30)], now);
  assert.deepEqual([s[1].kind, s[2].kind, s[2].time, s.at(-1).time], ['radar', 'forecast', +at(7), +at(22)]);
  assert.equal(s[stepAt(s, +at(15, 30))].time, +at(15));
  assert.equal(stepsOf([], fc, [+at(8, 0, 30)], +at(17)).at(-1).time, +at(22, 0, 30));
  assert.equal(stepsOf([], fc, [+at(8, 0, 35)], +at(17)).at(-1).time, +at(23));
  assert.deepEqual(stepsOf([], [], [], now), []);
});
