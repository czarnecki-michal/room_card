// Fake Home Assistant `hass` object for the demo page and e2e tests.
const params = new URLSearchParams(location.search);
const broken = params.get('broken');

window.__calls = [];
window.__wsCalls = [];

// Offline gradient "album covers".
const cover = (a, b) =>
  'data:image/svg+xml,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>` +
    `<rect width="100" height="100" fill="url(#g)"/><circle cx="70" cy="34" r="18" fill="rgba(255,255,255,.18)"/></svg>`);

const scene = 'data:image/svg+xml,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1">` +
  `<stop offset="0" stop-color="#3b2a6b"/><stop offset=".55" stop-color="#e2557a"/><stop offset="1" stop-color="#ffb36b"/></linearGradient></defs>` +
  `<rect width="100" height="100" fill="url(#s)"/><circle cx="62" cy="58" r="12" fill="#ffd9a0" opacity=".9"/>` +
  `<path d="M0 78 L22 48 L34 62 L50 36 L68 64 L80 52 L100 74 L100 100 L0 100Z" fill="#2a1f45"/>` +
  `<path d="M50 36 L44 46 L50 44 L56 47Z M22 48 L18 54 L23 53Z" fill="#f3e8ff" opacity=".85"/>` +
  `<path d="M0 88 L30 72 L55 84 L78 70 L100 82 L100 100 L0 100Z" fill="#160f28"/></svg>`);

const PLAYLISTS = [
  ['Poranna kawa', cover('#f6a85b', '#c2410c')],
  ['Deep Focus', cover('#38bdf8', '#1e3a8a')],
  ['Sobotnie sprzątanie', cover('#f472b6', '#7c3aed')],
  ['Lo-fi wieczór', null],
  ['Polskie klasyki', cover('#facc15', '#b91c1c')],
  ['Jazz na kolację', cover('#34d399', '#065f46')],
].map(([name, image], i) => ({ media_type: 'playlist', uri: `library://playlist/${i + 1}`, name, image }));

// Proxmox VE (Home Assistant's integration): a node, machines, containers and storages; ?proxmox=1.
const PVE = (() => {
  const out = { states: {}, entities: {}, devices: {} };
  const dev = (id, name, model, vals, via) => {
    out.devices[id] = { id, name, model, via_device_id: via };
    for (const [key, [state, unit, dc]] of Object.entries(vals)) {
      const e = `sensor.${id}_${key}`;
      out.states[e] = { entity_id: e, state: String(state), attributes: { friendly_name: `${name} ${key}`, unit_of_measurement: unit, device_class: dc } };
      out.entities[e] = { entity_id: e, device_id: id, platform: 'proxmoxve', translation_key: key === 'uptime' ? undefined : key };
    }
  };
  const guest = (p, id, name, model, on, cpu, mem) => dev(id, name, model, { [`${p}_status`]: [on ? 'running' : 'stopped'], [`${p}_cpu`]: [cpu, '%'], [`${p}_memory_percentage`]: [mem, '%'] }, 'pve');
  dev('pve', 'pve', 'Node', { node_status: ['online'], node_cpu: [14.2, '%'], node_memory_percentage: [61.8, '%'], node_memory: [19.8, 'GiB'], node_max_memory: [32, 'GiB'],
    node_disk: [38, 'GiB'], node_max_disk: [94, 'GiB'], uptime: [new Date(Date.now() - 23 * 864e5).toISOString(), undefined, 'uptime'] });
  guest('vm', 'haos', 'haos', 'VM', true, 7.1, 54);
  guest('vm', 'win11', 'windows-11', 'VM', false, 0, 0);
  guest('container', 'ct_ma', 'music-assistant', 'Container', true, 3.4, 41);
  guest('container', 'ct_adguard', 'adguard', 'Container', true, 0.6, 18);
  guest('container', 'ct_frigate', 'frigate', 'Container', true, 32, 78);
  dev('st_local', 'Storage (local)', 'Storage', { storage_used: [38, 'GiB'], storage_total: [94, 'GiB'], storage_used_percentage: [40.4, '%'] }, 'pve');
  dev('st_lvm', 'Storage (local-lvm)', 'Storage', { storage_used: [702, 'GiB'], storage_total: [793, 'GiB'], storage_used_percentage: [88.5, '%'] }, 'pve');
  return out;
})();

