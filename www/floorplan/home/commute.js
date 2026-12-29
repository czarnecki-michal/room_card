// The bike commute: which rides are ahead, what the hourly forecast says about them, and the verdict.
const HOUR = 3600000;
const WET = { pouring: 3, 'lightning-rainy': 3, hail: 3, rainy: 0.5, snowy: 0.5, 'snowy-rainy': 0.5 };
const SNOW = ['snowy', 'snowy-rainy'];
const STORM = ['lightning', 'lightning-rainy', 'hail'];
const DRY_BELOW = 0.1;
const DAY = ['w niedzielę', 'w poniedziałek', 'we wtorek', 'w środę', 'w czwartek', 'w piątek', 'w sobotę'];

export const DEFAULTS = { leave: '8:00', return: '15:30', minutes: 30, max_rain: 1, max_snow: 0.5, days: [1, 2, 3, 4, 5], gusts: 45 };

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const mm = (n) => (Math.round(n * 10) / 10).toLocaleString('pl-PL');
const hourOf = (t) => Math.floor(t / HOUR) * HOUR;

// "8:00", "08:00" or YAML's sexagesimal number (15:30 unquoted → 930) → minutes after midnight, or null.
export function minutesOf(v) {
  if (typeof v === 'number') return v >= 0 && v < 1440 ? v : null;
  const m = /^(\d{1,2}):(\d{2})/.exec(String(v));
  return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null;
}

// The day being decided on: today until the way back is over, then the next working day.
export function nextRides(config, now = new Date()) {
  const c = { ...DEFAULTS, ...config };
  for (let i = 0; i < 8; i += 1) {
    const at = (min) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, 0, min);
    const day = at(0);
    if (!c.days.map(Number).includes(day.getDay())) continue;
    const rides = [['out', minutesOf(c.leave)], ['back', minutesOf(c.return)]]
      .map(([kind, min]) => ({ kind, start: at(min), end: at(min + Number(c.minutes)) }));
    if (now >= rides[1].end) continue;
    return { inDays: i, day, rides, ahead: rides.filter((r) => now < r.end) };
  }
  return null;
}

// Forecast rows by the hour they start. Older hours stay: Met.no lists only the hours after the current one,
// so the hour of the ride itself is gone from the forecast by the time it matters.
export function mergeHours(kept, forecast, now = Date.now()) {
  const out = {};
  for (const [t, h] of Object.entries(kept || {})) if (Number(t) > now - 24 * HOUR && h) out[t] = h;
  for (const f of forecast || []) {
    const t = Date.parse(f.datetime);
    if (!Number.isFinite(t)) continue;
    const c = f.condition || '';
    out[hourOf(t)] = { c, t: f.temperature, p: typeof f.precipitation === 'number' ? f.precipitation : WET[c] || 0,
      w: f.wind_speed, g: f.wind_gust_speed };
  }
  return out;
}

// The weather of one ride: the worst of the hours it touches. null = the forecast does not reach it.
export function rideWeather(ride, hours, config, current, now = Date.now()) {
  const c = { ...DEFAULTS, ...config };
  const rows = [];
  let approx = false;
  for (let t = hourOf(+ride.start); t < +ride.end; t += HOUR) {
    let h = hours[t];
    if (!h && t === hourOf(now) && hours[t + HOUR]) {
      // The current hour was never seen: what the weather is now, and the next hour's rain.
      const next = hours[t + HOUR];
      const cond = (current && current.state) || next.c;
      h = { ...next, c: cond, p: Math.max(next.p, WET[cond] || 0) };
      approx = true;
    }
    if (!h) return null;
    rows.push(h);
  }
  const worst = rows.reduce((a, b) => (b.p > a.p ? b : a));
  const max = (k) => { const v = rows.map((r) => r[k]).filter((x) => typeof x === 'number'); return v.length ? Math.max(...v) : null; };
  const temps = rows.map((r) => r.t).filter((x) => typeof x === 'number');
  const temp = temps.length ? Math.min(...temps) : null;
  const rain = worst.p;
  const snow = rain >= DRY_BELOW && SNOW.includes(worst.c);
  const storm = rows.some((r) => STORM.includes(r.c));
  const level = storm || rain > Number(snow ? c.max_snow : c.max_rain) ? 'bad' : rain >= DRY_BELOW ? 'wet' : 'dry';
  return { ...ride, condition: worst.c, rain, snow, storm, temp, wind: max('w'), gust: max('g'), level, approx };
}

