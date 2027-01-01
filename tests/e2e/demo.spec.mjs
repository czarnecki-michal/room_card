// End-to-end check of the demo page (fake hass) with Playwright.
// Usage: node tests/e2e/demo.spec.mjs [screenshotDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const shots = process.argv[2] || null;
const DIST = process.env.DIST ? (await import('node:fs')).readFileSync(path.join(root, 'dist/floorplan-card.js'), 'utf8') : null;
async function useDist(pg) {
  if (!DIST) return;
  await pg.route('**/www/floorplan/floorplan-card.js', (r) => r.fulfill({ body: DIST, contentType: 'text/javascript' }));
  await pg.route('**/www/floorplan/modules/**', (r) => r.abort());
}

const PORT = 8765;

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], {
  cwd: root, stdio: 'ignore',
});
const base = `http://127.0.0.1:${PORT}/demo/index.html`;
const card = (page, sel) => page.locator(`floorplan-card ${sel}`);
// 3D: walls, turning and picking lights are in the "more" menu.
const openMenu = async (page) => { if (!(await card(page, '.v-menu.open').count())) await card(page, '.v-more').click(); };
const popup = (page, sel) => page.locator(`.fp-popup-host ${sel}`);
// Press and hold a badge (lights: opens their popup).
const hold = async (loc) => {
  const page = loc.page();
  const b = await loc.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(650);
  await page.mouse.up();
};