let states = {
  'media_player.salon': {
    entity_id: 'media_player.salon', state: 'playing',
    attributes: { friendly_name: 'Głośnik salon', supported_features: 524288 | 4096, group_members: ['media_player.salon'], media_title: 'Strawberry Swing', media_artist: 'Coldplay',
      entity_picture: scene, volume_level: 0.35 },
  },
  'media_player.satellite1': {
    entity_id: 'media_player.satellite1', state: 'idle',
    attributes: { friendly_name: 'Satellite1', volume_level: 0.5, supported_features: 524288 | 4096 | 384, group_members: ['media_player.satellite1'] },
  },
  'light.salon': { entity_id: 'light.salon', state: 'on', attributes: { friendly_name: 'Salon',
    supported_color_modes: ['color_temp', 'hs'], color_mode: 'color_temp', brightness: 200, color_temp_kelvin: 2900,
    min_color_temp_kelvin: 2200, max_color_temp_kelvin: 6500 } },
  'light.sypialnia': { entity_id: 'light.sypialnia', state: 'on', attributes: { friendly_name: 'Sypialnia',
    supported_color_modes: ['hs'], color_mode: 'hs', brightness: 140, rgb_color: [150, 80, 255] } },
  'vacuum.robot': { entity_id: 'vacuum.robot', state: 'docked', attributes: { friendly_name: 'Roborock',
    battery_level: 87, fan_speed: 'balanced', fan_speed_list: ['quiet', 'balanced', 'turbo', 'max'] } },
  'input_boolean.glosnik_salon': { entity_id: 'input_boolean.glosnik_salon', state: 'on', attributes: { friendly_name: 'Głośnik salon może grać' } },
  // ?sun=-15 for a night scene in the 3D view.
  'sun.sun': { entity_id: 'sun.sun', state: Number(params.get('sun') ?? 35) > 0 ? 'above_horizon' : 'below_horizon',
    attributes: { friendly_name: 'Sun', elevation: Number(params.get('sun') ?? 35), azimuth: 200 } },
  'climate.salon': { entity_id: 'climate.salon', state: 'heat', attributes: { friendly_name: 'Grzejnik salon',
    current_temperature: 20.4, temperature: 22, hvac_action: 'heating', hvac_modes: ['off', 'heat', 'auto'],
    min_temp: 5, max_temp: 30, target_temp_step: 0.5, preset_modes: ['eco', 'comfort'], preset_mode: 'comfort' } },
  'fan.klarta': { entity_id: 'fan.klarta', state: 'on', attributes: { friendly_name: 'Klarta', supported_features: 1 | 8 | 16 | 32,
    percentage: 50, percentage_step: 25, preset_modes: ['auto', 'sleep', 'manual'], preset_mode: 'auto' } },
  'sensor.klarta_pm2_5': { entity_id: 'sensor.klarta_pm2_5', state: '12', attributes: { friendly_name: 'Klarta PM2.5', device_class: 'pm25', unit_of_measurement: 'µg/m³' } },
  'sensor.klarta_filter_life': { entity_id: 'sensor.klarta_filter_life', state: '73', attributes: { friendly_name: 'Klarta Filtr', unit_of_measurement: '%', icon: 'mdi:air-filter' } },
  'switch.klarta_child_lock': { entity_id: 'switch.klarta_child_lock', state: 'off', attributes: { friendly_name: 'Klarta Blokada rodzicielska' } },
  'switch.klarta_light': { entity_id: 'switch.klarta_light', state: 'on', attributes: { friendly_name: 'Klarta Podświetlenie' } },
  'humidifier.smartmi': { entity_id: 'humidifier.smartmi', state: 'on', attributes: { friendly_name: 'Smartmi', humidity: 50,
    min_humidity: 30, max_humidity: 80, available_modes: ['Auto', 'Silent', 'Medium', 'High'], mode: 'Auto', action: 'humidifying' } },
  'sensor.smartmi_humidity': { entity_id: 'sensor.smartmi_humidity', state: '41', attributes: { friendly_name: 'Smartmi Wilgotność', device_class: 'humidity', unit_of_measurement: '%' } },
  'sensor.smartmi_water_level': { entity_id: 'sensor.smartmi_water_level', state: '62', attributes: { friendly_name: 'Smartmi Poziom wody', unit_of_measurement: '%', icon: 'mdi:water' } },
  'sensor.smartmi_temperature': { entity_id: 'sensor.smartmi_temperature', state: '21.6', attributes: { friendly_name: 'Smartmi Temperatura', device_class: 'temperature', unit_of_measurement: '°C' } },
  'switch.smartmi_child_lock': { entity_id: 'switch.smartmi_child_lock', state: 'off', attributes: { friendly_name: 'Smartmi Blokada rodzicielska' } },
  'switch.smartmi_buzzer': { entity_id: 'switch.smartmi_buzzer', state: 'on', attributes: { friendly_name: 'Smartmi Dźwięk' } },
  'select.smartmi_led_brightness': { entity_id: 'select.smartmi_led_brightness', state: 'dim', attributes: { friendly_name: 'Smartmi Jasność LED', options: ['bright', 'dim', 'off'] } },
  // Home Connect dishwasher (Bosch): a programme 62% done, salt fine, rinse aid low.
  'sensor.zmywarka_operation_state': { entity_id: 'sensor.zmywarka_operation_state', state: 'run',
    attributes: { friendly_name: 'Zmywarka Stan pracy', device_class: 'enum',
      options: ['inactive', 'ready', 'delayedstart', 'run', 'pause', 'actionrequired', 'finished', 'error', 'aborting'] } },
  'sensor.zmywarka_program_progress': { entity_id: 'sensor.zmywarka_program_progress', state: '62',
    attributes: { friendly_name: 'Zmywarka Postęp programu', unit_of_measurement: '%' } },
  'sensor.zmywarka_program_finish_time': { entity_id: 'sensor.zmywarka_program_finish_time',
    state: new Date(Date.now() + 42 * 60000).toISOString(), attributes: { friendly_name: 'Zmywarka Koniec programu', device_class: 'timestamp' } },
  'sensor.zmywarka_door': { entity_id: 'sensor.zmywarka_door', state: 'closed', attributes: { friendly_name: 'Zmywarka Drzwi', device_class: 'enum' } },
  'binary_sensor.zmywarka_remote_start': { entity_id: 'binary_sensor.zmywarka_remote_start', state: 'on', attributes: { friendly_name: 'Zmywarka Start zdalny' } },
  'sensor.zmywarka_salt_nearly_empty': { entity_id: 'sensor.zmywarka_salt_nearly_empty', state: 'off', attributes: { friendly_name: 'Zmywarka Sól' } },
  'sensor.zmywarka_rinse_aid_nearly_empty': { entity_id: 'sensor.zmywarka_rinse_aid_nearly_empty', state: 'present', attributes: { friendly_name: 'Zmywarka Nabłyszczacz' } },
  'switch.zmywarka_power': { entity_id: 'switch.zmywarka_power', state: 'on', attributes: { friendly_name: 'Zmywarka Zasilanie' } },
  'select.zmywarka_active_program': { entity_id: 'select.zmywarka_active_program', state: 'dishcare_dishwasher_program_eco_50',
    attributes: { friendly_name: 'Zmywarka Aktywny program', options: ['dishcare_dishwasher_program_eco_50', 'dishcare_dishwasher_program_auto_2',
      'dishcare_dishwasher_program_quick_45', 'dishcare_dishwasher_program_intensiv_70', 'dishcare_dishwasher_program_night_wash'] } },
  'button.zmywarka_pause_program': { entity_id: 'button.zmywarka_pause_program', state: 'unknown', attributes: { friendly_name: 'Zmywarka Wstrzymaj' } },
  'button.zmywarka_resume_program': { entity_id: 'button.zmywarka_resume_program', state: 'unknown', attributes: { friendly_name: 'Zmywarka Wznów' } },
  'button.zmywarka_stop_program': { entity_id: 'button.zmywarka_stop_program', state: 'unknown', attributes: { friendly_name: 'Zmywarka Zatrzymaj' } },
  // A Tuya air conditioner: no hvac_action, the mode says what it does.
  'climate.klima': { entity_id: 'climate.klima', state: 'cool', attributes: { friendly_name: 'Klimatyzacja',
    current_temperature: 25.5, temperature: 22, current_humidity: 48, hvac_modes: ['off', 'cool', 'heat', 'dry', 'fan_only', 'auto'],
    min_temp: 16, max_temp: 31, target_temp_step: 1, fan_modes: ['auto', 'low', 'middle', 'high'], fan_mode: 'auto',
    swing_modes: ['off', 'on'], swing_mode: 'on' } },
  'climate.sypialnia': { entity_id: 'climate.sypialnia', state: 'heat', attributes: { friendly_name: 'Grzejnik sypialnia',
    current_temperature: 19.8, temperature: 19, hvac_action: 'idle', hvac_modes: ['off', 'heat'], target_temp_step: 0.5 } },
};

