// What you tap shows at once. Every card reads `hass` through live(): a service call is turned
// into the state it should lead to, all cards show that state right away and keep it until the
// device confirms it, the call fails, or it takes too long (then the real state is back, with a
// message). One place for the whole dashboard, so a room card, a popup and the plan always agree.

const expected = new Map(); // entity -> Map(field -> expectation); field: 'state' or an attribute
const cards = new Set();
let latest = null; // the newest hass from Home Assistant: the only one that can confirm a tap
const raws = new WeakMap(); // hass handed to cards -> Home Assistant's own
const shown = new Map(); // entity -> { real, version, obj }
const lastBrightness = new Map();
const lastMode = new Map(); // climate -> the mode it was switched off from
let version = 0;
let notifying = false;
let timer = null;

const QUIET = { ms: 10000 }; // details: give up silently
const SWITCH = { ms: 10000, tell: true };
const SLOW = { ms: 30000, tell: true }; // battery thermostats, a robot behind a cloud
const gone = (st) => !st || st.state === 'unavailable';
const hidden = () => typeof document !== 'undefined' && document.hidden;
const plain = (v) => (Array.isArray(v) ? JSON.stringify(v) : v);
const MUSIC = { ms: 15000, tell: true };
const read = (st, field) => (field === 'state' ? st.state : st.attributes[field]);

// --- service call -> the fields it should change: { field: value | { value, ok, tol, with, ms, tell } }

function onOff(domain, st, on) {
  if (domain === 'climate') {
    if (!on) return { state: { value: 'off', ...SLOW }, ...('hvac_action' in st.attributes ? { hvac_action: { value: 'off', with: 'state' } } : {}) };
    const modes = (st.attributes.hvac_modes || []).filter((m) => m !== 'off');
    const mode = modes.includes(lastMode.get(st.entity_id)) ? lastMode.get(st.entity_id) : modes.includes('heat') && !modes.includes('cool') ? 'heat' : modes[0];
    return mode ? { state: { value: mode, ok: (s) => s !== 'off', ...SLOW }, ...('hvac_action' in st.attributes ? { hvac_action: { value: 'idle', with: 'state' } } : {}) } : null;
  }
  if (domain === 'media_player') {
    const off = (s) => MEDIA_OFF.includes(s);
    return { state: { value: on ? 'on' : 'off', ok: (s) => off(s) !== on, ms: 15000 } }; // a TV takes its time
  }
  const out = { state: { value: on ? 'on' : 'off', ...SWITCH } };
  if (domain === 'light' && on && typeof st.attributes.brightness !== 'number' && lastBrightness.has(st.entity_id)) {
    out.brightness = { value: lastBrightness.get(st.entity_id), with: 'state' };
  }
  return out;
}

// Home Assistant's own toggle counts these as off too.
export const MEDIA_OFF = ['off', 'idle', 'standby'];
const SWITCHED = ['light', 'switch', 'fan', 'humidifier', 'input_boolean', 'climate', 'media_player'];

