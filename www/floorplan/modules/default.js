// Default module: on/off toggle for simple domains, more-info for the rest.

export const TOGGLE_DOMAINS = ['light', 'switch', 'fan', 'humidifier', 'input_boolean'];

export const DOMAIN_ICONS = {
  light: 'mdi:lightbulb',
  fan: 'mdi:fan',
  humidifier: 'mdi:air-humidifier',
  vacuum: 'mdi:robot-vacuum',
  switch: 'mdi:power-plug',
  media_player: 'mdi:speaker',
};

const domainOf = (entityId) => String(entityId).split('.')[0];

export const defaultModule = {
  badge(stateObj, conf) {
    if (!stateObj) return { icon: 'mdi:help', active: false, pulse: false, unavailable: true };
    const icon =
      conf.icon || stateObj.attributes.icon || DOMAIN_ICONS[domainOf(conf.entity)] || 'mdi:circle';
    return {
      icon,
      active: stateObj.state === 'on' || stateObj.state === 'cleaning',
      pulse: false,
      unavailable: stateObj.state === 'unavailable',
    };
  },
  tap({ hass, card, conf, stateObj }) {
    if (TOGGLE_DOMAINS.includes(domainOf(conf.entity))) {
      if (card && card.setOptimistic && stateObj && (stateObj.state === 'on' || stateObj.state === 'off')) {
        card.setOptimistic(conf.entity, stateObj.state === 'on' ? 'off' : 'on');
      }
      hass.callService('homeassistant', 'toggle', { entity_id: conf.entity });
    } else {
      card.fireMoreInfo(conf.entity);
    }
  },
};