// Weather and a few more lights for the home dashboard demo (demo/home.html).
const day = (i) => new Date(Date.now() + i * 86400000).toISOString();
const hour = (i) => new Date(Date.now() + i * 3600000).toISOString();
const FORECAST = {
  daily: [['partlycloudy', 11, 9, 0], ['rainy', 15, 12, 6], ['cloudy', 12, 8, 1], ['pouring', 10, 5, 14], ['sunny', 8, 2, 0], ['partlycloudy', 9, 4, 0]]
    .map(([condition, temperature, templow, precipitation], i) => ({ datetime: day(i), condition, temperature, templow, precipitation })),
  hourly: [['sunny', 10], ['sunny', 10], ['partlycloudy', 9], ['partlycloudy', 9], ['partlycloudy', 9], ['rainy', 8, 0.8], ['rainy', 8, 0.8], ['rainy', 8, 0.8], ['cloudy', 7], ['clear-night', 6], ['clear-night', 5], ['clear-night', 5]]
    .map(([condition, temperature, precipitation = 0], i) => ({ datetime: hour(i), condition, temperature, precipitation })),
};
Object.assign(states, {
  'weather.dom': { entity_id: 'weather.dom', state: 'partlycloudy', attributes: { friendly_name: 'Dom', temperature: 9, humidity: 83,
    wind_speed: 21, wind_speed_unit: 'km/h', uv_index: 1, pressure: 1012, temperature_unit: '°C' } },
  'light.kanapa': { entity_id: 'light.kanapa', state: 'on', attributes: { friendly_name: 'Kanapa', supported_color_modes: ['brightness'], color_mode: 'brightness', brightness: 150 } },
  'light.wyspa': { entity_id: 'light.wyspa', state: 'off', attributes: { friendly_name: 'Wyspa', supported_color_modes: ['brightness'] } },
  'light.lampa': { entity_id: 'light.lampa', state: 'off', attributes: { friendly_name: 'Lampa', supported_color_modes: ['onoff'], color_mode: 'onoff' } },
  'light.led_lustro': { entity_id: 'light.led_lustro', state: 'off', attributes: { friendly_name: 'LED lustro', supported_color_modes: ['brightness'] } },
  'media_player.tv': { entity_id: 'media_player.tv', state: 'on', attributes: { friendly_name: 'TV salon', app_name: 'Netflix' } },
  'sensor.salon_temperatura': { entity_id: 'sensor.salon_temperatura', state: '21.4', attributes: { unit_of_measurement: '°C', device_class: 'temperature' } },
  // Bambu Lab A1 mini (ha-bambulab); ?printer=pause|idle|done for the other states.
  ...(() => {
    const P = 'a1mini_0309ca';
    const mode = params.get('printer') || 'running';
    const run = mode === 'running' || mode === 'pause';
    const e = (id, state, attributes = {}) => ({ [id]: { entity_id: id, state, attributes } });
    return {
      ...e(`sensor.${P}_print_status`, mode === 'done' ? 'finish' : mode, { friendly_name: 'A1 mini Stan druku' }),
      ...e(`sensor.${P}_current_stage`, run ? 'printing' : 'idle'),
      ...e(`sensor.${P}_print_progress`, run ? '64' : mode === 'done' ? '100' : '0', { unit_of_measurement: '%' }),
      ...e(`sensor.${P}_remaining_time`, run ? '47' : '0', { unit_of_measurement: 'min' }),
      ...e(`sensor.${P}_task_name`, 'Uchwyt na słuchawki v2'),
      ...e(`sensor.${P}_current_layer`, run ? '142' : '0'),
      ...e(`sensor.${P}_total_layer_count`, run ? '221' : '0'),
      ...e(`sensor.${P}_nozzle_temperature`, run ? '219.6' : '31', { unit_of_measurement: '°C' }),
      ...e(`sensor.${P}_target_nozzle_temperature`, run ? '220' : '0', { unit_of_measurement: '°C' }),
      ...e(`sensor.${P}_bed_temperature`, run ? '64.8' : '27', { unit_of_measurement: '°C' }),
      ...e(`sensor.${P}_target_bed_temperature`, run ? '65' : '0', { unit_of_measurement: '°C' }),
      ...e(`select.${P}_printing_speed`, 'standard', { options: ['silent', 'standard', 'sport', 'ludicrous'] }),
      ...e(`light.${P}_chamber_light`, 'on', { friendly_name: 'A1 mini Światło' }),
      ...e(`camera.${P}_camera`, 'streaming', { friendly_name: 'A1 mini Kamera', entity_picture: '../themes/tlo-mgla-ciemne.jpg', access_token: 'demo' }),
      ...e(`button.${P}_pause_printing`, 'unknown'),
      ...e(`button.${P}_resume_printing`, 'unknown'),
      ...e(`button.${P}_stop_printing`, 'unknown'),
      ...e(`binary_sensor.${P}_hms_errors`, 'off'),
      ...e(`sensor.${P}_print_weight`, '38.4', { unit_of_measurement: 'g' }),
      ...e(`sensor.${P}_print_length`, '12.7', { unit_of_measurement: 'm' }),
      // No AMS: the external spool alone; ?ams=1 adds an AMS lite.
      ...e(`sensor.${P}_externalspool_external_spool`, 'Bambu PLA Matte', { color: `#${params.get('fil') || 'E86A4A'}FF`, type: 'PLA', name: 'Bambu PLA Matte', remain: -1, active: false, empty: false }),
      ...(params.get('ams') ? {
        ...e(`sensor.${P}_ams_1_tray_1`, 'PLA Basic', { color: '#F2F2F2FF', type: 'PLA', name: 'Bambu PLA Basic', remain: 72, active: false }),
        ...e(`sensor.${P}_ams_1_tray_2`, 'PLA Matte', { color: '#E86A4AFF', type: 'PLA', name: 'Bambu PLA Matte', remain: 41, active: run }),
        ...e(`sensor.${P}_ams_1_tray_3`, 'PETG', { color: '#2E3A59FF', type: 'PETG', name: 'Bambu PETG HF', remain: 88, active: false }),
        ...e(`sensor.${P}_ams_1_tray_4`, 'Empty', { color: '#00000000', type: '', empty: true }),
      } : {}),
    };
  })(),
  ...PVE.states,
  'camera.wejscie': { entity_id: 'camera.wejscie', state: 'streaming', attributes: { friendly_name: 'Wejście', entity_picture: '../themes/tlo-mgla-ciemne.jpg', access_token: 'demo' } },
  'todo.lista_zakupow': { entity_id: 'todo.lista_zakupow', state: '3', attributes: { friendly_name: 'Lista zakupów' } },
  'plant.monstera': { entity_id: 'plant.monstera', state: 'problem', attributes: { friendly_name: 'Monstera', moisture_status: 'Low' } },
  'sensor.zamiokulkas_battery': { entity_id: 'sensor.zamiokulkas_battery', state: '8', attributes: { friendly_name: 'Zamiokulkas', unit_of_measurement: '%', device_class: 'battery' } },
  'sensor.salon_wilgotnosc': { entity_id: 'sensor.salon_wilgotnosc', state: '31', attributes: { unit_of_measurement: '%', device_class: 'humidity' } },
});