export function predict(domain, service, data, st) {
  const own = st.entity_id.split('.')[0];
  const isOn = own === 'media_player' ? !MEDIA_OFF.includes(st.state) : st.state !== 'off';
  if (['turn_on', 'turn_off', 'toggle'].includes(service) && SWITCHED.includes(own)) {
    const on = service === 'toggle' ? !isOn : service === 'turn_on';
    const out = (own === 'climate' && on && isOn) ? null : onOff(own, st, on);
    if (out && own === 'light' && on) {
      if (data.brightness_pct != null) out.brightness = { value: Math.round(data.brightness_pct * 2.55), tol: 4, ...QUIET };
      if (data.color_temp_kelvin != null) {
        out.color_temp_kelvin = { value: data.color_temp_kelvin, tol: 60, ...QUIET };
        out.rgb_color = { value: null, with: 'color_temp_kelvin' }; // white now, not the last colour
        out.color_mode = { value: 'color_temp', with: 'color_temp_kelvin' };
      }
      if (data.rgb_color) {
        out.rgb_color = { value: data.rgb_color, ...QUIET };
        out.color_mode = { value: 'rgb', ok: (m) => m !== 'color_temp' && m !== 'brightness', ...QUIET };
      }
    }
    return out;
  }
  const attr = (field, value, how = QUIET) => (value == null ? null : { [field]: { value, ...how } });
  switch (`${domain}.${service}`) {
    case 'climate.set_temperature': return attr('temperature', data.temperature, { tol: 0.05, near: 1, ...SLOW });
    case 'climate.set_hvac_mode':
      return { state: { value: data.hvac_mode, ...SLOW }, ...('hvac_action' in st.attributes ? { hvac_action: { value: data.hvac_mode === 'off' ? 'off' : 'idle', with: 'state' } } : {}) };
    case 'climate.set_preset_mode': return attr('preset_mode', data.preset_mode, SLOW);
    case 'climate.set_fan_mode': return attr('fan_mode', data.fan_mode, SLOW);
    case 'climate.set_swing_mode': return attr('swing_mode', data.swing_mode, SLOW);
    case 'fan.set_percentage':
      return { percentage: { value: data.percentage, tol: 5, ...QUIET }, state: { value: data.percentage > 0 ? 'on' : 'off', ...SWITCH } };
    case 'fan.set_preset_mode': return { ...attr('preset_mode', data.preset_mode), state: { value: 'on', ...SWITCH } };
    case 'fan.oscillate': return attr('oscillating', data.oscillating);
    case 'humidifier.set_humidity': return attr('humidity', data.humidity, { tol: 0.5, near: 5, ...SWITCH });
    case 'humidifier.set_mode': return attr('mode', data.mode);
    case 'select.select_option': return attr('state', data.option, { ms: 10000 });
    case 'vacuum.start': return { state: { value: 'cleaning', ...SLOW } };
    case 'vacuum.pause': return { state: { value: 'paused', ok: (s) => s !== 'cleaning', ...SLOW } };
    case 'vacuum.stop': return ['cleaning', 'returning', 'paused'].includes(st.state) ? { state: { value: 'idle', ok: (s) => s !== 'cleaning', ...SLOW } } : null;
    case 'vacuum.return_to_base': return st.state === 'docked' ? null : { state: { value: 'returning', ok: (s) => s === 'returning' || s === 'docked', ...SLOW } };
    case 'vacuum.send_command': return data.command === 'app_segment_clean' ? { state: { value: 'cleaning', ...SLOW } } : null;
    case 'vacuum.set_fan_speed': return attr('fan_speed', data.fan_speed, SLOW);
    case 'script.turn_on': return { state: { value: 'on', ms: 2500 } };
    case 'media_player.media_play': return play(st);
    case 'media_player.media_stop': return { state: { value: 'idle', ok: (s) => s !== 'playing' && s !== 'buffering', ...MUSIC } };
    case 'media_player.media_seek': return {
      media_position: { value: data.seek_position, tol: 3, ...QUIET },
      media_position_updated_at: { value: new Date().toISOString(), with: 'media_position' },
    };
    case 'media_player.media_pause': return pause(st);
    case 'media_player.media_play_pause': return st.state === 'playing' ? pause(st) : play(st);
    case 'media_player.volume_set': return attr('volume_level', data.volume_level, { tol: 0.015, ...QUIET });
    case 'media_player.volume_mute': return attr('is_volume_muted', data.is_volume_muted);
    case 'media_player.shuffle_set': return attr('shuffle', data.shuffle);
    case 'media_player.repeat_set': return attr('repeat', data.repeat);
    default: return null;
  }
}

// Playing on: from where it stopped, however long ago that was.
function play(st) {
  const out = { state: { value: 'playing', ...MUSIC } };
  if (st.state !== 'playing' && typeof st.attributes.media_position === 'number') {
    out.media_position_updated_at = { value: new Date().toISOString(), with: 'state' };
  }
  return out;
}

// Paused: the progress bar stops where it is now, not where the last report was.
function pause(st) {
  const a = st.attributes;
  const out = { state: { value: 'paused', ok: (s) => s !== 'playing', ...MUSIC } };
  const at = Date.parse(a.media_position_updated_at);
  if (st.state === 'playing' && typeof a.media_position === 'number' && Number.isFinite(at)) {
    out.media_position = { value: a.media_position + Math.max(0, (Date.now() - at) / 1000), with: 'state' };
    out.media_position_updated_at = { value: new Date().toISOString(), with: 'state' };
  }
  return out;
}

// --- expectations

function matches(e, real) {
  const v = read(real, e.field);
  if (e.ok) return e.ok(v, real, e.base);
  if (Array.isArray(e.value)) return JSON.stringify(v) === JSON.stringify(e.value);
  if (e.tol != null) return typeof v === 'number' && Math.abs(v - e.value) <= e.tol;
  return v === e.value;
}

