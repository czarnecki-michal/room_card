import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isLocalHost, safeImageUrl } from '../../www/floorplan/image-url.js';

const remote = new URL('https://abc.ui.nabu.casa/lovelace/0');
const home = new URL('http://192.168.1.10:8123/lovelace/0');

test('isLocalHost knows home-network addresses', () => {
  for (const h of ['192.168.1.5', '10.0.0.2', '172.20.1.1', '127.0.0.1', 'localhost', 'nas.local', 'homeassistant', '[fd00::1]', '100.101.1.1']) {
    assert.ok(isLocalHost(h), h);
  }
  for (const h of ['abc.ui.nabu.casa', '8.8.8.8', 'i.scdn.co', '172.32.0.1']) assert.ok(!isLocalHost(h), h);
});

test('safeImageUrl: same origin and public pictures stay', () => {
  assert.equal(safeImageUrl('/api/media_player_proxy/media_player.a?token=x', null, remote), '/api/media_player_proxy/media_player.a?token=x');
  assert.equal(safeImageUrl('https://i.scdn.co/image/ab', null, remote), 'https://i.scdn.co/image/ab');
  assert.equal(safeImageUrl(null, null, remote), null);
});

test('safeImageUrl: a home-network picture on a page from the internet goes through HA or is dropped', () => {
  const mass = 'http://192.168.1.20:8097/imageproxy?path=abc';
  const player = { entity_id: 'media_player.salon', attributes: { access_token: 't0k' } };
  assert.match(safeImageUrl(mass, player, remote), /^\/api\/media_player_proxy\/media_player\.salon\?token=t0k&cache=/);
  assert.equal(safeImageUrl(mass, null, remote), null);
  // At home the browser may reach it directly (same network, no prompt).
  assert.equal(safeImageUrl(mass, null, home), mass);
  // Plain http picture on an https page is blocked by the browser anyway.
  assert.equal(safeImageUrl('http://covers.example.com/a.jpg', null, remote), null);
});