const reg = (device, ids, extra = {}) => Object.fromEntries(ids.map((id) => [id, { entity_id: id, device_id: device, ...(extra[id] || {}) }]));
const ENTITIES = {
  ...PVE.entities,
  ...reg('dev_klarta', ['fan.klarta', 'sensor.klarta_pm2_5', 'sensor.klarta_filter_life', 'switch.klarta_child_lock', 'switch.klarta_light'],
    { 'sensor.klarta_filter_life': { entity_category: 'diagnostic' } }),
  ...reg('dev_smartmi', ['humidifier.smartmi', 'sensor.smartmi_humidity', 'sensor.smartmi_water_level', 'sensor.smartmi_temperature',
    'switch.smartmi_child_lock', 'switch.smartmi_buzzer', 'select.smartmi_led_brightness']),
  ...reg('dev_zmywarka', ['sensor.zmywarka_operation_state', 'sensor.zmywarka_program_progress', 'sensor.zmywarka_program_finish_time',
    'sensor.zmywarka_door', 'binary_sensor.zmywarka_remote_start', 'sensor.zmywarka_salt_nearly_empty', 'sensor.zmywarka_rinse_aid_nearly_empty',
    'switch.zmywarka_power', 'select.zmywarka_active_program', 'button.zmywarka_pause_program', 'button.zmywarka_resume_program',
    'button.zmywarka_stop_program']),
};
const DEVICES = { ...PVE.devices, dev_klarta: { id: 'dev_klarta', name: 'Klarta' }, dev_smartmi: { id: 'dev_smartmi', name: 'Smartmi' },
  dev_zmywarka: { id: 'dev_zmywarka', name: 'Zmywarka' } };