// `fields` as from predict(); `sent`: the call is on its way (not just waiting for more taps).
function put(real, fields, sent, card) {
  const id = real.entity_id;
  const mine = expected.get(id) || new Map();
  const made = [];
  for (const [field, f] of Object.entries(fields)) {
    const prior = mine.get(field);
    // Tapped again before the lamp answered: its reports come one after another, so only a value
    // that stays is the answer to the last tap.
    const again = !!(prior && prior.sent);
    const e = { ...f, field, sent: sent || again, again, base: prior ? prior.base : real, card, sentAt: Date.now(), until: Date.now() + (f.ms || 0) };
    // (a small step of a slider is within the tolerance, but still a change)
    if (!e.with && !again && matches(e, real) && (e.tol == null || read(real, field) === e.value)) { mine.delete(field); continue; }
    mine.set(field, e);
    made.push(e);
  }
  if (mine.size) expected.set(id, mine);
  else expected.delete(id);
  refresh();
  return made;
}

const holdFor = (e) => (e.moved ? 1500 : 5000);
const roundedFor = (e) => (e.again ? 6000 : 3000);

// Has the device answered? 'yes', or null while we wait.
function answer(e, real, now) {
  const v = read(real, e.field);
  if (plain(v) !== plain(read(e.base, e.field))) e.moved = true;
  if (matches(e, real)) {
    if (!e.seen) e.seen = now;
    if (e.again) return now - e.seen >= holdFor(e) ? 'yes' : null;
    return e.tol == null || v === e.value || e.moved ? 'yes' : null;
  }
  e.seen = 0;
  // 24.5 sent, 25 reported: the device rounds, and that is its answer.
  if (e.near && e.sent && e.moved && Math.abs(v - e.value) <= e.near) {
    if (e.round !== v) { e.round = v; e.roundAt = now; }
    return now - Math.max(e.roundAt, e.sentAt) >= roundedFor(e) ? 'yes' : null;
  }
  e.round = undefined;
  return null;
}

// Drops what is confirmed or overdue.
function settle(id, real, now = Date.now()) {
  const mine = expected.get(id);
  if (!mine) return;
  let changed = false;
  for (const [field, e] of mine) {
    if (e.with) continue;
    const lost = gone(real);
    const done = lost || answer(e, real, now) === 'yes';
    if (!done && (now < e.until || hidden())) continue;
    mine.delete(field);
    changed = true;
    if (!done && !e.seen && e.tell) tell(e.card, `${real.attributes.friendly_name || id}: urządzenie nie potwierdziło zmiany`);
  }
  for (const [field, e] of mine) if (e.with && !mine.has(e.with)) { mine.delete(field); changed = true; }
  if (!mine.size) expected.delete(id);
  if (changed) refresh();
  else schedule();
}

function tell(card, message) {
  if (card && card.isConnected) card.dispatchEvent(new CustomEvent('hass-notification', { detail: { message }, bubbles: true, composed: true }));
}

// Is this entity still to confirm a tap? (a light pulse, "włączam…")
export function waiting(id, field) {
  const mine = expected.get(id);
  if (!mine) return false;
  const open = (e) => !!e && !e.seen;
  return field ? open(mine.get(field)) : [...mine.values()].some((e) => e.tell && e.field[0] !== '#' && open(e));
}

// A button whose effect shows in another entity (pause of a printer -> its status): `what` was sent
// and `watch` has not changed yet. Returns a function that takes it back.
export function track(hass, card, watch, what, ms = 20000) {
  const real = (latest || hass).states[watch];
  if (gone(real)) return () => {};
  return expect(hass, card, watch, { '#sent': { value: what, ok: (v, now, base) => now.state !== base.state, ms, tell: true } });
}

export function sending(watch) {
  const e = expected.has(watch) && expected.get(watch).get('#sent');
  return e ? e.value : null;
}

// What a card knows will follow, beyond what a single call says.
export function expect(hass, card, id, fields) {
  const real = (latest || hass).states[id];
  if (gone(real)) return () => {};
  const made = put(real, fields, true, card);
  return () => { drop(id, (e) => made.includes(e)); };
}

// What Home Assistant says, without our expectations.
export const actual = (hass, id) => (latest || hass).states[id];

function drop(id, test) {
  const mine = expected.get(id);
  if (!mine) return;
  let any = false;
  for (const [field, e] of mine) if (test(e) || (e.with && !mine.has(e.with))) { mine.delete(field); any = true; }
  if (!mine.size) expected.delete(id);
  if (any) refresh();
}

function patched(id, real) {
  const mine = expected.get(id);
  if (!mine) return real;
  const c = shown.get(id);
  if (c && c.real === real && c.version === version) return c.obj;
  const obj = { ...real, attributes: { ...real.attributes } };
  for (const e of mine.values()) {
    if (e.field[0] === '#') continue;
    if (e.field === 'state') obj.state = e.value;
    else obj.attributes[e.field] = e.value;
  }
  shown.set(id, { real, version, obj });
  return obj;
}

// --- hass for the cards

