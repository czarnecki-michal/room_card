// Home appliances through Home Connect (Bosch / Siemens dishwashers, washers, dryers): the device's
// operation state, programme progress, finish time, door, programmes and pause / resume / stop,
// found by name among the entities of the same device.
import { sending, track } from '../live.js';
import { registerModule } from './registry.js';
import { escapeHtml } from '../plan-render.js';
import { paint, on } from '../paint.js';
import { BASE_STYLE } from './popup-style.js';
import { deviceSiblings, deviceName, siblingsHtml, bindSiblings, SIBLING_STYLE } from './device.js';
import { heroHtml, HERO_STYLE } from './hero.js';

// Last part of a Home Connect value: 'BSH.Common.EnumType.OperationState.Run' / 'run' -> 'run'.
const tail = (v) => String(v || '').split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '');

const STATES = {
  inactive: 'Wyłączona', ready: 'Gotowa', delayedstart: 'Start opóźniony', run: 'Pracuje', pause: 'Pauza',
  actionrequired: 'Wymaga działania', finished: 'Zakończona', error: 'Błąd', aborting: 'Przerywanie',
  on: 'Włączona', off: 'Wyłączona', unavailable: 'Niedostępna',
};
const RUNNING = new Set(['run', 'delayedstart', 'pause', 'aborting', 'actionrequired']);

const PROGRAMS = {
  eco50: 'Eco 50°', auto1: 'Auto 35–45°', auto2: 'Auto 45–65°', auto3: 'Auto 65–75°', intensiv70: 'Intensywny 70°',
  intensiv45: 'Intensywny 45°', intensivpower: 'Intensywny', quick45: 'Szybki 45°', quick65: 'Szybki 65°',
  glas40: 'Delikatny 40°', glasscare: 'Szkło', nightwash: 'Nocny', kurz60: 'Krótki 60°', prerinse: 'Płukanie wstępne',
  machinecare: 'Czyszczenie maszyny', expresssparkly65: 'Ekspres 65°', steamfresh: 'Odświeżanie parą',
  maximumcleaning: 'Maksymalne czyszczenie', mixedload: 'Mieszany', silence: 'Cichy', quickd: 'Szybki',
  cotton: 'Bawełna', easycare: 'Syntetyki', mix: 'Mieszane', delicatessilk: 'Delikatne / jedwab', wool: 'Wełna',
  rinse: 'Płukanie', spin: 'Wirowanie', drum: 'Czyszczenie bębna',
};