async function waitServer() {
  for (let i = 0; i < 50; i++) {
    try { await fetch(base); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('server did not start');
}

// Screen point of a room's middle in the 3D view, and a tap there.
async function roomPoint(pg, name) {
  return pg.evaluate((name) => {
    const c = document.querySelector('floorplan-card');
    const r = c._plan.rooms.find((x) => x.name && x.name.startsWith(name));
    const p = c._twin.api.project(r.center[0], r.center[1], 0);
    const b = c.shadowRoot.querySelector('.stage').getBoundingClientRect();
    return { x: b.left + p.x, y: b.top + p.y };
  }, name);
}
async function clickRoom(pg, name) {
  const pt = await roomPoint(pg, name);
  await pg.mouse.click(pt.x, pt.y);
}

let failed = 0;
async function check(name, fn) {
  try { await fn(); console.log(`ok - ${name}`); }
  catch (e) { failed++; console.log(`not ok - ${name}\n  ${process.env.DEBUG ? e.message : e.message.split('\n')[0]}`); }
}

try {
  await waitServer();
  const browser = await chromium.launch();
  const _newPage = browser.newPage.bind(browser);
  browser.newPage = async (o) => { const pg = await _newPage(o); pg.setDefaultTimeout(3000); await useDist(pg); return pg; };
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await card(page, 'svg.plan').waitFor({ timeout: 5000 }).catch(() => {});

  await check('plan has 8 rooms', async () => assert.equal(await card(page, 'path.room').count(), 8));
  await check('furniture from Sweet Home: symbols and model outlines', async () => {
    assert.ok(await card(page, 'svg .furn').count() > 30);
    assert.ok(await card(page, 'svg .furn.k-chair path.f-base').count() >= 3, 'chairs drawn from their models');
    assert.ok(await card(page, 'svg .furn.k-bed rect.f-line').count() >= 1, 'bed keeps its pillows');
  });
  await check('room names stay inside their rooms', async () => {
    const bad = await page.evaluate(() => {
      const root = document.querySelector('floorplan-card').shadowRoot;
      const out = [];
      for (const t of root.querySelectorAll('svg .room-label')) {
        const room = root.querySelector(`path.room[data-room-id="${t.dataset.roomId}"]`);
        const r = t.getBoundingClientRect();
        const svg = room.ownerSVGElement;
        const m = svg.getScreenCTM().inverse();
        for (const [x, y] of [[r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2]]) {
          const p = new DOMPoint(x, y).matrixTransform(m);
          if (!room.isPointInFill(p)) { out.push(t.textContent); break; }
        }
      }
      return out;
    });
    assert.deepEqual(bad, []);
  });
  await check('13 badges', async () => assert.equal(await card(page, 'button.badge').count(), 13));
  await check('glow is soft', async () => {
    const op = Number(await card(page, 'circle.glow[data-entity="light.salon"]').getAttribute('opacity'));
    assert.ok(op > 0.1 && op <= 0.4, `opacity ${op}`);
  });
  await check('heating thermostat: orange color only, its temperature goes to the room', async () => {
    const b = card(page, 'button.badge[data-entity="climate.salon"]');
    assert.equal(await b.locator('.lbl').count(), 0);
    assert.ok(await b.evaluate((x) => x.classList.contains('colored') && x.classList.contains('flat')));
    assert.equal(await b.evaluate((x) => getComputedStyle(x, '::before').content), 'none');
    assert.equal(await b.evaluate((x) => getComputedStyle(x).boxShadow.split('rgb').length), 2, 'only the drop shadow, no glow');
    assert.equal(await card(page, 'circle.glow[data-entity^="climate."]').count(), 0);
    const idle = card(page, 'button.badge[data-entity="climate.sypialnia"]');
    assert.equal(await idle.evaluate((x) => x.classList.contains('colored')), false);
  });
  await check('air conditioner (Tuya): air blows from the icon while it cools; popup: modes, fan, swing', async () => {
    const b = card(page, 'button.badge[data-entity="climate.klima"]');
    assert.ok(await b.evaluate((x) => x.classList.contains('anim-ac') && x.classList.contains('colored')));
    assert.equal(await b.evaluate((x) => getComputedStyle(x, '::before').animationName), 'fp-breeze');
    assert.equal(await b.locator('ha-icon').getAttribute('icon'), 'mdi:air-conditioner');
    await b.click();
    assert.match(await popup(page, '.sub').innerText(), /Chłodzi/);
    assert.equal(await popup(page, '.ring .big').innerText(), '25,5°');
    assert.equal(await popup(page, '.fx.snow i').count(), 5);
    await popup(page, 'button[data-fan="high"]').click();
    let calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['climate', 'set_fan_mode', { entity_id: 'climate.klima', fan_mode: 'high' }]);
    await popup(page, 'button[data-swing="off"]').click();
    calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['climate', 'set_swing_mode', { entity_id: 'climate.klima', swing_mode: 'off' }]);
    await popup(page, 'button[data-mode="dry"]').click();
    assert.match(await popup(page, '.sub').innerText(), /Osusza/);
    await popup(page, '.plus').click();
    assert.equal(await popup(page, '.target').innerText(), '23°');
    await page.waitForTimeout(900);
    calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['climate', 'set_temperature', { entity_id: 'climate.klima', temperature: 23 }]);
    if (shots) await page.screenshot({ path: `${shots}/ac-popup.png` });
    await popup(page, '.power').click();
    assert.equal(await b.evaluate((x) => x.classList.contains('anim-ac')), false, 'off: no air');
    await popup(page, '.power').click();
    await popup(page, 'button[data-mode="cool"]').click();
    await page.keyboard.press('Escape');
  });
  await check('lights glow on the plan in their color', async () => {
    const op = await card(page, 'circle.glow[data-entity="light.salon"]').getAttribute('opacity');
    assert.ok(Number(op) > 0.3, `opacity ${op}`);
    const stop = await card(page, 'circle.glow[data-entity="light.sypialnia"]').evaluate((c) =>
      c.ownerSVGElement.querySelector(c.getAttribute('fill').slice(4, -1) + ' stop').getAttribute('stop-color'));
    assert.equal(stop, 'rgb(150,80,255)');
    assert.ok(await card(page, 'button.badge[data-entity="light.sypialnia"]').evaluate((b) => b.classList.contains('colored')));
  });
  await check('one pulsing badge', async () => assert.equal(await card(page, 'button.badge.pulse').count(), 1));
  await check('one unavailable badge', async () => assert.equal(await card(page, 'button.badge.unavailable').count(), 1));
  await check('mini player shows what plays and controls it', async () => {
    assert.equal(await card(page, '.mini .row').count(), 1);
    assert.match(await card(page, '.mini .row').innerText(), /Strawberry Swing/);
    assert.match(await card(page, '.mini .row').innerText(), /Salon/);
    await card(page, '.mini .row button.pp').click();
    const calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 2), ['media_player', 'media_pause']);
    assert.equal(calls.at(-1)[2].entity_id, 'media_player.salon');
    assert.equal(await card(page, '.mini .row').count(), 1, 'paused still listed');
    await card(page, '.mini .row button.pp').click(); // resume again
    await card(page, '.mini .row .info').click();
    await popup(page, '.tile').first().waitFor();
    await page.keyboard.press('Escape');
  });
  if (shots) await page.screenshot({ path: `${shots}/plan-desktop.png` });

  await check('speaker opens popup with 6 tiles', async () => {
    await card(page, 'button.badge[data-entity="media_player.salon"]').click();
    await popup(page, '.tile').first().waitFor({ timeout: 3000 });
    assert.equal(await popup(page, '.tile').count(), 6);
  });
  await check('popover sits next to the clicked badge, no fullscreen overlay', async () => {
    const badge = await card(page, 'button.badge[data-entity="media_player.salon"]').boundingBox();
    const dlg = await popup(page, '.fp-dialog').boundingBox();
    assert.ok(dlg.width <= 360, `width ${dlg.width}`);
    const gapAbove = badge.y - (dlg.y + dlg.height);
    const gapBelow = dlg.y - (badge.y + badge.height);
    assert.ok((gapAbove >= 0 && gapAbove < 30) || (gapBelow >= 0 && gapBelow < 30), `gaps ${gapAbove} ${gapBelow}`);
    const cx = badge.x + badge.width / 2;
    assert.ok(cx >= dlg.x && cx <= dlg.x + dlg.width, 'badge horizontally within popover');
    assert.equal(await popup(page, '.fp-overlay').count(), 0);
  });
  await check('hass updates do not refetch playlists', async () => {
    const before = await page.evaluate(() => window.__wsCalls.filter((c) => c.service === 'get_library').length);
    await page.evaluate(() => window.__tick());
    await page.evaluate(() => window.__tick());
    const after = await page.evaluate(() => window.__wsCalls.filter((c) => c.service === 'get_library').length);
    assert.equal(after, before);
    assert.equal(await popup(page, '.tile').count(), 6);
  });
  if (shots) await page.screenshot({ path: `${shots}/popup-desktop.png` });
  await check('tile click plays playlist', async () => {
    await popup(page, '.tile').nth(1).click();
    const calls = await page.evaluate(() => window.__calls);
    const play = calls.find((c) => c[0] === 'music_assistant' && c[1] === 'play_media');
    assert.ok(play, 'play_media not called');
    assert.equal(play[2].media_id, 'library://playlist/2');
    assert.equal(play[3].entity_id, 'media_player.salon');
  });
  await check('Escape closes popup', async () => {
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.fp-popup-host').count(), 0);
  });
  await check('click outside closes popover', async () => {
    await card(page, 'button.badge[data-entity="media_player.salon"]').click();
    await popup(page, '.tile').first().waitFor();
    await page.mouse.click(1250, 880);
    assert.equal(await page.locator('.fp-popup-host').count(), 0);
  });
  await check('clicking the same badge again closes popover', async () => {
    const b = card(page, 'button.badge[data-entity="media_player.salon"]');
    await b.click();
    await popup(page, '.tile').first().waitFor();
    await b.click();
    assert.equal(await page.locator('.fp-popup-host').count(), 0);
  });
  await check('play on 2nd speaker while 1st plays asks first, transfer works', async () => {
    await card(page, 'button.badge[data-entity="media_player.satellite1"]').click();
    await popup(page, '.tile').first().waitFor();
    const before = (await page.evaluate(() => window.__calls)).length;
    await popup(page, '.playpause').click();
    await popup(page, '.alert').waitFor();
    assert.match(await popup(page, '.alert').innerText(), /Salon.*już gra/s);
    assert.equal((await page.evaluate(() => window.__calls)).length, before, 'nothing called before choosing');
    await popup(page, '.alert button[data-action="transfer"][data-source="media_player.salon"]').click();
    const calls = await page.evaluate(() => window.__calls);
    const t = calls.find((c) => c[1] === 'transfer_queue');
    assert.deepEqual(t, ['music_assistant', 'transfer_queue', { source_player: 'media_player.salon', auto_play: true }, { entity_id: 'media_player.satellite1' }]);
    assert.equal(await popup(page, '.alert').count(), 0);
    assert.equal(await card(page, 'button.badge.pulse').getAttribute('data-entity'), 'media_player.satellite1');
  });
  await check('playlist on other speaker: stop there and play here', async () => {
    await page.keyboard.press('Escape');
    await card(page, 'button.badge[data-entity="media_player.salon"]').click();
    await popup(page, '.tile').first().waitFor();
    await popup(page, '.tile').nth(2).click();
    await popup(page, '.alert button[data-action="stop-play"][data-source="media_player.satellite1"]').click();
    await page.waitForTimeout(100);
    const calls = (await page.evaluate(() => window.__calls)).slice(-2);
    assert.deepEqual(calls[0], ['media_player', 'media_stop', {}, { entity_id: 'media_player.satellite1' }]);
    assert.equal(calls[1][1], 'play_media');
    assert.equal(calls[1][2].media_id, 'library://playlist/3');
    assert.equal(await card(page, 'button.badge.pulse').getAttribute('data-entity'), 'media_player.salon');
    assert.equal(await popup(page, '.alert').count(), 0);
  });
  await check('force play hits stream limit, alert offers stop and retry', async () => {
    await page.keyboard.press('Escape');
    await card(page, 'button.badge[data-entity="media_player.satellite1"]').click();
    await popup(page, '.tile').first().waitFor();
    await popup(page, '.tile').nth(0).click();
    await popup(page, '.alert button[data-action="force"]').click();
    await popup(page, '.alert').filter({ hasText: '1 strumień' }).waitFor();
    await popup(page, '.alert button[data-action="stop-play"][data-source="media_player.salon"]').click();
    await page.waitForTimeout(100);
    assert.equal(await card(page, 'button.badge.pulse').getAttribute('data-entity'), 'media_player.satellite1');
    assert.equal(await popup(page, '.alert').count(), 0);
  });
  await check('join and unjoin another speaker', async () => {
    const box = popup(page, '.pills .pill[data-entity="media_player.salon"]');
    const pressed = async () => (await box.getAttribute('aria-pressed')) === 'true';
    assert.equal(await popup(page, '.vol-host .volume').count(), 1);
    assert.equal(await pressed(), false);
    await box.click();
    let calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1), ['media_player', 'join', { group_members: ['media_player.salon'] }, { entity_id: 'media_player.satellite1' }]);
    assert.equal(await pressed(), true);
    assert.match(await popup(page, '.head .state').innerText(), /grupa 2/);
    assert.equal(await popup(page, 'input[type=range]').count(), 1, 'only the clicked speaker has a volume slider');
    if (shots) await page.screenshot({ path: `${shots}/group-volume.png` });
    await popup(page, '.vol-host .volume').evaluate((el) => { el.value = '0.8'; el.dispatchEvent(new Event('change')); });
    calls = (await page.evaluate(() => window.__calls)).filter((c) => c[1] === 'volume_set');
    assert.deepEqual(calls.at(-1), ['media_player', 'volume_set', { volume_level: 0.8 }, { entity_id: 'media_player.satellite1' }]);
    await box.click();
    calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1), ['media_player', 'unjoin', {}, { entity_id: 'media_player.salon' }]);
    assert.equal(await pressed(), false);
    await page.keyboard.press('Escape');
  });
  await check('speaker power toggle', async () => {
    await card(page, 'button.badge[data-entity="media_player.satellite1"]').click();
    const pw = popup(page, '.head .power');
    assert.ok(await pw.isVisible());
    assert.equal(await pw.evaluate((x) => x.classList.contains('on')), true);
    await pw.click();
    let calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1), ['media_player', 'turn_off', {}, { entity_id: 'media_player.satellite1' }]);
    assert.match(await popup(page, '.head .state').innerText(), /Wyłączony/);
    await pw.click();
    calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1), ['media_player', 'turn_on', {}, { entity_id: 'media_player.satellite1' }]);
    if (shots) await page.screenshot({ path: `${shots}/speaker-popup.png` });
    await page.keyboard.press('Escape');
  });
  await check('a light: tap turns it on and off, holding opens its popup', async () => {
    const badge = card(page, 'button.badge[data-entity="light.salon"]');
    await badge.click();
    let calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['homeassistant', 'turn_off', { entity_id: 'light.salon' }]);
    assert.equal(await badge.evaluate((b) => b.classList.contains('active')), false);
    assert.equal(await page.locator('.fp-popup-host').count(), 0, 'a tap opens nothing');
    await badge.click();
    assert.equal(await badge.evaluate((b) => b.classList.contains('active')), true);
    await hold(badge);
    await popup(page, '.power').waitFor();
    calls = await page.evaluate(() => window.__calls);
    assert.equal(calls.filter((c) => c[0] === 'homeassistant' && /^turn_/.test(c[1]) && c[2].entity_id === 'light.salon').length, 2, 'holding does not toggle');
    await page.keyboard.press('Escape');
  });
  await check('light popup: power, brightness, color, glow follows', async () => {
    const badge = card(page, 'button.badge[data-entity="light.salon"]');
    const glow = card(page, 'circle.glow[data-entity="light.salon"]');
    await hold(badge);
    await popup(page, '.power').waitFor();
    assert.equal(await popup(page, '.temp').count(), 1);
    assert.equal(await popup(page, '.sw[data-rgb]').count() > 5, true);
    await popup(page, '.power').click();
    let calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['light', 'turn_off', { entity_id: 'light.salon' }]);
    assert.equal(await badge.evaluate((b) => b.classList.contains('active')), false);
    assert.equal(await glow.getAttribute('opacity'), '0');
    await popup(page, '.bri').evaluate((el) => { el.value = '40'; el.dispatchEvent(new Event('change')); });
    calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['light', 'turn_on', { entity_id: 'light.salon', brightness_pct: 40 }]);
    await popup(page, '.sw[data-rgb="0,200,255"]').click();
    calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1)[2].rgb_color, [0, 200, 255]);
    assert.equal(await badge.evaluate((b) => b.style.getPropertyValue('--on-color')), 'rgb(0,200,255)');
    if (shots) await page.screenshot({ path: `${shots}/light-popup.png` });
    await page.keyboard.press('Escape');
  });
  await check('vacuum popup controls and cleaning animation', async () => {
    const b = card(page, 'button.badge[data-entity="vacuum.robot"]');
    assert.equal(await b.locator('.lbl').innerText(), '87%');
    await b.click();
    await popup(page, 'button[data-svc="start"]').click();
    let calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['vacuum', 'start', { entity_id: 'vacuum.robot' }]);
    assert.ok(await b.evaluate((x) => x.classList.contains('anim-clean')));
    assert.match(await popup(page, '.status').innerText(), /Sprząta/);
    await popup(page, 'button[data-fan="turbo"]').click();
    calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1)[2], { entity_id: 'vacuum.robot', fan_speed: 'turbo' });
    if (shots) await page.screenshot({ path: `${shots}/vacuum-popup.png` });
    await popup(page, 'button[data-svc="return_to_base"]').click();
    assert.equal(await b.evaluate((x) => x.classList.contains('anim-clean')), false);
    await page.keyboard.press('Escape');
  });
  await check('vacuum: pick rooms in the popup and on the plan, clean them', async () => {
    await card(page, 'button.badge[data-entity="vacuum.robot"]').click();
    await popup(page, '.rooms button[data-seg]').first().waitFor();
    const names = await popup(page, '.rooms button[data-seg]').allInnerTexts();
    assert.ok(names.includes('Salon z aneksem') && names.includes('Sypialnia'), names.join(','));
    assert.equal(await popup(page, '.go').isDisabled(), true);
    await popup(page, '.rooms button[data-seg="16"]').click();
    const ids = await page.evaluate(() => Object.fromEntries(document.querySelector('floorplan-card').planRooms.map((r) => [r.name, r.id])));
    assert.ok(await card(page, `path.room[data-room-id="${ids['Salon z aneksem']}"]`).evaluate((p) => p.classList.contains('vac-sel')));
    // Click a room on the plan: the popup stays open and the room is added.
    await card(page, `path.room[data-room-id="${ids['Sypialnia']}"]`).click({ position: { x: 12, y: 12 }, force: true });
    assert.equal(await page.locator('.fp-popup-host').count(), 1, 'popup stays open');
    assert.ok(await popup(page, '.rooms button[data-seg="17"]').evaluate((b) => b.classList.contains('on')));
    assert.match(await popup(page, '.go').innerText(), /\(2\)/);
    if (shots) await page.screenshot({ path: `${shots}/vacuum-rooms.png` });
    await popup(page, '.rep').click();
    await popup(page, '.go').click();
    const calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['vacuum', 'send_command',
      { entity_id: 'vacuum.robot', command: 'app_segment_clean', params: [{ segments: [16, 17], repeat: 2 }] }]);
    assert.equal(await card(page, 'path.room.vac-sel').count(), 0);
    await page.keyboard.press('Escape');
    assert.equal(await card(page, '.stage.picking-rooms').count(), 0);
  });
  await check('thermostat popup: +/- (debounced), mode', async () => {
    await card(page, 'button.badge[data-entity="climate.salon"]').click();
    await popup(page, '.plus').click();
    await popup(page, '.plus').click();
    assert.equal(await popup(page, '.target').innerText(), '23°');
    await page.waitForTimeout(900);
    let calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1)[2], { entity_id: 'climate.salon', temperature: 23 });
    assert.equal(calls.filter((c) => c[1] === 'set_temperature' && c[2].entity_id === 'climate.salon').length, 1);
    if (shots) await page.screenshot({ path: `${shots}/climate-popup.png` });
    await popup(page, 'button[data-mode="off"]').click();
    calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1)[2], { entity_id: 'climate.salon', hvac_mode: 'off' });
    assert.equal(await popup(page, '.power.on').count(), 0);
    await popup(page, '.power').click();
    calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['climate', 'turn_on', { entity_id: 'climate.salon' }]);
    assert.equal(await popup(page, '.power.on').count(), 1);
    await popup(page, '.power').click();
    calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['climate', 'turn_off', { entity_id: 'climate.salon' }]);
    assert.equal(await card(page, 'button.badge[data-entity="climate.salon"]').evaluate((x) => x.classList.contains('colored')), false);
    await page.keyboard.press('Escape');
  });
  await check('select several lights and control them together', async () => {
    await card(page, '.sel-toggle').click();
    await card(page, 'button.badge[data-entity="light.salon"]').click();
    await card(page, 'button.badge[data-entity="light.sypialnia"]').click();
    assert.equal(await page.locator('.fp-popup-host').count(), 0, 'no popup in selection mode');
    assert.equal(await card(page, 'button.badge.selected').count(), 2);
    assert.match(await card(page, '.selbar .cnt').innerText(), /Zaznaczono: 2/);
    await card(page, '.selbar button[data-act="turn_off"]').click();
    let calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['light', 'turn_off', { entity_id: ['light.salon', 'light.sypialnia'] }]);
    assert.equal(await card(page, 'circle.glow[data-entity="light.sypialnia"]').getAttribute('opacity'), '0');
    await card(page, '.selbar button[data-act="control"]').click();
    assert.match(await popup(page, 'h2').innerText(), /Zaznaczone światła \(2\)/);
    await popup(page, '.bri').evaluate((el) => { el.value = '30'; el.dispatchEvent(new Event('change')); });
    calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['light', 'turn_on', { entity_id: ['light.salon', 'light.sypialnia'], brightness_pct: 30 }]);
    if (shots) await page.screenshot({ path: `${shots}/multi-select.png` });
    await page.keyboard.press('Escape');
    await card(page, '.selbar button[data-act="close"]').click();
    assert.equal(await card(page, 'button.badge.selected').count(), 0);
  });
  await check('speaker lock: switch off stops and locks, playing asks to unlock', async () => {
    const b = card(page, 'button.badge[data-entity="media_player.salon"]');
    await b.click();
    const pw = popup(page, '.head .power');
    assert.equal(await pw.evaluate((x) => x.classList.contains('on')), true);
    const n = (await page.evaluate(() => window.__calls)).length;
    await pw.click();
    await page.waitForTimeout(50);
    const calls = (await page.evaluate(() => window.__calls)).slice(n).map((c) => c.slice(0, 2).concat([c[3] || c[2]]));
    assert.deepEqual(calls, [
      ['media_player', 'media_stop', { entity_id: 'media_player.salon' }],
      ['homeassistant', 'turn_off', { entity_id: 'input_boolean.glosnik_salon' }],
    ]);
    assert.match(await popup(page, '.head .state').innerText(), /blokada/);
    assert.ok(await b.evaluate((x) => x.classList.contains('muted')));
    if (shots) await page.screenshot({ path: `${shots}/speaker-locked.png` });
    await popup(page, '.tile').first().click();
    await popup(page, '.alert button[data-action="unlock"]').click();
    await page.waitForTimeout(50);
    const last = (await page.evaluate(() => window.__calls)).find((c) => c[1] === 'turn_on' && (c[3] || {}).entity_id === 'input_boolean.glosnik_salon');
    assert.ok(last, 'lock turned back on');
    assert.equal(await b.evaluate((x) => x.classList.contains('muted')), false);
    await page.keyboard.press('Escape');
  });
  await check('dishwasher (Home Connect): progress on the badge, popup with ring, programme, warnings, pause', async () => {
    const badge = card(page, 'button.badge[data-entity="sensor.zmywarka_operation_state"]');
    assert.equal(await badge.locator('.lbl').innerText(), '62%');
    await badge.click();
    const pop = page.locator('.fp-popup-host');
    await pop.locator('.hero').waitFor();
    assert.equal(await pop.locator('h2').evaluate((h) => h.firstChild.textContent.trim()), 'Zmywarka');
    assert.match(await pop.locator('.ring .big').innerText(), /62\s*%/);
    assert.match(await pop.locator('.facts').innerText(), /Eco 50°/);
    assert.match(await pop.locator('.facts').innerText(), /Uzupełnij nabłyszczacz/);
    await pop.locator('button[data-press="button.zmywarka_pause_program"]').click();
    await pop.locator('button[data-press="button.zmywarka_resume_program"]').waitFor();
    assert.match(await pop.locator('.sub').first().innerText(), /Pauza/);
    await pop.locator('button[data-press="button.zmywarka_resume_program"]').click();
    await pop.locator('button[data-press="button.zmywarka_pause_program"]').waitFor();
    if (shots) await page.screenshot({ path: `${shots}/popup-dishwasher.png` });
    await page.keyboard.press('Escape');
  });
  await check('air purifier (fan): PM2.5 label, modes, speed, device switches', async () => {
    const b = card(page, 'button.badge[data-entity="fan.klarta"]');
    assert.equal(await b.locator('.lbl').innerText(), '12 µg');
    assert.ok(await b.evaluate((x) => x.classList.contains('active')));
    await b.click();
    assert.match(await popup(page, '.head .sub').innerText(), /Auto · 50%/);
    // The ring shows PM2.5 in its colour, the filter is one of the facts next to it.
    assert.match(await popup(page, '.ring .big').innerText(), /12\s*µg/);
    assert.match(await popup(page, '.ring .cap').innerText(), /PM2\.5 · Świetne/i);
    assert.equal(await popup(page, '.ring').evaluate((r) => r.style.getPropertyValue('--ring')), '#4ade80');
    assert.ok(await popup(page, '.ring.live .fx').count() === 1, 'air rises through a running purifier');
    assert.match(await popup(page, '.facts').innerText(), /Filtr\s*73%/);
    assert.equal(await popup(page, '.tile').count(), 0, 'nothing shown twice');
    await popup(page, 'button[data-preset="sleep"]').click();
    let calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['fan', 'set_preset_mode', { entity_id: 'fan.klarta', preset_mode: 'sleep' }]);
    await popup(page, '.pct-in').evaluate((el) => { el.value = '75'; el.dispatchEvent(new Event('change')); });
    calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['fan', 'set_percentage', { entity_id: 'fan.klarta', percentage: 75 }]);
    await popup(page, 'button[data-switch="switch.klarta_child_lock"]').click();
    calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['switch', 'turn_on', { entity_id: 'switch.klarta_child_lock' }]);
    assert.ok(await popup(page, 'button[data-switch="switch.klarta_child_lock"]').evaluate((x) => x.classList.contains('on')));
    if (shots) await page.screenshot({ path: `${shots}/purifier-popup.png` });
    await popup(page, '.power.main').click();
    calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['fan', 'turn_off', { entity_id: 'fan.klarta' }]);
    assert.equal(await b.evaluate((x) => x.classList.contains('active')), false);
    await popup(page, '.power.main').click();
    await page.keyboard.press('Escape');
  });
  await check('humidifier: humidity label, target +/-, modes, water level, LED select', async () => {
    const b = card(page, 'button.badge[data-entity="humidifier.smartmi"]');
    assert.equal(await b.locator('.lbl').innerText(), '41%');
    await b.click();
    assert.match(await popup(page, '.ring .big').innerText(), /41\s*%/);
    assert.match(await popup(page, '.facts').innerText(), /Woda\s*62%/);
    assert.equal(await popup(page, '.water').evaluate((w) => w.style.getPropertyValue('--lvl')), '62%', 'water level fills the ring');
    const tiles = (await popup(page, '.tile .n').allInnerTexts()).map((t) => t.split('\n').pop().trim());
    assert.ok(!tiles.includes('Poziom wody') && !tiles.includes('Wilgotność'), tiles.join(','));
    await popup(page, '.plus').click();
    await popup(page, '.plus').click();
    assert.equal(await popup(page, '.target').innerText(), '60%');
    await page.waitForTimeout(900);
    let calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['humidifier', 'set_humidity', { entity_id: 'humidifier.smartmi', humidity: 60 }]);
    await popup(page, 'button[data-mode="Silent"]').click();
    calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['humidifier', 'set_mode', { entity_id: 'humidifier.smartmi', mode: 'Silent' }]);
    await popup(page, 'button[data-select="select.smartmi_led_brightness"][data-option="off"]').click();
    calls = await page.evaluate(() => window.__calls);
    assert.deepEqual(calls.at(-1).slice(0, 3), ['select', 'select_option', { entity_id: 'select.smartmi_led_brightness', option: 'off' }]);
    if (shots) await page.screenshot({ path: `${shots}/humidifier-popup.png` });
    await page.keyboard.press('Escape');
  });
  await check('a plan without the Sweet Home file has no 3D, temperatures sit under room names', async () => {
    assert.equal(await card(page, '.view-ctl .v-mode').count(), 0, '3D is the twin: it needs the file');
    assert.equal(await card(page, 'svg text.room-temp').count(), 2);
    const readings = await card(page, 'svg text.room-temp').allTextContents();
    assert.ok(readings.includes('21,6 °C  ·  41 %'), JSON.stringify(readings));
    assert.ok(readings.includes('20,4 °C'), JSON.stringify(readings));
  });
  await check('vacuum without rooms explains why', async () => {
    await page.evaluate(() => { window.__noMaps = true; });
    await card(page, 'button.badge[data-entity="vacuum.robot"]').click();
    await popup(page, '.rooms-msg').waitFor();
    assert.match(await popup(page, '.rooms-msg').innerText(), /roborock\.get_maps: Service not found/);
    await page.evaluate(() => { window.__noMaps = false; });
    await page.keyboard.press('Escape');
  });
  await check('debug click shows coordinates', async () => {
    await card(page, 'path.room').first().click({ force: true });
    assert.match(await card(page, '.debug').innerText(), /x: \d+, y: \d+/);
  });
  await check('no page errors', async () => assert.deepEqual(errors, []));

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await mobile.goto(base);
  await card(mobile, 'svg.plan').waitFor({ timeout: 5000 }).catch(() => {});
  if (shots) await mobile.screenshot({ path: `${shots}/plan-mobile.png` });
  await check('mobile popup is a bottom sheet', async () => {
    await card(mobile, 'button.badge[data-entity="media_player.satellite1"]').click();
    await popup(mobile, '.tile').first().waitFor({ timeout: 3000 });
    const box = await popup(mobile, '.fp-dialog').boundingBox();
    assert.ok(box.width >= 389, `width ${box.width}`);
    assert.ok(box.y > 844 * 0.35, `top ${box.y}`);
    assert.ok(Math.abs(box.y + box.height - 844) < 2, `bottom ${box.y + box.height}`);
  });
  if (shots) await mobile.screenshot({ path: `${shots}/popup-mobile.png` });

  const brokenPlan = await browser.newPage();
  await brokenPlan.goto(`${base}?broken=plan`);
  await check('broken plan shows error', async () => {
    await card(brokenPlan, '.error').waitFor({ timeout: 3000 });
    assert.match(await card(brokenPlan, '.error').innerText(), /Nie udało się wczytać planu/);
  });

  const brokenMa = await browser.newPage();
  await brokenMa.goto(`${base}?broken=ma`);
  await check('broken MA shows message, controls still there', async () => {
    await card(brokenMa, 'button.badge[data-entity="media_player.salon"]').click();
    await popup(brokenMa, '.msg').filter({ hasText: 'Nie udało się pobrać playlist' }).waitFor({ timeout: 3000 });
    assert.equal(await popup(brokenMa, '.playpause').count(), 1);
  });

  const grp = await browser.newPage({ viewport: { width: 760, height: 900 } });
  const grpErrors = [];
  grp.on('pageerror', (e) => grpErrors.push(e.message));
  await grp.goto(base);
  await card(grp, 'svg.plan').waitFor({ timeout: 5000 });
  await grp.evaluate(() => {
    const el = document.querySelector('floorplan-card');
    el.setConfig({ ...el._config, group: true, group_distance: 60 });
  });
  const visible = (sel) => card(grp, sel).evaluate((el) => Number(getComputedStyle(el).opacity) > 0.9 && getComputedStyle(el).pointerEvents !== 'none');
  await check('nearby badges collapse into a blob group', async () => {
    await card(grp, 'button.badge.cluster').first().waitFor();
    assert.ok(await card(grp, 'svg.goo circle').count() > 0);
    const cnt = await card(grp, 'button.badge.cluster .cnt').first().innerText();
    assert.ok(Number(cnt) >= 2, cnt);
    assert.ok(await card(grp, 'button.badge.in-group').count() >= 2);
    assert.equal(await visible('button.badge.in-group >> nth=0'), false);
  });
  await check('tapping the group spreads members out, tap outside merges them', async () => {
    const cl = card(grp, 'button.badge.cluster').first();
    await cl.click();
    assert.equal(await cl.getAttribute('aria-expanded'), 'true');
    await grp.waitForFunction(() => {
      const root = document.querySelector('floorplan-card').shadowRoot;
      return [...root.querySelectorAll('.badge.in-group')].every((b) => !b.classList.contains('hidden') && !b.style.transform);
    }, null, { timeout: 4000 }).catch(() => {});
    const members = card(grp, 'button.badge.in-group');
    const n = await members.count();
    const boxes = [];
    for (let i = 0; i < n; i++) {
      if (!(await members.nth(i).evaluate((el) => !el.classList.contains('hidden')))) continue;
      boxes.push(await members.nth(i).boundingBox());
    }
    assert.ok(boxes.length >= 2, 'members visible');
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const d = Math.hypot(boxes[i].x - boxes[j].x, boxes[i].y - boxes[j].y);
        assert.ok(d > 30, `members overlap (${d.toFixed(0)}px)`);
      }
    }
    if (shots) await grp.screenshot({ path: path.join(shots, 'group-open.png') });
    await card(grp, 'path.room').first().click({ position: { x: 5, y: 5 }, force: true }).catch(() => {});
    await card(grp, 'svg.plan').click({ position: { x: 4, y: 4 } });
    assert.equal(await cl.getAttribute('aria-expanded'), 'false');
    await grp.waitForFunction(() => {
      const root = document.querySelector('floorplan-card').shadowRoot;
      return [...root.querySelectorAll('.badge.in-group')].every((b) => b.classList.contains('hidden'));
    }, null, { timeout: 4000 });
  });
  await check('a member of an open group opens its popup', async () => {
    const cl = card(grp, 'button.badge.cluster').first();
    await cl.click();
    await grp.waitForTimeout(900);
    const ids = await card(grp, 'button.badge.in-group:not(.hidden)').evaluateAll((els) => els.map((e) => e.dataset.entity));
    assert.ok(ids.length >= 2);
    await card(grp, `button.badge[data-entity="${ids[0]}"]`).click();
    await popup(grp, '.fp-pop').waitFor();
    assert.equal(await cl.getAttribute('aria-expanded'), 'true');
  });
  const inline = await browser.newPage();
  await inline.goto(`${base}?inline=1`);
  await check('inline plan_data renders 8 rooms', async () => {
    await card(inline, 'svg.plan').waitFor({ timeout: 3000 });
    assert.equal(await card(inline, 'path.room').count(), 8);
  });

  const empty = await browser.newPage();
  const emptyErrors = [];
  empty.on('pageerror', (e) => emptyErrors.push(e.message));
  await empty.goto(`${base}?empty=1`);
  await check('empty config shows prompt', async () => {
    await card(empty, '.empty').waitFor({ timeout: 3000 });
    assert.match(await card(empty, '.empty').innerText(), /Podaj w edytorze karty plik modelu Sweet Home 3D/);
    assert.deepEqual(emptyErrors, []);
  });

  // Digital twin: three.js scene built from a small generated .sh3d (models, textures, openings).
  const twinFile = path.join((await import('node:fs')).mkdtempSync(path.join((await import('node:os')).tmpdir(), 'twin-')), 't.sh3d');
  (await import('node:child_process')).execFileSync('python3', [path.join(root, 'tests/fixtures/make_sh3d.py'), twinFile, 'Home.xml', 'twin']);
  const twin = await browser.newPage({ viewport: { width: 1000, height: 900 } });
  const twinErrors = [];
  twin.on('pageerror', (e) => twinErrors.push(e.message));
  let twinFetches = 0;
  await twin.route((u) => new URL(u).pathname === '/local/twin-test.sh3d', (r) => {
    twinFetches++;
    return r.fulfill({ path: twinFile, contentType: 'application/octet-stream' });
  });
  if (DIST) {
    const twinDist = (await import('node:fs')).readFileSync(path.join(root, 'dist/floorplan-twin.js'), 'utf8');
    await twin.route('**/www/floorplan/floorplan-twin.js*', (r) => r.fulfill({ body: twinDist, contentType: 'text/javascript' }));
  }
  // Typed the way the File editor shows it: homeassistant/www/… is served as /local/…
  await twin.goto(`${base}?model=homeassistant/www/twin-test.sh3d`);
  await twin.evaluate(() => localStorage.clear());
  await twin.reload();
  await check('model file: the 2D plan comes from the .sh3d, once, then from the cache', async () => {
    await card(twin, 'svg.plan').waitFor({ timeout: 10000 });
    assert.equal(await card(twin, 'path.room').count(), 2);
    assert.ok(await card(twin, 'svg .furn').count() >= 3);
    assert.ok(await twin.evaluate(() => Object.keys(localStorage).some((k) => k === 'floorplan-plan:/local/twin-test.sh3d')));
    await twin.reload();
    await card(twin, 'svg.plan').waitFor({ timeout: 10000 });
    assert.equal(await card(twin, 'path.room').count(), 2);
    assert.equal(await card(twin, '.view-ctl .v-mode').innerText(), '3D');
  });
  await check('3D is the twin: Sweet Home model rebuilt in WebGL with badges on top', async () => {
    const fetchesBefore = twinFetches;
    await card(twin, '.v-mode').click();
    await card(twin, '.twin-host canvas').waitFor({ timeout: 5000 });
    await twin.waitForFunction(() => {
      const c = document.querySelector('floorplan-card');
      const t = c._twin && c._twin.api;
      return t && !c.shadowRoot.querySelector('.twin-status').textContent && t.info().pieces > 0;
    }, null, { timeout: 30000 });
    // The first look: the camera flies in from far away and settles on the whole home.
    const intro = await twin.evaluate(async () => {
      const api = document.querySelector('floorplan-card')._twin.api;
      const seen = [];
      while (api.info().intro) {
        seen.push(api.cameraState().distance);
        await new Promise((r) => setTimeout(r, 120));
      }
      return seen;
    });
    assert.ok(intro.length >= 3, `an intro was playing (${intro.length} samples)`);
    assert.ok(intro.every((d, i) => i === 0 || d <= intro[i - 1] + 0.01), 'the camera only comes closer');
    const settled = await twin.evaluate(() => document.querySelector('floorplan-card')._twin.api.cameraState().distance);
    assert.ok(intro[0] > settled * 1.3, `it started far away (${Math.round(intro[0])} vs ${Math.round(settled)})`);
    assert.equal(await card(twin, '.stage.twin-wait').count(), 0, 'icons show once the camera is in');
    const info = await twin.evaluate(() => document.querySelector('floorplan-card')._twin.api.info());
    assert.equal(info.floors, 2);
    assert.equal(info.pieces, 6, 'sofa, chest, table, lamp, door, window');
    assert.ok(info.walls >= 5, `walls ${info.walls}`);
    assert.ok(info.lights >= 1, 'a light that is on in HA lights the twin');
    assert.ok(await card(twin, '.stage.istwin').count() === 1);
    assert.equal(twinFetches, fetchesBefore, 'the twin reuses the bytes the plan was read from');
    // The preview in Home Assistant's card editor shows the plan only: no second 3D scene.
    const pv = await twin.evaluate(async () => {
      const src = document.querySelector('floorplan-card');
      const el = document.createElement('floorplan-card');
      el.preview = true;
      el.setConfig({ ...src._config, mode: '3d' });
      el.hass = window.fakeHass();
      document.body.appendChild(el);
      await new Promise((r) => setTimeout(r, 1500));
      const out = { svg: !!el.shadowRoot.querySelector('svg.plan'), canvas: el.shadowRoot.querySelectorAll('canvas').length,
        note: (el.shadowRoot.querySelector('.pv-note') || {}).textContent || '', mainKept: !!src.shadowRoot.querySelector('canvas') };
      el.remove();
      return out;
    });
    assert.deepEqual([pv.svg, pv.canvas, pv.mainKept], [true, 0, true], JSON.stringify(pv));
    assert.match(pv.note, /model 3D zobaczysz na pulpicie/);
    assert.equal(await card(twin, '.view-ctl .v-mode').innerText(), '2D');
    // The whole flat: no room names, only each room's readings, and a hint to tap a room.
    const tags = () => card(twin, '.rlabel').evaluateAll((els) => els.filter((e) => e.getClientRects().length).map((e) => e.innerText.trim()));
    const readings = await tags();
    assert.equal(readings.length, 2, JSON.stringify(readings));
    assert.ok(readings.every((t) => /^-?[\d,]+°( \d+%)?\s*⚠?$/.test(t)), JSON.stringify(readings));
    assert.ok(readings.some((t) => /%/.test(t)), 'humidity next to the temperature');
    // Only devices that are on, as small icons (60%) without labels.
    const shown = await card(twin, '.scene > .badge').evaluateAll((els) => els.filter((e) => e.getClientRects().length)
      .map((e) => ({ id: e.dataset.entity, active: e.classList.contains('active'), w: e.getBoundingClientRect().width,
        lbl: !!(e.querySelector('.lbl') && e.querySelector('.lbl').getClientRects().length) })));
    assert.ok(shown.length > 0 && shown.every((b) => b.active && !b.lbl && b.w < 30), JSON.stringify(shown));
    assert.ok(shown.some((b) => b.id === 'light.salon') && !shown.some((b) => b.id === 'vacuum.robot'), JSON.stringify(shown));
    assert.match(await card(twin, '.room-hint').innerText(), /Dotknij pokoju/);
    const camPos = () => twin.evaluate(() => document.querySelector('floorplan-card')._twin.api.cameraState());
    const home = await camPos();
    // Tapping a room flies the camera in; then its devices appear at projected points.
    await clickRoom(twin, 'Salon');
    await twin.waitForTimeout(1100);
    assert.equal((await tags()).length, 2, 'the readings stay inside a room');
    const near = await camPos();
    assert.ok(near.distance < home.distance * 0.8, `${home.distance} -> ${near.distance}`);
    const pos = () => twin.evaluate(() => {
      const root = document.querySelector('floorplan-card').shadowRoot;
      const st = root.querySelector('.stage').getBoundingClientRect();
      return [...root.querySelectorAll('.scene > .badge')].filter((b) => b.getClientRects().length).map((b) => {
        const r = b.getBoundingClientRect();
        return { id: b.dataset.entity, out: b.classList.contains('out'), left: b.style.left, x: r.left + r.width / 2 - st.left, y: r.top + r.height / 2 - st.top, w: st.width, h: st.height };
      });
    });
    const before = await pos();
    assert.ok(before.some((b) => b.id === 'light.salon') && before.some((b) => b.id === 'vacuum.robot'), before.map((b) => b.id).join());
    // Another room's light that is on stays as a small icon.
    const syp = await card(twin, '.scene > .badge[data-entity="light.sypialnia"]').evaluate((e) => e.getBoundingClientRect().width);
    const sal = await card(twin, '.scene > .badge[data-entity="light.salon"]').evaluate((e) => e.getBoundingClientRect().width);
    assert.ok(syp < sal * 0.8, `${syp} vs ${sal}`);
    assert.ok(before.every((b) => b.left.endsWith('px')), 'pixel positions');
    assert.ok(before.filter((b) => !b.out).every((b) => b.x > 0 && b.x < b.w && b.y > 0 && b.y < b.h), 'the room\'s devices are inside the stage');
    if (shots) await twin.screenshot({ path: path.join(shots, 'twin.png') });
    // Rotating turns the camera: the badges move with the home.
    assert.match(await card(twin, '.v-back').innerText(), /Salon/, 'the way back names the room');
    await openMenu(twin);
    await card(twin, '.v-rot[data-dir="1"]').click();
    await twin.waitForTimeout(700);
    const after = await pos();
    assert.ok(after.some((b, i) => Math.hypot(b.x - before[i].x, b.y - before[i].y) > 20), 'badges follow the camera');
    // Back to the whole flat.
    await card(twin, '.v-back').click();
    await twin.waitForTimeout(1100);
    assert.ok(Math.abs((await camPos()).distance - home.distance) < 1, 'back home');
    assert.ok((await pos()).every((b) => b.id !== 'vacuum.robot'), 'back on the whole flat: only devices that are on');
    // Lower walls rebuild the wall meshes; back to 2D puts the badges back on the plan.
    await openMenu(twin);
    await card(twin, '.v-level[data-level="low"]').click();
    assert.equal(await card(twin, '.v-level.on').getAttribute('data-level'), 'low');
    await card(twin, '.v-mode').click();
    assert.equal(await card(twin, '.stage.istwin').count(), 0);
    assert.ok((await pos()).every((b) => b.left.endsWith('%')));
    assert.deepEqual(twinErrors, []);
  });

  await check('a re-created card (the app back from the background) takes the built 3D scene over', async () => {
    await card(twin, '.v-mode').click(); // 3D
    await twin.waitForFunction(() => {
      const t = document.querySelector('floorplan-card')._twin;
      return t && t.api && t.api.info().pieces === 6;
    }, null, { timeout: 30000 });
    const r = await twin.evaluate(async () => {
      const old = document.querySelector('floorplan-card');
      const api = old._twin.api;
      const cfg = old._config;
      old.remove();
      const c = document.createElement('floorplan-card');
      c.setConfig(cfg);
      document.body.appendChild(c);
      c.hass = window.fakeHass();
      const t0 = performance.now();
      while (!(c._twin && c._twin.api) && performance.now() - t0 < 3000) await new Promise((res) => setTimeout(res, 20));
      return { same: !!c._twin && c._twin.api === api, ms: Math.round(performance.now() - t0),
        canvas: !!c.shadowRoot.querySelector('.twin-host canvas'), plan: !!c.shadowRoot.querySelector('svg.plan') };
    });
    assert.ok(r.same, 'same scene, no rebuild');
    assert.ok(r.canvas && r.plan);
    assert.ok(r.ms < 500, `${r.ms} ms`);
    await card(twin, '.v-mode').click(); // back to 2D
  });
  await check('3D objects from the card config: a model file from www in 3D, a box on the 2D plan', async () => {
    const obj = ['v 0 0 0', 'v 1 0 0', 'v 1 2 0', 'v 0 2 0', 'v 0 0 1', 'v 1 0 1', 'v 1 2 1', 'v 0 2 1',
      'f 1 2 3 4', 'f 5 6 7 8', 'f 1 2 6 5', 'f 2 3 7 6', 'f 3 4 8 7', 'f 4 1 5 8'].join('\n');
    await twin.route((u) => new URL(u).pathname === '/local/modele/klarta.obj', (r) => r.fulfill({ body: obj, contentType: 'text/plain' }));
    await twin.evaluate(() => {
      const c = document.querySelector('floorplan-card');
      c.setConfig({ ...c._config, objects: [
        { id: 'a', name: 'Klarta', model: 'homeassistant/www/modele/klarta.obj', x: 1500, y: 1300, height: 70, angle: 30, entity: 'fan.klarta' },
        { id: 'b', name: 'Brak', model: 'brak.glb', x: 1400, y: 1300 },
      ] });
    });
    await card(twin, 'svg g.objects .obj').first().waitFor({ state: 'attached' });
    assert.equal(await card(twin, 'svg g.objects .obj').count(), 2);
    await card(twin, '.v-mode').click();
    await twin.waitForFunction(() => {
      const t = document.querySelector('floorplan-card')._twin;
      return t && t.api && t.api.info().objects === 1 && t.api.info().objectErrors.length === 1;
    }, null, { timeout: 15000 });
    assert.match(await card(twin, '.twin-status').innerText(), /Obiekty 3D: Brak/);
    // The linked entity's icon stands on the object, a little above its top.
    const link = await twin.evaluate(() => {
      const c = document.querySelector('floorplan-card');
      const { btn, conf } = c._badges.get('fan.klarta');
      const top = c._twin.api.objectTop('a');
      const p = c._twin.api.project(conf.x, conf.y, top + 25);
      return { x: conf.x, y: conf.y, object: conf.object, top, left: parseFloat(btn.style.left), py: parseFloat(btn.style.top), px: p.x, pyExp: p.y };
    });
    assert.deepEqual([link.x, link.y, link.object], [1500, 1300, 'a']);
    assert.ok(Math.abs(link.top - 70) < 1, `top ${link.top}`);
    assert.ok(Math.abs(link.left - link.px) < 1 && Math.abs(link.py - link.pyExp) < 1, JSON.stringify(link));
    await twin.evaluate(() => {
      const c = document.querySelector('floorplan-card');
      c.setConfig({ ...c._config, objects: undefined });
    });
    await twin.waitForFunction(() => document.querySelector('floorplan-card')._twin.api.info().objects === 0);
    await card(twin, '.v-mode').click();
  });
  await check('3D light: day and night from sun.sun', async () => {
    const info = () => twin.evaluate(() => document.querySelector('floorplan-card')._twin.api.info());
    await card(twin, '.v-mode').click(); // back to 3D
    await twin.waitForTimeout(300);
    assert.equal((await info()).daylight, 1, 'sun 35° up: day');
    assert.equal(await card(twin, '.stage.night').count(), 0);
    // At night (sun below the horizon) it is dimmer (night_brightness, 35 % by default) and the sun is off; lamps that are on still shine.
    const night = await browser.newPage({ viewport: { width: 900, height: 800 } });
    await night.route((u) => new URL(u).pathname === '/local/twin-test.sh3d', (r) => r.fulfill({ path: twinFile }));
    if (DIST) {
      const twinDist = (await import('node:fs')).readFileSync(path.join(root, 'dist/floorplan-twin.js'), 'utf8');
      await night.route('**/www/floorplan/floorplan-twin.js*', (r) => r.fulfill({ body: twinDist, contentType: 'text/javascript' }));
      await useDist(night);
    }
    await night.goto(`${base}?model=twin-test.sh3d&sun=-15`);
    await card(night, '.v-mode').click();
    await night.waitForFunction(() => {
      const t = document.querySelector('floorplan-card')._twin;
      return t && t.api && t.api.info().pieces === 6;
    }, null, { timeout: 30000 });
    const n = await night.evaluate(() => document.querySelector('floorplan-card')._twin.api.info());
    assert.ok(n.daylight > 0.3 && n.daylight < 0.4, String(n.daylight)); // a soft night: rooms stay readable
    assert.equal(n.sun, 0);
    assert.ok(n.lights >= 1);
    assert.equal(await card(night, '.stage.night').count(), 1, 'a dark scene at night');
    if (shots) await night.screenshot({ path: path.join(shots, 'twin-night.png') });
    await night.close();
  });
  await check('3D taps, moves and repairs', async () => {
    const pg = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const errors = [];
    pg.on('pageerror', (e) => errors.push(e.message));
    let modelOk = true;
    let slow = 0;
    await pg.route((u) => new URL(u).pathname === '/local/twin-test.sh3d', (r) => (modelOk ? r.fulfill({ path: twinFile }) : r.abort()));
    const fs = await import('node:fs');
    if (DIST) await useDist(pg);
    await pg.route('**/www/floorplan/floorplan-twin.js*', async (r) => {
      if (slow) await new Promise((res) => setTimeout(res, slow));
      if (DIST) return r.fulfill({ body: fs.readFileSync(path.join(root, 'dist/floorplan-twin.js'), 'utf8'), contentType: 'text/javascript' });
      return r.continue();
    });
    const built = () => pg.waitForFunction(() => {
      const t = document.querySelector('floorplan-card')._twin;
      return t && t.api && t.loaded && t.api.shown() && !t.api.lost() && t.api.info().pieces === 6;
    }, null, { timeout: 30000 });
    // No network at first: a message with a way to try again.
    modelOk = false;
    await pg.goto(`${base}?model=twin-test.sh3d&mode=3d`);
    await card(pg, '.error .retry').waitFor({ timeout: 10000 });
    modelOk = true;
    // The card leaves while the 3D module loads, and comes back: the scene is still built.
    slow = 1200;
    await card(pg, '.error .retry').click();
    await card(pg, '.twin-host').waitFor({ state: 'attached', timeout: 10000 });
    await pg.evaluate(async () => {
      const c = document.querySelector('floorplan-card');
      const parent = c.parentNode;
      c.remove();
      await new Promise((r) => setTimeout(r, 2000));
      parent.appendChild(c);
    });
    slow = 0;
    await built();
    // Record service calls.
    await pg.evaluate(() => {
      const c = document.querySelector('floorplan-card');
      window.__svc = [];
      const h = c._hass;
      c.hass = Object.assign(Object.create(Object.getPrototypeOf(h)), h, { callService: (...a) => { window.__svc.push(a); return Promise.resolve(); } });
    });
    const calls = () => pg.evaluate(() => window.__svc.length);
    const focus = () => pg.evaluate(() => document.querySelector('floorplan-card')._focus);
    const cam = () => pg.evaluate(() => document.querySelector('floorplan-card')._twin.api.cameraState());
    // On the whole flat a lamp's icon leads into its room; a double tap does not switch it.
    const lamp = card(pg, '.badge[data-entity="light.salon"]');
    await lamp.evaluate((b) => { b.click(); b.click(); });
    assert.equal(await calls(), 0, 'nothing switched');
    assert.equal(await focus(), 'r1');
    await pg.waitForTimeout(1100);
    await lamp.evaluate((b) => b.click());
    assert.equal(await calls(), 1, 'inside the room it switches');
    await card(pg, '.v-back').click();
    await pg.waitForTimeout(1100);
    // One finger moves the map: it stays seen from above, and there is a way back.
    const before = await cam();
    assert.equal(await card(pg, '.v-back:visible').count(), 0);
    const box = await card(pg, '.twin-canvas').boundingBox();
    await pg.mouse.move(box.x + box.width / 2, box.y + box.height * 0.8);
    await pg.mouse.down();
    await pg.mouse.move(box.x + box.width / 2 - 40, box.y + box.height * 0.3, { steps: 8 });
    await pg.mouse.up();
    await pg.waitForTimeout(700);
    const moved = await cam();
    assert.ok(Math.abs(moved.polar - before.polar) < 1, `${before.polar} -> ${moved.polar}`);
    assert.ok(Math.abs(moved.target[2] - before.target[2]) > 20, 'the map moved');
    assert.match(await card(pg, '.v-back').innerText(), /Całe mieszkanie/);
    await card(pg, '.v-back').click();
    await pg.waitForTimeout(1100);
    assert.ok(Math.abs((await cam()).target[2] - before.target[2]) < 1, 'back home');
    assert.equal(await card(pg, '.v-back:visible').count(), 0);
    // The vacuum's popup picks rooms on the model.
    const picked = await pg.evaluate(async () => {
      const c = document.querySelector('floorplan-card');
      const got = [];
      c.openPopup(document.createElement('div'));
      c.setRoomPicker((id) => got.push(id));
      const p = c._twin.api.project(1650, 900, 0);
      const cv = c.shadowRoot.querySelector('.twin-canvas');
      const r = cv.getBoundingClientRect();
      const o = { clientX: r.left + p.x, clientY: r.top + p.y, bubbles: true, composed: true, pointerId: 1, isPrimary: true };
      cv.setPointerCapture = () => {};
      cv.releasePointerCapture = () => {};
      cv.dispatchEvent(new PointerEvent('pointerdown', o));
      cv.dispatchEvent(new PointerEvent('pointerup', o));
      const out = { got, open: !!c._popup, focus: c._focus };
      c.setRoomPicker(null);
      c.closePopup();
      return out;
    });
    assert.deepEqual([picked.got, picked.open, picked.focus], [['r2'], true, null], JSON.stringify(picked));
    // The graphics are taken away: for a moment, then for good.
    const same = await pg.evaluate(async () => {
      const c = document.querySelector('floorplan-card');
      const api = c._twin.api;
      const gl = c.shadowRoot.querySelector('.twin-canvas').getContext('webgl2');
      const ext = gl.getExtension('WEBGL_lose_context');
      ext.loseContext();
      await new Promise((r) => setTimeout(r, 200));
      ext.restoreContext();
      await new Promise((r) => setTimeout(r, 500));
      const kept = c._twin.api === api && !api.lost();
      ext.loseContext();
      return kept;
    });
    assert.ok(same, 'a short loss keeps the scene');
    await pg.waitForTimeout(3300);
    await built();
    assert.deepEqual(errors, []);
    await pg.close();
  });
  await check('slow devices: taps show at once, plus and minus add up', async () => {
    const pg = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const errors = [];
    pg.on('pageerror', (e) => errors.push(e.message));
    await pg.goto(`${base.replace('index.html', 'home.html')}?lag=1500`);
    const room = pg.locator('home-room-card').first();
    const row = (n) => room.locator('.row').nth(n);
    const temp = (n) => row(n).locator('.step span').innerText();
    await pg.evaluate(() => { window.__haptic = 0; window.addEventListener('haptic', () => { window.__haptic += 1; }); });
    const sent = () => pg.evaluate(() => window.__calls.filter((c) => c[1] === 'set_temperature').map((c) => [c[3].entity_id, c[2].temperature]));
    // A lamp: on the tile at once, before the device answers.
    const tile = room.locator('.tile').nth(2);
    assert.equal(await tile.getAttribute('aria-pressed'), 'false');
    await tile.locator('.name').tap();
    assert.equal(await tile.getAttribute('aria-pressed'), 'true');
    assert.ok(await pg.evaluate(() => window.__haptic) >= 1, 'the phone is asked to vibrate');
    // Four quick taps = 2 degrees, one call; another thermostat right after keeps its own.
    for (let i = 0; i < 4; i++) await row(0).locator('.plus').tap();
    assert.equal(await temp(0), '24°');
    await row(1).locator('.minus').tap();
    await pg.waitForTimeout(800);
    assert.deepEqual(await sent(), [['climate.salon', 24], ['climate.klima', 21]]);
    // News from Home Assistant with the old value does not take it back, and the next tap counts from 24.
    await pg.evaluate(() => window.__tick());
    assert.equal(await temp(0), '24°');
    assert.match(await row(0).innerText(), /ustawiam/);
    await row(0).locator('.plus').tap();
    assert.equal(await temp(0), '24,5°');
    await pg.waitForTimeout(1000); // 24 is confirmed meanwhile
    assert.equal(await temp(0), '24,5°');
    await pg.waitForTimeout(1800);
    assert.equal(await temp(0), '24,5°');
    assert.match(await row(0).innerText(), /grzeje/);
    // On and off again before the lamp answers: no flicker back.
    await tile.locator('.name').tap();
    await tile.locator('.name').tap();
    for (let i = 0; i < 8; i++) {
      assert.equal(await tile.getAttribute('aria-pressed'), 'true', `step ${i}`);
      await pg.waitForTimeout(300);
    }
    // A call that fails gives the real state back.
    await pg.evaluate(() => {
      const c = document.querySelector('home-room-card');
      const h = window.fakeHass();
      h.callService = async () => { throw new Error('no'); };
      c.hass = h;
    });
    await tile.locator('.name').tap();
    await pg.waitForTimeout(100);
    assert.equal(await tile.getAttribute('aria-pressed'), 'true');
    assert.deepEqual(errors, []);
    await pg.close();
  });
  await check('thermostat tiles: plus and minus, the bar, the switch; fit any width', async () => {
    const pg = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    pg.on('pageerror', (e) => errors.push(e.message));
    await pg.goto(`${base.replace('index.html', 'home.html')}?climate=1&w=366`);
    const c = (s) => pg.locator('home-climate-card .row').first().locator(s);
    const last = () => pg.evaluate(() => window.__calls.at(-1));
    await c('.plus').click();
    await c('.plus').click();
    assert.equal(await c('.step span').innerText(), '23°');
    await pg.waitForTimeout(700);
    assert.deepEqual(await last(), ['climate', 'set_temperature', { temperature: 23 }, { entity_id: 'climate.salon' }]);
    // Drag the bar to its middle: 20 degrees of 10–30, one call. A tap on it changes nothing.
    const b = await c('.bar').boundingBox();
    const n = await pg.evaluate(() => window.__calls.length);
    await pg.mouse.click(b.x + 5, b.y + 4);
    assert.equal(await c('.step span').innerText(), '23°');
    await pg.mouse.move(b.x + b.width * 0.65, b.y + 4);
    await pg.mouse.down();
    await pg.mouse.move(b.x + b.width / 2, b.y + 4, { steps: 6 });
    assert.equal(await c('.step span').innerText(), '20°', 'follows the finger');
    await pg.mouse.up();
    await pg.waitForTimeout(700);
    assert.deepEqual((await last())[2], { temperature: 20 });
    assert.equal(await pg.evaluate(() => window.__calls.length), n + 1);
    await c('.dot').click();
    assert.equal(await c('.step span').innerText(), 'wył.');
    await c('.plus').click();
    assert.equal((await last())[1], 'turn_on');
    for (const w of [300, 366, 560, 860]) {
      await pg.setViewportSize({ width: w + 40, height: 844 });
      await pg.evaluate((x) => { document.getElementById('page').style.gridTemplateColumns = `minmax(0, ${x}px)`; }, w);
      const bad = await pg.evaluate(() => [...document.querySelector('home-climate-card').shadowRoot.querySelectorAll('.row')]
        .filter((r) => r.scrollWidth > r.clientWidth || [...r.querySelectorAll('button, .bar')].some((x) => x.getBoundingClientRect().right > r.getBoundingClientRect().right)).length);
      assert.equal(bad, 0, `width ${w}`);
    }
    assert.deepEqual(errors, []);
    await pg.close();
  });
  await check('slow devices: a popup keeps the taps too', async () => {
    const pg = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    await pg.goto(`${base}?lag=1200`);
    await card(pg, '.badge[data-entity="climate.salon"]').click();
    const pop = (s) => pg.locator(`floorplan-climate-popup ${s}`);
    for (let i = 0; i < 3; i++) await pop('.plus').click();
    assert.equal(await pop('.target').innerText(), '23.5°');
    await pg.waitForTimeout(900);
    await pg.evaluate(() => window.__tick());
    assert.equal(await pop('.target').innerText(), '23.5°');
    await pop('.plus').click();
    assert.equal(await pop('.target').innerText(), '24°');
    await pop('button[data-mode="auto"]').click();
    assert.match(await pop('button[data-mode="auto"]').getAttribute('class'), /on/);
    await pop('.power').click();
    assert.doesNotMatch(await pop('.power').getAttribute('class'), /\bon\b/);
    await pg.close();
  });
  await check('full screen: the card covers the screen and comes back', async () => {
    const vp = twin.viewportSize();
    await card(twin, '.fs-btn').click();
    await twin.waitForTimeout(300);
    const box = await card(twin, 'ha-card').boundingBox();
    assert.ok(box.width >= vp.width - 1 && box.height >= vp.height - 1, JSON.stringify(box));
    const st = await card(twin, '.stage').boundingBox();
    assert.ok(st.height > vp.height * 0.7, 'the view takes the screen');
    // 2D in full screen: the plan fits the screen, badges stay on it.
    await card(twin, '.v-mode').click();
    const svg = await card(twin, 'svg.plan').boundingBox();
    assert.ok(svg.height <= st.height + 1 && svg.width <= st.width + 1, JSON.stringify({ svg, st }));
    // Popups open on top of the full-screen card; Esc closes the popup first, then full screen.
    await hold(card(twin, 'button.badge[data-entity="light.salon"]'));
    const pop = card(twin, '.fs-dialog .fp-popup-host');
    await pop.waitFor({ state: 'attached' });
    const r = await pop.evaluate((h) => h.shadowRoot.querySelector('.fp-pop').getBoundingClientRect().toJSON());
    const onTop = await pop.evaluate((h, p) => {
      const el = h.shadowRoot.elementFromPoint(p.x + p.width / 2, p.y + p.height / 2);
      return !!el && h.shadowRoot.contains(el);
    }, r);
    assert.ok(onTop, 'the popup is visible above the card');
    await twin.keyboard.press('Escape');
    assert.equal(await card(twin, '.fs-dialog .fp-popup-host').count(), 0);
    assert.equal(await card(twin, 'ha-card.fs').count(), 1, 'still full screen');
    await card(twin, '.fs-btn').click();
    await twin.waitForTimeout(300);
    assert.equal(await card(twin, 'ha-card.fs').count(), 0);
    assert.notEqual(await card(twin, 'ha-card').evaluate((c) => getComputedStyle(c).position), 'fixed');
    assert.equal(await card(twin, '.fs-btn').getAttribute('title'), 'Pełny ekran');
  });

  await check('card kinds: a 3D card shows only the model, a 2D card only the plan', async () => {
    const pg = await browser.newPage({ viewport: { width: 380, height: 800 } });
    await pg.route((u) => new URL(u).pathname === '/local/twin-test.sh3d', (r) => r.fulfill({ path: twinFile }));
    if (DIST) {
      const twinDist = (await import('node:fs')).readFileSync(path.join(root, 'dist/floorplan-twin.js'), 'utf8');
      await pg.route('**/www/floorplan/floorplan-twin.js*', (r) => r.fulfill({ body: twinDist, contentType: 'text/javascript' }));
      await useDist(pg);
    }
    await pg.goto(`${base}?model=twin-test.sh3d&mode=3d`);
    await card(pg, '.stage.istwin').waitFor({ timeout: 10000 });
    assert.equal(await card(pg, '.v-mode').count(), 0, 'no 2D switch on a 3D card');
    await card(pg, '.twin-host canvas').waitFor({ timeout: 10000 });
    // Narrow card: the toolbar wraps instead of overlapping.
    const boxes = await card(pg, '.topbar button:visible, .topbar input:visible').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const overlap = a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
        assert.ok(!overlap, `toolbar items overlap: ${JSON.stringify([a, b])}`);
      }
    }
    await pg.close();
  });
  await check('full screen on a phone keeps the toolbar clear of the status bar', async () => {
    const pg = await browser.newPage({ ...devices['iPhone 13'] });
    await pg.route((u) => new URL(u).pathname === '/local/twin-test.sh3d', (r) => r.fulfill({ path: twinFile }));
    if (DIST) {
      const twinDist = (await import('node:fs')).readFileSync(path.join(root, 'dist/floorplan-twin.js'), 'utf8');
      await pg.route('**/www/floorplan/floorplan-twin.js*', (r) => r.fulfill({ body: twinDist, contentType: 'text/javascript' }));
      await useDist(pg);
    }
    await pg.goto(`${base}?model=twin-test.sh3d&mode=3d`);
    await card(pg, '.stage.istwin').waitFor({ timeout: 10000 });
    // Not in full screen: on a phone the 3D card already takes the screen's height under the header.
    const tall = await pg.evaluate(() => {
      const c = document.querySelector('floorplan-card').shadowRoot;
      return { card: c.querySelector('ha-card').getBoundingClientRect().height, stage: c.querySelector('.stage').getBoundingClientRect().height, vh: innerHeight };
    });
    assert.ok(Math.abs(tall.card - (tall.vh - 56 - 16)) < 3, JSON.stringify(tall));
    assert.ok(tall.stage > tall.vh * 0.6, JSON.stringify(tall));
    await card(pg, '.fs-btn').tap();
    await card(pg, 'ha-card.fs').waitFor();
    const top = await card(pg, '.topbar').evaluate((t) => t.getBoundingClientRect().top);
    assert.ok(top >= 28, `toolbar at ${top}px`);
    await openMenu(pg);
    await card(pg, '.v-level[data-level="low"]').tap();
    assert.equal(await card(pg, '.v-level.on').getAttribute('data-level'), 'low', 'the toolbar takes taps');
    await card(pg, '.fs-btn').tap();
    await pg.close();
  });
  await check('a 2D card shows only the plan', async () => {
    const pg = await browser.newPage({ viewport: { width: 380, height: 800 } });
    await pg.route((u) => new URL(u).pathname === '/local/twin-test.sh3d', (r) => r.fulfill({ path: twinFile }));
    await useDist(pg);
    await pg.goto(`${base}?model=twin-test.sh3d&mode=2d`);
    await card(pg, 'svg.plan').waitFor({ timeout: 10000 });
    assert.equal(await card(pg, '.v-mode').count(), 0);
    assert.equal(await card(pg, '.v3d').count(), 0);
    assert.equal(await card(pg, '.stage.istwin').count(), 0);
    await pg.close();
  });

  await check('a tap shows at once, before a slow device confirms; unrelated updates do not redraw', async () => {
    const pg = await browser.newPage({ viewport: { width: 1000, height: 900 } });
    await useDist(pg);
    await pg.goto(`${base}?lag=1500`);
    await card(pg, 'svg.plan').waitFor();
    const badge = card(pg, 'button.badge[data-entity="light.salon"]');
    assert.ok(await badge.evaluate((b) => b.classList.contains('active')));
    await hold(badge);
    const power = pg.locator('.fp-popup-host').locator('.power');
    await power.waitFor();
    const t0 = Date.now();
    await power.click();
    assert.equal(await power.evaluate((b) => b.classList.contains('on')), false, 'the switch flips at once');
    assert.equal(await badge.evaluate((b) => b.classList.contains('active')), false, 'the plan follows at once');
    assert.ok(Date.now() - t0 < 1000);
    await pg.waitForTimeout(1800); // HA confirms: still off, nothing jumps back
    assert.equal(await badge.evaluate((b) => b.classList.contains('active')), false);
    assert.equal(await power.evaluate((b) => b.classList.contains('on')), false);
    // A sensor the card does not show changes: no redraw.
    const calls = await pg.evaluate(() => {
      const c = document.querySelector('floorplan-card');
      let n = 0;
      const orig = c._updateBadges.bind(c);
      c._updateBadges = () => { n++; orig(); };
      const h = c.hass;
      c.hass = { ...h, states: { ...h.states, 'sensor.other': { entity_id: 'sensor.other', state: String(Math.random()), attributes: {} } } };
      const a = n;
      const h2 = c.hass;
      c.hass = { ...h2, states: { ...h2.states, 'light.salon': { ...h2.states['light.salon'], state: 'on' } } };
      return [a, n];
    });
    assert.deepEqual(calls, [0, 1]);
    await pg.close();
  });

  const missing = await browser.newPage();
  await missing.goto(`${base}?model=brak.sh3d`);
  await check('a missing model file says where to put it', async () => {
    await card(missing, '.error').waitFor({ timeout: 5000 });
    assert.match(await card(missing, '.error').innerText(), /\/local\/brak\.sh3d.*homeassistant\/www/s);
  });

  await browser.close();
} finally {
  server.kill();
}
console.log(failed ? `# fail ${failed}` : '# all passed');
process.exit(failed ? 1 : 0);