// Gives `card` a hass whose states include what was just tapped and whose calls are predicted.
// The card gets its `hass` set again whenever that changes.
export function live(hass, card) {
  const raw = raws.get(hass) || hass;
  if (!raw || !raw.states) return hass;
  if (card) cards.add(card);
  if (raw === hass) latest = raw;
  for (const id of [...expected.keys()]) settle(id, latest.states[id]);
  const out = Object.create(raw);
  let states = raw.states;
  if (expected.size) {
    states = { ...raw.states };
    for (const id of expected.keys()) if (states[id]) states[id] = patched(id, states[id]);
  }
  out.states = states;
  out.callService = (domain, service, data = {}, target, ...rest) => {
    const made = [];
    const all = [].concat((target && target.entity_id) || (data && data.entity_id) || []);
    for (const id of all) {
      flush(id, service === 'turn_off' || (data && data.hvac_mode === 'off'));
      // Something new starts: the stop before it no longer counts.
      if (['play_media', 'media_play', 'media_play_pause'].includes(service)) drop(id, (e) => e.field === 'media_title' || (e.field === 'state' && e.value === 'idle'));
    }
    for (const id of all) {
      const real = latest.states[id];
      if (gone(real)) continue;
      const before = patched(id, real);
      if (before.state === 'on' && typeof before.attributes.brightness === 'number') lastBrightness.set(id, before.attributes.brightness);
      if (id.startsWith('climate.') && before.state !== 'off') lastMode.set(id, before.state);
      const fields = predict(domain, service, data || {}, before);
      if (fields) made.push([id, put(real, fields, true, card)]);
    }
    const undo = () => { for (const [id, list] of made) drop(id, (e) => list.includes(e)); };
    let p;
    try {
      p = latest.callService(domain, service, data, target, ...rest);
    } catch (err) {
      undo();
      throw err;
    }
    if (made.length) Promise.resolve(p).catch(undo); // Home Assistant shows the error itself
    return p;
  };
  raws.set(out, raw);
  return out;
}

// Plus / minus: each tap counts from the value on screen and shows at once; the device gets one
// call with the final value. Kept per entity, so changing another one does not drop it.
const sends = new Map();
export function setSoon(hass, card, entity, field, value, send, ms = 600) {
  const real = (latest || hass).states[entity];
  if (gone(real)) return;
  put(real, { [field]: { value, tol: 0.05, ...SLOW } }, false, card);
  const key = `${entity}|${field}`;
  if (sends.has(key)) clearTimeout(sends.get(key).timer);
  const fire = () => {
    if (!sends.has(key)) return;
    clearTimeout(sends.get(key).timer);
    sends.delete(key);
    send(value);
  };
  sends.set(key, { entity, field, fire, timer: setTimeout(fire, ms) });
}

// Another call for this entity while a value waits to be sent: the value goes first, so that they
// arrive in the order of the taps. Switching off drops it: sent afterwards it could wake the device.
function flush(entity, off) {
  for (const [key, w] of [...sends]) {
    if (w.entity !== entity) continue;
    if (!off) { w.fire(); continue; }
    clearTimeout(w.timer);
    sends.delete(key);
    drop(entity, (e) => e.field === w.field);
  }
}

function overdue(planned) {
  // Cards on screen give up by themselves; with none left there is nobody to do it.
  if (![...cards].some((c) => c.isConnected)) expected.clear();
  if (Date.now() - planned > 3000) return awake(); // the phone slept in the meantime
  refresh();
}

// Back from the background: states are on their way, so give them a moment before giving up.
function awake() {
  const until = Date.now() + 5000;
  for (const m of expected.values()) for (const e of m.values()) e.until = Math.max(e.until, until);
  if (expected.size) refresh();
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (!document.hidden) awake(); });
  document.addEventListener('resume', awake);
}

function schedule() {
  clearTimeout(timer);
  if (hidden()) return;
  const due = (e) => Math.min(e.until, e.seen && e.again ? e.seen + holdFor(e) : Infinity,
    e.round !== undefined ? Math.max(e.roundAt, e.sentAt) + roundedFor(e) : Infinity);
  const next = Math.min(...[...expected.values()].flatMap((m) => [...m.values()].filter((e) => !e.with).map(due)));
  if (Number.isFinite(next)) timer = setTimeout(() => overdue(next), Math.max(50, next - Date.now() + 20));
}

function refresh() {
  version += 1;
  schedule();
  if (notifying) return;
  notifying = true;
  queueMicrotask(() => {
    notifying = false;
    for (const card of [...cards]) {
      if (card.isConnected) card.hass = latest;
      else cards.delete(card); // back with the next hass it is given
    }
  });
}