export function programName(option) {
  const raw = String(option || '');
  const key = raw.replace(/^.*program[._]/i, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (PROGRAMS[key]) return PROGRAMS[key];
  const words = raw.replace(/^.*program[._]/i, '').split(/[._\s]+/).filter(Boolean);
  const t = words.join(' ').replace(/([a-z])(\d)/gi, '$1 $2');
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : raw;
}

const find = (list, re) => list.find((x) => re.test(x.id)) || null;

function minutesTo(iso, now) {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? Math.max(0, Math.round((t - now) / 60000)) : null;
}

const hhmm = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// Everything the badge and the popup need: { kind, state, label, running, finished, progress (0..100|null),
// finishAt ('14:35'|null), minutesLeft, door ('open'|'closed'|'locked'|null), program, programs, selectId,
// power ({ id, on }|null), buttons { pause, resume, stop }, remote (true|false|null), warnings, used }.
export function applianceInfo(hass, entityId, related = [], now = Date.now()) {
  const st = hass && hass.states[entityId];
  const sib = deviceSiblings(hass, entityId, related);
  const all = [{ id: entityId, value: st ? st.state : 'unavailable', unit: '', deviceClass: st && st.attributes.device_class }, ...sib.sensors];
  const used = new Set([entityId]);
  const take = (x) => { if (x) used.add(x.id); return x; };
  const opState = take(find(all, /operation_state$/)) || (st && /^sensor\./.test(entityId) ? all[0] : null);
  const stateKey = opState ? tail(opState.value) : st ? tail(st.state) : 'unavailable';
  const progressS = take(find(sib.sensors, /program_progress$|progress$/));
  const finishS = take(find(sib.sensors, /finish_time$|program_finish$/));
  const remainS = take(find(sib.sensors, /remaining_program_time$|remaining_time$/));
  const doorS = take(find(sib.sensors, /door(_state)?$/));
  const powerSw = sib.switches.find((x) => /_power$/.test(x.id)) || null;
  const program = sib.selects.find((x) => /active_program$/.test(x.id)) || sib.selects.find((x) => /selected_program$|_program$/.test(x.id)) || null;
  const remoteS = take(find(sib.sensors, /remote_(control_)?start(_allowed)?$/));
  const warn = (re, text) => {
    const s = take(find(sib.sensors, re));
    return s && /present|on|nearly|empty|true/i.test(tail(s.value)) && !/^off$|confirmed|false/.test(tail(s.value)) ? text : null;
  };
  const warnings = [
    warn(/salt_nearly_empty$|salt$/, 'Uzupełnij sól'),
    warn(/rinse_aid_nearly_empty$|rinse_aid$/, 'Uzupełnij nabłyszczacz'),
  ].filter(Boolean);
  const progressN = progressS && Number(progressS.value);
  const progress = Number.isFinite(progressN) ? Math.max(0, Math.min(100, Math.round(progressN))) : null;
  let finishIso = finishS && finishS.value && !/unknown|unavailable/.test(finishS.value) ? finishS.value : null;
  if (!finishIso && remainS && Number.isFinite(Number(remainS.value))) {
    const secs = /min/.test(remainS.unit) ? Number(remainS.value) * 60 : Number(remainS.value);
    finishIso = new Date(now + secs * 1000).toISOString();
  }
  const running = RUNNING.has(stateKey);
  const finished = stateKey === 'finished';
  const doorKey = doorS ? tail(doorS.value) : null;
  const door = doorKey ? (doorKey === 'on' || doorKey === 'open' ? 'open' : doorKey === 'locked' ? 'locked' : 'closed') : null;
  const btn = (re) => (sib.buttons.find((b) => re.test(b.id)) || {}).id || null;
  const kind = /pralk|washer(?!.*dish)/i.test(entityId) && !/dish|zmywark/i.test(entityId) ? 'washer'
    : /dryer|suszark/i.test(entityId) ? 'dryer' : 'dishwasher';
  return {
    kind,
    state: stateKey,
    label: STATES[stateKey] || (opState ? opState.value : st ? st.state : 'Niedostępna'),
    running,
    finished,
    progress,
    finishAt: finishIso && running ? hhmm(finishIso) : null,
    minutesLeft: finishIso && running ? minutesTo(finishIso, now) : null,
    door,
    program: program && program.value && !/unknown|unavailable/.test(program.value) ? programName(program.value) : null,
    programs: program ? program.options : [],
    programValue: program ? program.value : null,
    selectId: program ? program.id : null,
    power: powerSw ? { id: powerSw.id, on: powerSw.on } : null,
    buttons: { pause: btn(/pause/), resume: btn(/resume/), stop: btn(/stop/) },
    remote: remoteS ? /on|true|allowed/.test(tail(remoteS.value)) : null,
    warnings,
    used,
    sib,
  };
}

const ICONS = { dishwasher: 'mdi:dishwasher', washer: 'mdi:washing-machine', dryer: 'mdi:tumble-dryer' };

export const applianceModule = {
  badge(stateObj, conf, hass) {
    if (!stateObj) return { icon: 'mdi:help', active: false, pulse: false, unavailable: true };
    const info = applianceInfo(hass, conf.entity, conf.related);
    return {
      icon: conf.icon || ICONS[info.kind],
      active: info.running || info.finished,
      pulse: info.finished,
      unavailable: stateObj.state === 'unavailable',
      color: info.finished ? 'rgb(74,222,128)' : null,
      label: info.running ? (info.progress !== null ? `${info.progress}%` : info.finishAt ? `do ${info.finishAt}` : null)
        : info.finished ? 'Gotowe' : info.warnings.length ? '⚠' : null,
    };
  },
  tap(ctx) {
    const el = document.createElement('floorplan-appliance-popup');
    el.conf = ctx.conf;
    el.hass = ctx.hass;
    ctx.card.openPopup(el, ctx.anchor);
  },
};

registerModule('appliance', applianceModule);
registerModule('dishwasher', applianceModule);

const STYLE = BASE_STYLE + SIBLING_STYLE + HERO_STYLE + `
  .note { font-size:.75rem; opacity:.6; margin-top:6px; }
  .chips button.on { background: var(--primary-color, #4fa3ff); }
`;

if (typeof HTMLElement !== 'undefined' && !customElements.get('floorplan-appliance-popup')) {
  customElements.define('floorplan-appliance-popup', class extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
    }

    set hass(hass) {
      this._hass = hass;
      this._render();
    }

    _call(domain, service, data) {
      Promise.resolve(this._hass.callService(domain, service, data)).catch((err) =>
        console.warn(`floorplan-card: ${domain}.${service} failed`, err));
    }

    // A command the machine answers by changing its state.
    _send(what, domain, service, data) {
      if (sending(this.conf.entity)) return;
      const undo = track(this._hass, this, this.conf.entity, what);
      Promise.resolve(this._hass.callService(domain, service, data)).catch((err) => {
        console.warn(`floorplan-card: ${domain}.${service} failed`, err);
        undo();
      });
    }

    _render() {
      const st = this._hass.states[this.conf.entity];
      const i = applianceInfo(this._hass, this.conf.entity, this.conf.related);
      const key = JSON.stringify([i.state, i.progress, i.finishAt, i.minutesLeft, i.door, i.program, i.programs, i.power,
        i.remote, i.warnings, i.sib, st && st.state, sending(this.conf.entity)]);
      if (key === this._key) return;
      this._key = key;
      // The appliance's name ("Zmywarka"), not its state sensor's ("Zmywarka Stan pracy").
      const name = this.conf.name || deviceName(this._hass, this.conf.entity) || (st && st.attributes.friendly_name) || this.conf.entity;
      const doorName = { open: 'Otwarte', closed: 'Zamknięte', locked: 'Zablokowane' };
      const ring = i.running
        ? { value: (i.progress ?? 0) / 100, big: i.progress !== null ? String(i.progress) : '…', unit: i.progress !== null ? '%' : '',
          caption: i.minutesLeft !== null ? `zostało ${i.minutesLeft} min` : i.label, color: i.state === 'pause' ? '#facc15' : '#38bdf8',
          live: i.state !== 'pause', fx: i.state === 'pause' ? null : 'bubbles', icon: ICONS[i.kind] }
        : i.finished
          ? { value: 1, big: '✓', caption: 'gotowe', color: '#4ade80', icon: ICONS[i.kind] }
          : { value: 0, big: '', caption: i.label, color: '#64748b', icon: ICONS[i.kind] };
      const facts = [
        i.program ? { icon: 'mdi:playlist-play', name: 'Program', value: i.program } : null,
        i.finishAt ? { icon: 'mdi:clock-end', name: 'Koniec o', value: i.finishAt } : null,
        i.door ? { icon: i.door === 'open' ? 'mdi:door-open' : 'mdi:door-closed', name: 'Drzwi', value: doorName[i.door], warn: i.door === 'open' && i.running } : null,
        i.remote === null ? null : { icon: 'mdi:remote', name: 'Start zdalny', value: i.remote ? 'włączony' : 'wyłączony' },
        ...i.warnings.map((w) => ({ icon: 'mdi:alert-outline', name: w, warn: true })),
      ];
      // Sent, and the machine has not changed yet: no second press that would undo the first.
      const sent = sending(this.conf.entity);
      const b = (id, icon, label, primary) => (id
        ? `<button data-press="${escapeHtml(id)}" ${sent ? 'disabled' : ''} class="${primary ? 'primary' : ''} ${sent === id ? 'sent wait' : ''}"><ha-icon icon="${icon}"></ha-icon>${label}</button>` : '');
      const controls = [
        i.state === 'pause' ? b(i.buttons.resume, 'mdi:play', 'Wznów', true) : i.running ? b(i.buttons.pause, 'mdi:pause', 'Pauza', true) : '',
        i.running ? b(i.buttons.stop, 'mdi:stop', 'Stop') : '',
      ].join('');
      const canStart = !i.running && i.selectId && i.programs.length && i.remote !== false;
      const rest = { ...i.sib, sensors: i.sib.sensors.filter((x) => !i.used.has(x.id)), switches: i.sib.switches.filter((x) => !i.power || x.id !== i.power.id),
        selects: i.sib.selects.filter((x) => x.id !== i.selectId) };
      paint(this.shadowRoot, `<style>${STYLE}</style>
        <div class="head"><h2>${escapeHtml(name)}<div class="sub">${escapeHtml(i.label)}${sent ? ' · wysłano…' : ''}</div></h2>
          ${i.power ? `<button class="power main ${i.power.on ? 'on' : ''}" aria-label="Zasilanie"></button>` : ''}</div>
        ${heroHtml(ring, facts)}
        ${controls ? `<div class="label">Sterowanie</div><div class="btns">${controls}</div>` : ''}
        ${i.programs.length && !i.running ? `<div class="label">${canStart ? 'Uruchom program' : 'Programy'}</div><div class="chips">${i.programs
          .map((p) => `<button data-program="${escapeHtml(p)}" class="${(sent ? p === sent : p === i.programValue) ? 'on' : ''} ${p === sent ? 'sent wait' : ''}" ${canStart && !sent ? '' : 'disabled'}>${escapeHtml(programName(p))}</button>`)
          .join('')}</div>${i.remote === false ? '<div class="note">Żeby uruchamiać zdalnie, włącz „Start zdalny” na zmywarce.</div>' : ''}` : ''}
        ${siblingsHtml(rest)}`);
      const root = this.shadowRoot;
      const pw = root.querySelector('.power.main');
      if (pw) on(pw, 'click', () => this._call('switch', i.power.on ? 'turn_off' : 'turn_on', { entity_id: i.power.id }));
      root.querySelectorAll('button[data-press]').forEach((x) =>
        on(x, 'click', () => this._send(x.dataset.press, 'button', 'press', { entity_id: x.dataset.press })));
      root.querySelectorAll('button[data-program]').forEach((x) =>
        on(x, 'click', () => this._send(x.dataset.program, 'select', 'select_option', { entity_id: i.selectId, option: x.dataset.program })));
      bindSiblings(root, (d, s, data) => this._call(d, s, data));
    }
  });
}
