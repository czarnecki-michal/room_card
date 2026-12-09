// Registry of entity-type modules. A module is:
//   { badge(stateObj, conf) -> {icon, active, pulse, unavailable},
//     tap(ctx) -> void, popup?(ctx) -> HTMLElement }
// with ctx = { hass, conf, stateObj, card }.
import { defaultModule } from './default.js';

const modules = new Map([['default', defaultModule]]);
const DOMAIN_MODULES = { media_player: 'speaker', light: 'light', vacuum: 'vacuum', climate: 'climate', fan: 'fan', humidifier: 'humidifier' };

export function registerModule(name, mod) {
  modules.set(name, mod);
}

export function moduleFor(conf) {
  if (conf.type && modules.has(conf.type)) return modules.get(conf.type);
  if (conf.type) return defaultModule;
  const domain = String(conf.entity).split('.')[0];
  const byDomain = DOMAIN_MODULES[domain];
  return (byDomain && modules.get(byDomain)) || defaultModule;
}
