import test from 'node:test';
import assert from 'node:assert/strict';
import { findServers, serverInfo, sizeText, sinceText } from '../../www/floorplan/home/proxmox-card.js';

function build(platform, list) {
  const hass = { states: {}, entities: {}, devices: {} };
  for (const [dev, name, model, vals] of list) {
    hass.devices[dev] = { id: dev, name, model };
    for (const [key, state, unit, dc] of vals) {
      const id = `sensor.${dev}_${key || 'czas'}`;
      hass.states[id] = { entity_id: id, state: String(state), attributes: { unit_of_measurement: unit, device_class: dc } };
      hass.entities[id] = { device_id: dev, platform, translation_key: key };
    }
  }
  return hass;
}

test('proxmox: core integration', () => {
  const h = build('proxmoxve', [
    ['s1', 'Storage (local)', 'Storage', [['storage_used', 50, 'GiB'], ['storage_total', 100, 'GiB'], ['storage_used_percentage', 50, '%']]],
    ['c1', 'adguard', 'Container', [['container_status', 'stopped'], ['container_cpu', 0, '%']]],
    ['n1', 'pve', 'Node', [['node_status', 'online'], ['node_cpu', 12, '%'], ['node_memory', 8, 'GiB'], ['node_max_memory', 16, 'GiB'], ['node_disk', 512, 'MiB'], ['node_max_disk', 1, 'GiB'], [undefined, '2026-01-01T00:00:00Z', undefined, 'uptime']]],
  ]);
  const s = findServers(h);
  assert.deepEqual(s.map((x) => [x.kind, x.name]), [['node', 'pve'], ['container', 'adguard'], ['storage', 'local']]);
  const n = serverInfo(h, s[0]);
  assert.equal(n.on, true);
  assert.equal(n.cpu, 12);
  assert.equal(n.mem, 50);
  assert.equal(n.disk, 50);
  assert.ok(s[0].parts.uptime);
  assert.equal(serverInfo(h, s[1]).on, false);
  assert.equal(serverInfo(h, s[2]).disk, 50);
  assert.equal(findServers(h, { hide: ['adguard'] }).length, 2);
});

test('proxmox: the HACS integration, whose node model is the processor name', () => {
  const h = build('proxmoxve_custom', [['n1', 'Node pve', 'Intel N100', [['node_status', 'online'], ['cpu_used', 5, '%'], ['memory_used_perc', 40, '%'], ['disk_used_perc', 20, '%']]]]);
  const [n] = findServers(h);
  assert.equal(n.kind, 'node');
  assert.equal(n.name, 'pve');
  assert.equal(serverInfo(h, n).mem, 40);
});

test('proxmox: no integration, unavailable values, texts', () => {
  assert.deepEqual(findServers({ states: {}, entities: {}, devices: {} }), []);
  const h = build('proxmoxve', [['n1', 'pve', 'Node', [['node_status', 'unavailable'], ['node_cpu', 'unavailable', '%']]]]);
  assert.equal(serverInfo(h, findServers(h)[0]).cpu, null);
  assert.equal(sizeText(1.5 * 2 ** 40), '1,5 TB');
  assert.equal(sinceText('2026-01-01T00:00:00Z', Date.parse('2026-01-11T00:00:00Z')), '10 dni');
});