// The shopping list (todo.lista_zakupow).
let todoId = 0;
const todoSubs = new Set();
const TODO = ['Pomidory', 'Banany ×2', 'Cebula', 'Chleb', 'Bułki ×6', 'Mleko ×2', 'Jajka', 'Ser żółty', 'Kurczak', 'Makaron', 'Kawa', 'Papier toaletowy', 'Pieluchy', 'Zawiasy do szafki']
  .map((summary) => ({ uid: `t${++todoId}`, summary, status: 'needs_action' }))
  .concat(['Masło', 'Woda ×2', 'Jogurt naturalny'].map((summary) => ({ uid: `t${++todoId}`, summary, status: 'completed' })));
window.__todo = TODO;
window.__userData = {};

function makeHass() {
  return {
    states,
    user: { name: 'Michał Czarnecki' },
    panels: { lovelace: { url_path: 'lovelace', title: null }, ma: { url_path: 'd5369777_music_assistant', title: 'Music Assistant' } },
    connection: {
      subscribeMessage(cb, msg) {
        if (msg.type === 'todo/item/subscribe') {
          const send = () => cb({ items: TODO.map((i) => ({ ...i })) });
          todoSubs.add(send);
          setTimeout(send, 50);
          return Promise.resolve(() => todoSubs.delete(send));
        }
        if (msg.type === 'weather/subscribe_forecast') setTimeout(() => cb({ type: msg.forecast_type, forecast: (window.__forecast && window.__forecast[msg.forecast_type]) || FORECAST[msg.forecast_type] }), 50);
        return Promise.resolve(() => {});
      },
    },
    entities: ENTITIES,
    devices: DEVICES,
    async callWS(msg) {
      window.__wsCalls.push(msg);
      await new Promise((r) => setTimeout(r, 150));
      if (msg.type === 'history/history_during_period') {
        // A smooth day of temperature and humidity readings, every 20 minutes.
        const start = Date.parse(msg.start_time);
        const out = {};
        msg.entity_ids.forEach((id, k) => {
          const base = Number((states[id] && states[id].state) || 20);
          out[id] = Array.from({ length: 72 }, (_, i) => ({ lu: (start + i * 1200000) / 1000,
            // a real sensor: a slow wave, plus jitter and 0.1° / 1% steps
            s: String(Math.round((base + (k ? 6 : 1.2) * Math.sin(i / 9 + k) - (k ? 0 : 0.6) * Math.cos(i / 4)
              + (k ? 2.5 : 0.35) * Math.sin(i * 7.3) * Math.cos(i * 3.1)) * 10) / 10) }));
        });
        return out;
      }
      if (msg.type === 'frontend/get_user_data') return { value: window.__userData[msg.key] || null };
      if (msg.type === 'frontend/set_user_data') { window.__userData[msg.key] = JSON.parse(JSON.stringify(msg.value)); return null; }
      if (msg.type === 'config_entries/get') return [{ entry_id: 'ma1', state: 'loaded' }];
      if (msg.type === 'call_service' && msg.service === 'get_library') {
        if (broken === 'ma') throw new Error('Service not found');
        return { context: {}, response: { items: PLAYLISTS.slice(0, msg.service_data.limit) } };
      }
      if (msg.type === 'call_service' && msg.domain === 'roborock' && msg.service === 'get_maps') {
        if (window.__noMaps) throw new Error('Service not found');
        return { context: {}, response: { [msg.target.entity_id]: { maps: [{ flag: 0, name: 'Mieszkanie', rooms: {
          16: 'Salon', 17: 'Sypialnia', 18: 'Łazienka', 19: 'Pokoik', 20: 'Korytarz', 21: 'Przedpokój' } }] } } };
      }
      throw new Error('unknown ws ' + msg.type);
    },
    async callService(domain, service, data = {}, target = {}) {
      window.__calls.push([domain, service, data, target]);
      // ?lag=1500: devices that take their time (Zigbee, cloud) before HA reports the new state.
      if (params.get('lag')) await new Promise((r) => setTimeout(r, Number(params.get('lag'))));
      if (domain === 'todo') {
        if (window.__todoBroken) throw new Error('brak połączenia');
        const at = TODO.find((i) => i.uid === data.item || i.summary === data.item);
        if (service === 'add_item') TODO.push({ uid: `t${++todoId}`, summary: data.item, status: 'needs_action' });
        if (service === 'update_item') Object.assign(at, data.rename ? { summary: data.rename } : {}, data.status ? { status: data.status } : {});
        if (service === 'remove_item') for (const u of [data.item].flat()) TODO.splice(TODO.findIndex((i) => i.uid === u), 1);
        await new Promise((r) => setTimeout(r, 60));
        todoSubs.forEach((send) => send());
        return;
      }
      const id = target.entity_id || data.entity_id;
      if (Array.isArray(id)) {
        for (const one of id) await this.callService(domain, service, { ...data, entity_id: one });
        window.__calls.splice(window.__calls.length - id.length, id.length);
        return;
      }
      const s = states[id];
      if (!s) return;
      const grouped = (a, b) => (states[a].attributes.group_members || []).includes(b);
      const startsStream = (domain === 'music_assistant' && service === 'play_media') ||
        (service === 'media_play_pause' && s.state !== 'playing');
      if (startsStream) {
        const other = Object.values(states).find((o) => o.entity_id !== id && o.entity_id.startsWith('media_player.') &&
          o.state === 'playing' && !grouped(o.entity_id, id));
        if (other) throw new Error('Spotify [ixi09] has reached its limit of 1 simultaneous streams. Stop playback on another player and try again.');
      }
      const set = (eid, patch, attrs = {}) => {
        states = { ...states, [eid]: { ...states[eid], ...patch, attributes: { ...states[eid].attributes, ...attrs } } };
      };
      if (domain === 'music_assistant' && service === 'transfer_queue') {
        const src = states[data.source_player];
        const { media_title, media_artist, entity_picture } = src.attributes;
        set(id, { state: 'playing' }, { media_title, media_artist, entity_picture });
        set(data.source_player, { state: 'idle' }, { media_title: undefined, media_artist: undefined, entity_picture: undefined });
        return publish();
      }
      if (domain === 'media_player' && service === 'join') {
        const members = [id, ...data.group_members];
        members.forEach((m) => set(m, {}, { group_members: members }));
        return publish();
      }
      if (domain === 'media_player' && service === 'unjoin') {
        const leader = Object.values(states).find((o) => o.entity_id !== id && (o.attributes.group_members || []).includes(id));
        set(id, {}, { group_members: [id] });
        if (leader) set(leader.entity_id, {}, { group_members: leader.attributes.group_members.filter((m) => m !== id) });
        return publish();
      }
      if (domain === 'button' && service === 'press') {
        const op = { pause_program: 'pause', resume_program: 'run', stop_program: 'ready' }[id.replace('button.zmywarka_', '')];
        if (op) set('sensor.zmywarka_operation_state', { state: op });
        return publish();
      }
      const next = { ...s, attributes: { ...s.attributes } };
      if (domain === 'homeassistant' && service === 'toggle') next.state = s.state === 'on' ? 'off' : 'on';
      if (domain === 'homeassistant' && service === 'turn_on') next.state = 'on';
      if (domain === 'homeassistant' && service === 'turn_off') next.state = 'off';
      if (domain === 'music_assistant' && service === 'play_media') {
        const p = PLAYLISTS.find((x) => x.uri === data.media_id);
        Object.assign(next.attributes, { media_title: `${p.name} – utwór 1`, media_artist: 'Music Assistant', entity_picture: p.image });
        next.state = 'playing';
      }
      if (service === 'media_stop') next.state = 'idle';
      if (domain === 'vacuum') {
        next.state = { start: 'cleaning', pause: 'paused', stop: 'idle', return_to_base: 'returning' }[service] || s.state;
        if (service === 'set_fan_speed') { next.state = s.state; next.attributes.fan_speed = data.fan_speed; }
      }
      if (domain === 'media_player' && service === 'turn_off') next.state = 'off';
      if (domain === 'media_player' && service === 'turn_on') next.state = 'idle';
      if (domain === 'climate') {
        if (service === 'turn_off') next.state = 'off';
        if (service === 'turn_on') next.state = (s.attributes.hvac_modes || []).includes('cool') ? 'cool' : 'heat';
        if (service === 'set_fan_mode') next.attributes.fan_mode = data.fan_mode;
        if (service === 'set_swing_mode') next.attributes.swing_mode = data.swing_mode;
        if (service === 'set_temperature') next.attributes.temperature = data.temperature;
        if (service === 'set_hvac_mode') next.state = data.hvac_mode;
        if (service === 'set_preset_mode') next.attributes.preset_mode = data.preset_mode;
        if ('hvac_action' in s.attributes) next.attributes.hvac_action = next.state !== 'off' && next.attributes.temperature > next.attributes.current_temperature ? 'heating' : next.state === 'off' ? 'off' : 'idle';
      }
      if (['fan', 'humidifier', 'switch'].includes(domain) && service === 'turn_off') next.state = 'off';
      if (['fan', 'humidifier', 'switch'].includes(domain) && service === 'turn_on') next.state = 'on';
      if (domain === 'fan' && service === 'set_percentage') Object.assign(next.attributes, { percentage: data.percentage, preset_mode: 'manual' });
      if (domain === 'fan' && service === 'set_preset_mode') next.attributes.preset_mode = data.preset_mode;
      if (domain === 'humidifier' && service === 'set_humidity') next.attributes.humidity = data.humidity;
      if (domain === 'humidifier' && service === 'set_mode') next.attributes.mode = data.mode;
      if (domain === 'select' && service === 'select_option') next.state = data.option;
      if (domain === 'light' && service === 'turn_off') next.state = 'off';
      if (domain === 'light' && service === 'turn_on') {
        next.state = 'on';
        if (data.brightness_pct) next.attributes.brightness = Math.round((data.brightness_pct / 100) * 255);
        if (data.rgb_color) Object.assign(next.attributes, { rgb_color: data.rgb_color, color_temp_kelvin: undefined });
        if (data.color_temp_kelvin) Object.assign(next.attributes, { color_temp_kelvin: data.color_temp_kelvin, rgb_color: undefined });
      }
      if (service === 'media_play') next.state = 'playing';
      if (service === 'media_pause') next.state = 'paused';
      if (service === 'media_play_pause') next.state = s.state === 'playing' ? 'paused' : 'playing';
      if (service === 'volume_set') next.attributes.volume_level = data.volume_level;
      states = { ...states, [id]: next };
      publish();
    },
  };
}

function publish() {
  document.querySelectorAll('floorplan-card, [data-hass]').forEach((c) => (c.hass = makeHass()));
}

// Simulates periodic state pushes from Home Assistant.
window.__tick = publish;
window.fakeHass = makeHass;
