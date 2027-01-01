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
let version = 0;
let notifying = false;
let timer = null;

const QUIET = { ms: 5000 }; // details: give up silently
const SWITCH = { ms: 10000, tell: true };
const SLOW = { ms: 30000, tell: true }; // battery thermostats, a robot behind a cloud
const gone = (st) => !st || st.state === 'unavailable';
const read = (st, field) => (field === 'state' ? st.state : st.attributes[field]);

// --- service call -> the fields it should change: { field: value | { value, ok, tol, with, ms, tell } }

function onOff(domain, st, on) {
  if (domain === 'climate') {
    if (!on) return { state: { value: 'off', ...SLOW }, ...('hvac_action' in st.attributes ? { hvac_action: { value: 'off', with: 'state' } } : {}) };
    const modes = (st.attributes.hvac_modes || []).filter((m) => m !== 'off');
    const mode = modes.includes('heat') && !modes.includes('cool') ? 'heat' : modes[0];
    return mode ? { state: { value: mode, ok: (s) => s !== 'off', ...SLOW }, ...('hvac_action' in st.attributes ? { hvac_action: { value: 'idle', with: 'state' } } : {}) } : null;
  }
  if (domain === 'media_player') {
    const off = (s) => s === 'off' || s === 'standby';
    return { state: { value: on ? 'on' : 'off', ok: (s) => off(s) !== on, ms: 15000 } }; // a TV takes its time
  }
  const out = { state: { value: on ? 'on' : 'off', ...SWITCH } };
  if (domain === 'light' && on && typeof st.attributes.brightness !== 'number' && lastBrightness.has(st.entity_id)) {
    out.brightness = { value: lastBrightness.get(st.entity_id), with: 'state' };
  }
  return out;
}

const SWITCHED = ['light', 'switch', 'fan', 'humidifier', 'input_boolean', 'climate', 'media_player'];

export function predict(domain, service, data, st) {
  const own = st.entity_id.split('.')[0];
  const isOn = st.state !== 'off';
  if (['turn_on', 'turn_off', 'toggle'].includes(service) && SWITCHED.includes(own)) {
    const on = service === 'toggle' ? !isOn : service === 'turn_on';
    const out = (own === 'climate' && on && isOn) ? null : onOff(own, st, on);
    if (out && own === 'light' && on) {
      if (data.brightness_pct != null) out.brightness = { value: Math.round(data.brightness_pct * 2.55), tol: 4, ...QUIET };
      if (data.color_temp_kelvin != null) out.color_temp_kelvin = { value: data.color_temp_kelvin, tol: 60, ...QUIET };
      if (data.rgb_color) {
        out.rgb_color = { value: data.rgb_color, ...QUIET };
        out.color_mode = { value: 'rgb', ok: (m) => m !== 'color_temp' && m !== 'brightness', ...QUIET };
      }
    }
    return out;
  }
  const attr = (field, value, how = QUIET) => (value == null ? null : { [field]: { value, ...how } });
  switch (`${domain}.${service}`) {
    case 'climate.set_temperature': return attr('temperature', data.temperature, { tol: 0.05, ...SLOW });
    case 'climate.set_hvac_mode':
      return { state: { value: data.hvac_mode, ...SLOW }, ...('hvac_action' in st.attributes ? { hvac_action: { value: data.hvac_mode === 'off' ? 'off' : 'idle', with: 'state' } } : {}) };
    case 'climate.set_preset_mode': return attr('preset_mode', data.preset_mode, SLOW);
    case 'climate.set_fan_mode': return attr('fan_mode', data.fan_mode, SLOW);
    case 'climate.set_swing_mode': return attr('swing_mode', data.swing_mode, SLOW);
    case 'fan.set_percentage':
      return { percentage: { value: data.percentage, tol: 5, ...QUIET }, state: { value: data.percentage > 0 ? 'on' : 'off', ...SWITCH } };
    case 'fan.set_preset_mode': return { ...attr('preset_mode', data.preset_mode), state: { value: 'on', ...SWITCH } };
    case 'fan.oscillate': return attr('oscillating', data.oscillating);
    case 'humidifier.set_humidity': return attr('humidity', data.humidity, { tol: 0.5, ...SWITCH });
    case 'humidifier.set_mode': return attr('mode', data.mode);
    case 'select.select_option': return attr('state', data.option, { ms: 10000 });
    case 'vacuum.start': return { state: { value: 'cleaning', ...SLOW } };
    case 'vacuum.pause': return { state: { value: 'paused', ok: (s) => s !== 'cleaning', ...SLOW } };
    case 'vacuum.stop': return ['cleaning', 'returning', 'paused'].includes(st.state) ? { state: { value: 'idle', ok: (s) => s !== 'cleaning', ...SLOW } } : null;
    case 'vacuum.return_to_base': return st.state === 'docked' ? null : { state: { value: 'returning', ok: (s) => s === 'returning' || s === 'docked', ...SLOW } };
    case 'vacuum.send_command': return data.command === 'app_segment_clean' ? { state: { value: 'cleaning', ...SLOW } } : null;
    case 'vacuum.set_fan_speed': return attr('fan_speed', data.fan_speed, SLOW);
    case 'media_player.media_play': return { state: { value: 'playing', ...QUIET } };
    case 'media_player.media_pause': return pause(st);
    case 'media_player.media_play_pause': return st.state === 'playing' ? pause(st) : { state: { value: 'playing', ...QUIET } };
    case 'media_player.volume_set': return attr('volume_level', data.volume_level, { tol: 0.015, ...QUIET });
    case 'media_player.volume_mute': return attr('is_volume_muted', data.is_volume_muted);
    case 'media_player.shuffle_set': return attr('shuffle', data.shuffle);
    case 'media_player.repeat_set': return attr('repeat', data.repeat);
    default: return null;
  }
}