const say = (r) => {
  const fall = r.level === 'dry' ? 'sucho' : r.rain >= DRY_BELOW ? `${mm(r.rain)} mm ${r.snow ? 'śniegu' : 'deszczu'}` : '';
  return r.storm ? ['burza', fall].filter((x) => x && x !== 'sucho').join(', ') : fall;
};

// { level: go | care | no | unknown, title, detail, rides, plan }
export function verdict(config, hours, current, now = new Date(), windToKmh = 1) {
  const c = { ...DEFAULTS, ...config };
  const plan = nextRides(c, now);
  if (!plan) return null;
  const when = plan.inDays === 0 ? 'dziś' : plan.inDays === 1 ? 'jutro' : DAY[plan.day.getDay()];
  const rides = plan.ahead.map((r) => rideWeather(r, hours, c, current, +now) || { ...r, level: 'unknown' });
  const base = { plan, rides, when };
  if (rides.some((r) => r.level === 'unknown')) {
    return { ...base, level: 'unknown', title: `Rower ${when}`, detail: 'Prognoza jeszcze tam nie sięga' };
  }
  const out = rides.find((r) => r.kind === 'out');
  const back = rides.find((r) => r.kind === 'back');
  const bad = rides.some((r) => r.level === 'bad');

  let detail;
  if (!out) detail = `O ${back.start.getHours()}:${String(back.start.getMinutes()).padStart(2, '0')}${back.level === 'dry' ? ' bez deszczu' : `: ${say(back)}`}`;
  else if (out.level === 'dry' && back.level === 'dry') {
    let allDry = true;
    for (let t = hourOf(+out.start); t < +back.end; t += HOUR) {
      const h = hours[t];
      if (h ? h.p >= DRY_BELOW : !(out.approx && t === hourOf(+now))) allDry = false;
    }
    detail = allDry ? `${cap(when)} nie będzie padać` : 'Popada między przejazdami, ale w drodze sucho';
  } else if (out.level !== 'dry' && back.level === 'dry') detail = `Rano ${say(out)}, później sucho`;
  else detail = `Rano ${say(out)}, na powrocie ${say(back)}`;

  const notes = [];
  const cold = Math.min(...rides.map((r) => (r.temp == null ? 99 : r.temp)));
  const gust = Math.max(...rides.map((r) => (r.gust == null ? r.wind || 0 : r.gust))) * windToKmh;
  if (cold <= 0) notes.push(`może być ślisko (${Math.round(cold)}°)`);
  if (gust >= Number(c.gusts)) notes.push(`wiatr do ${Math.round(gust)} km/h`);

  let level = 'go';
  let title = out ? `Jedź ${plan.inDays ? `${when} ` : ''}rowerem` : 'Wracasz na sucho';
  if (bad) {
    level = 'no';
    title = out ? `${cap(when)} lepiej nie rowerem` : 'Zmokniesz w drodze do domu';
    if (!out && back.storm) title = 'Burza w drodze do domu';
  } else if (back.level === 'wet') {
    level = 'care';
    title = out ? `Jedź ${plan.inDays ? `${when} ` : ''}rowerem, weź kurtkę` : 'Na powrót załóż kurtkę';
  } else if (notes.length) level = 'care';
  return { ...base, level, title, detail: [detail, ...notes].join(' · ') };
}