// Paused: the progress bar stops where it is now, not where the last report was.
function pause(st) {
  const a = st.attributes;
  const out = { state: { value: 'paused', ok: (s) => s !== 'playing', ...QUIET } };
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
  if (e.ok) return e.ok(v);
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
    // On, then off again before the lamp answered the first tap: it still says "off", which is
    // not the answer yet. Wait until it reports something.
    const again = !!(prior && prior.sent);
    const e = { ...f, field, sent: sent || again, again, base: prior ? prior.base : real, card, until: Date.now() + (f.ms || 0) };
    if (!e.with && !again && matches(e, real)) { mine.delete(field); continue; }
    mine.set(field, e);
    made.push(e);
  }
  if (mine.size) expected.set(id, mine);
  else expected.delete(id);
  refresh();
  return made;
}

// Drops what is confirmed or overdue.
function settle(id, real, now = Date.now()) {
  const mine = expected.get(id);
  if (!mine) return;
  let changed = false;
  for (const [field, e] of mine) {
    if (e.with) continue;
    const ok = !gone(real) && matches(e, real);
    if (!(gone(real) || (ok && (!e.again || real !== e.base)) || now >= e.until)) continue;
    mine.delete(field);
    changed = true;
    if (!ok && !gone(real) && e.tell) tell(e.card, `${real.attributes.friendly_name || id}: urządzenie nie potwierdziło zmiany`);
  }
  for (const [field, e] of mine) if (e.with && !mine.has(e.with)) { mine.delete(field); changed = true; }
  if (!mine.size) expected.delete(id);
  if (changed) refresh();
}

function tell(card, message) {
  if (card && card.isConnected) card.dispatchEvent(new CustomEvent('hass-notification', { detail: { message }, bubbles: true, composed: true }));
}

// Is this entity still to confirm a tap? (a light pulse, "włączam…")
export function waiting(id, field) {
  const mine = expected.get(id);
  if (!mine) return false;
  return field ? mine.has(field) : [...mine.values()].some((e) => e.tell);
}

function patched(id, real) {
  const mine = expected.get(id);
  if (!mine) return real;
  const c = shown.get(id);
  if (c && c.real === real && c.version === version) return c.obj;
  const obj = { ...real, attributes: { ...real.attributes } };
  for (const e of mine.values()) {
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
    for (const id of [].concat((target && target.entity_id) || (data && data.entity_id) || [])) {
      const real = latest.states[id];
      if (gone(real)) continue;
      const before = patched(id, real);
      if (before.state === 'on' && typeof before.attributes.brightness === 'number') lastBrightness.set(id, before.attributes.brightness);
      const fields = predict(domain, service, data || {}, before);
      if (fields) made.push([id, put(real, fields, true, card)]);
    }
    const undo = () => {
      for (const [id, list] of made) {
        const mine = expected.get(id);
        for (const e of list) if (mine && mine.get(e.field) === e) mine.delete(e.field);
        if (mine && !mine.size) expected.delete(id);
      }
      if (made.length) refresh();
    };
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
  clearTimeout(sends.get(key));
  sends.set(key, setTimeout(() => {
    sends.delete(key);
    send(value);
  }, ms));
}

function overdue() {
  // Cards on screen give up by themselves; with none left there is nobody to do it.
  if (![...cards].some((c) => c.isConnected)) expected.clear();
  refresh();
}

function refresh() {
  version += 1;
  clearTimeout(timer);
  const next = Math.min(...[...expected.values()].flatMap((m) => [...m.values()].filter((e) => !e.with).map((e) => e.until)));
  if (Number.isFinite(next)) timer = setTimeout(overdue, Math.max(50, next - Date.now() + 20));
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
