// End-to-end check of the demo page (fake hass) with Playwright.
// Usage: node tests/e2e/demo.spec.mjs [screenshotDir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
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
const popup = (page, sel) => page.locator(`.fp-popup-host ${sel}`);

async function waitServer() {
  for (let i = 0; i < 50; i++) {
    try { await fetch(base); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
  throw new Error('server did not start');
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
  await check('10 badges', async () => assert.equal(await card(page, 'button.badge').count(), 10));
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
    assert.deepEqual(calls.at(-1).slice(0, 2), ['media_player', 'media_play_pause']);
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
  await check('light popup: power, brightness, color, glow follows', async () => {
    const badge = card(page, 'button.badge[data-entity="light.salon"]');
    const glow = card(page, 'circle.glow[data-entity="light.salon"]');
    await badge.click();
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
    assert.equal(calls.filter((c) => c[1] === 'set_temperature').length, 1);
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
  await check('air purifier (fan): PM2.5 label, modes, speed, device switches', async () => {
    const b = card(page, 'button.badge[data-entity="fan.klarta"]');
    assert.equal(await b.locator('.lbl').innerText(), '12 µg');
    assert.ok(await b.evaluate((x) => x.classList.contains('active')));
    await b.click();
    assert.match(await popup(page, '.head .sub').innerText(), /Auto · 50%/);
    const tiles = await popup(page, '.tile .n').allInnerTexts();
    assert.deepEqual(tiles.map((t) => t.split('\n').pop().trim()), ['PM2.5', 'Filtr']);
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
    assert.match(await popup(page, '.cur').innerText(), /41%/);
    const tiles = (await popup(page, '.tile .n').allInnerTexts()).map((t) => t.split('\n').pop().trim());
    assert.ok(tiles.includes('Poziom wody') && !tiles.includes('Wilgotność'), tiles.join(','));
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
  await check('3D view: walls, levels, rotation, icons still work', async () => {
    const stage = card(page, '.stage');
    assert.equal(await card(page, '.view-ctl .v-mode').innerText(), '3D');
    await card(page, '.view-ctl .v-mode').click();
    assert.ok(await stage.evaluate((x) => x.classList.contains('is3d')));
    assert.ok(await card(page, '.walls3d .face.side').count() > 20);
    assert.ok(await card(page, '.walls3d .face.glass').count() > 0, 'windows have glass');
    // Furniture: boxes and model-shaped slabs (lids cut to the outline).
    assert.ok(await card(page, '.walls3d .face.furn').count() > 100);
    assert.ok(await card(page, '.walls3d .face.furn.top[style*="clip-path"]').count() > 5, 'shaped lids');
    assert.ok(await card(page, '.v-level[data-level="medium"]').evaluate((b) => b.classList.contains('on')), 'medium by default');
    const maxH = (sel = '.walls3d .face.side:not(.furn)') => card(page, sel).evaluateAll((els) => Math.max(...els.map((e) => parseFloat(e.style.height))));
    const furnH = () => maxH('.walls3d .face.side.furn');
    const medium = await maxH();
    await card(page, '.v-level[data-level="high"]').click();
    const high = await maxH();
    const furnHigh = await furnH();
    const glassHigh = await card(page, '.walls3d .face.glass').count();
    await card(page, '.v-level[data-level="low"]').click();
    const low = await maxH();
    assert.ok(high > medium && medium > low, `${high} > ${medium} > ${low}`);
    assert.equal(await furnH(), furnHigh, 'low walls keep the furniture whole');
    assert.ok(furnHigh > low * 2, 'tall furniture stands above low walls');
    assert.ok(await card(page, '.walls3d .face.glass').count() < glassHigh, 'low walls hide regular windows');
    await card(page, '.v-level[data-level="medium"]').click();
    const rot = () => stage.evaluate((x) => x.style.getPropertyValue('--rot'));
    const r0 = parseFloat(await rot());
    const scale = () => stage.evaluate((x) => [x.style.getPropertyValue('--s'), x.style.getPropertyValue('--tx'), x.style.getPropertyValue('--ty')].join());
    const s0 = await scale();
    await card(page, '.v-rot[data-dir="1"]').click();
    await page.waitForTimeout(600);
    const r1 = parseFloat(await rot());
    assert.ok(r1 > r0 && r1 % 45 === 0 && r1 - r0 <= 45, `${r0} -> ${r1}`);
    assert.equal(await scale(), s0, 'rotation turns the flat in place (no zoom / slide)');
    // Room names stand upright above the walls.
    assert.equal(await card(page, '.rlabel').count(), 8);
    assert.ok(await card(page, '.rlabel').first().isVisible());
    // Drag on the floor orbits the camera: grabbing and moving right turns it the other way round.
    const box = await stage.boundingBox();
    await page.mouse.move(box.x + 30, box.y + box.height - 30);
    await page.mouse.down();
    await page.mouse.move(box.x + 130, box.y + box.height - 30, { steps: 5 });
    await page.mouse.up();
    assert.ok(Math.abs(parseFloat(await rot()) - (r1 - 40)) < 2, await rot());
    assert.equal(await scale(), s0);
    await page.waitForTimeout(500);
    if (shots) await page.screenshot({ path: `${shots}/plan-3d.png` });
    // The whole flat shows rooms with their temperature, no device icons.
    assert.equal(await card(page, 'button.badge[data-entity="climate.salon"]').isVisible(), false);
    assert.match(await card(page, '.rlabel').filter({ hasText: 'Salon' }).innerText(), /Salon z aneksem\s*20\.4°/);
    assert.match(await card(page, '.rlabel').filter({ hasText: 'Sypialnia' }).innerText(), /21\.6°/);
    // Tapping a room flies into it (smoothly) and shows only its devices.
    const sNum = async () => Number((await scale()).split(',')[0]);
    const before = await sNum();
    await card(page, '.rlabel').filter({ hasText: 'Salon' }).click();
    const seen = [];
    for (let i = 0; i < 25; i++) {
      seen.push(await sNum());
      await page.waitForTimeout(40);
    }
    await page.waitForTimeout(300);
    const inRoom = await sNum();
    assert.ok(seen.some((x) => x > before + 0.01 && x < inRoom - 0.01), `eased: ${before} -> ${seen.join(' ')} -> ${inRoom}`);
    assert.ok(inRoom > before * 1.3, `${before} -> ${inRoom}`);
    assert.ok(await card(page, 'button.badge[data-entity="climate.salon"]').isVisible());
    assert.ok(await card(page, 'button.badge[data-entity="light.salon"]').isVisible());
    assert.equal(await card(page, 'button.badge[data-entity="light.sypialnia"]').isVisible(), false);
    assert.equal(await card(page, '.rlabel').first().isVisible(), false);
    // Icons keep their screen size in the zoomed flat.
    const bw = await card(page, 'button.badge[data-entity="light.salon"]').evaluate((b) => b.getBoundingClientRect().width);
    assert.ok(bw > 25 && bw < 60, `badge ${bw}px`);
    if (shots) await page.screenshot({ path: `${shots}/plan-3d-room.png` });
    // Wheel zooms further (towards the pointer).
    const sb = await stage.boundingBox();
    await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2);
    await page.mouse.wheel(0, -300);
    await page.waitForTimeout(100);
    assert.ok(await sNum() > inRoom * 1.2, 'wheel zoom');
    // Icons stay clickable and open their popup.
    await card(page, 'button.badge[data-entity="climate.salon"]').click();
    await popup(page, '.plus').waitFor();
    await page.keyboard.press('Escape');
    // Back to the whole flat.
    await card(page, '.v-back').click();
    await page.waitForTimeout(900);
    assert.ok(Math.abs(await sNum() - before) < 0.01, 'back to the flat');
    assert.equal(await card(page, '.v-back').isVisible(), false);
    // The choice is remembered.
    assert.match(await page.evaluate(() => localStorage.getItem('floorplan-card-view')), /"mode":"3d"/);
    await card(page, '.view-ctl .v-mode').click();
    assert.equal(await stage.evaluate((x) => x.classList.contains('is3d')), false);
    // On the 2D plan the temperature sits under the room name; every icon is back.
    assert.equal(await card(page, 'svg text.room-temp').count(), 2);
    assert.ok(await card(page, 'button.badge[data-entity="light.sypialnia"]').isVisible());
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
  await check('grouping works in 3D too, members stay close to the blob', async () => {
    await grp.keyboard.press('Escape');
    await card(grp, '.v-mode').click();
    // The whole flat shows no devices (so no groups either); a room shows its own, grouped.
    await grp.waitForTimeout(200);
    assert.equal(await card(grp, 'button.badge.cluster').evaluateAll((els) => els.filter((e) => e.getClientRects().length).length), 0);
    await card(grp, '.rlabel').filter({ hasText: 'Sypialnia' }).click();
    await grp.waitForTimeout(900);
    const cl = card(grp, 'button.badge.cluster').first();
    await cl.waitFor();
    assert.ok(await card(grp, '.gplate svg.goo circle').count() > 0);
    await cl.click();
    await grp.waitForFunction(() => !document.querySelector('floorplan-card')._raf, null, { timeout: 4000 });
    const c = await cl.boundingBox();
    const ids = await card(grp, '.gplate button.badge.in-group:not(.hidden)').evaluateAll((els) => els.map((e) => e.dataset.entity));
    assert.ok(ids.length >= 2, `${ids}`);
    for (const id of ids) {
      const b = await card(grp, `button.badge[data-entity="${id}"]`).boundingBox();
      const d = Math.hypot(b.x + b.width / 2 - (c.x + c.width / 2), b.y + b.height / 2 - (c.y + c.height / 2));
      // Measured in badge sizes: the 3D view scales everything.
      const rel = d / b.width;
      assert.ok(rel > 0.8 && rel < 2.2, `${id} is ${rel.toFixed(2)} badges from the centre`);
    }
    await card(grp, `button.badge[data-entity="${ids[0]}"]`).click();
    await popup(grp, '.fp-pop').waitFor();
    await grp.keyboard.press('Escape');
    if (shots) await grp.screenshot({ path: path.join(shots, 'group-3d.png') });
    await card(grp, '.v-mode').click();
    assert.ok(await card(grp, 'button.badge.cluster').count() > 0);
    assert.deepEqual(grpErrors, []);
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
    assert.match(await card(empty, '.empty').innerText(), /Wczytaj plan w edytorze karty/);
    assert.deepEqual(emptyErrors, []);
  });

  // Digital twin: three.js scene built from a small generated .sh3d (models, textures, openings).
  const twinFile = path.join((await import('node:fs')).mkdtempSync(path.join((await import('node:os')).tmpdir(), 'twin-')), 't.sh3d');
  (await import('node:child_process')).execFileSync('python3', [path.join(root, 'tests/fixtures/make_sh3d.py'), twinFile, 'Home.xml', 'twin']);
  const twin = await browser.newPage({ viewport: { width: 1000, height: 900 } });
  const twinErrors = [];
  twin.on('pageerror', (e) => twinErrors.push(e.message));
  await twin.route((u) => new URL(u).pathname === '/twin-test.sh3d', (r) => r.fulfill({ path: twinFile, contentType: 'application/octet-stream' }));
  if (DIST) {
    const twinDist = (await import('node:fs')).readFileSync(path.join(root, 'dist/floorplan-twin.js'), 'utf8');
    await twin.route('**/www/floorplan/floorplan-twin.js*', (r) => r.fulfill({ body: twinDist, contentType: 'text/javascript' }));
  }
  await twin.goto(`${base}?twin=/twin-test.sh3d`);
  await twin.evaluate(() => localStorage.removeItem('floorplan-card-view'));
  await check('twin: Sweet Home model rebuilt in WebGL with badges on top', async () => {
    await card(twin, '.v-twin').click();
    await card(twin, '.twin-host canvas').waitFor({ timeout: 5000 });
    await twin.waitForFunction(() => {
      const c = document.querySelector('floorplan-card');
      const t = c._twin && c._twin.api;
      return t && !c.shadowRoot.querySelector('.twin-status').textContent && t.info().pieces > 0;
    }, null, { timeout: 30000 });
    const info = await twin.evaluate(() => document.querySelector('floorplan-card')._twin.api.info());
    assert.equal(info.floors, 2);
    assert.equal(info.pieces, 6, 'sofa, chest, table, lamp, door, window');
    assert.ok(info.walls >= 5, `walls ${info.walls}`);
    assert.ok(info.lights >= 1, 'a light that is on in HA lights the twin');
    assert.ok(await card(twin, '.stage.istwin').count() === 1);
    assert.equal(await card(twin, '.v-twin.on').count(), 1);
    // The whole flat: room tags (with temperatures) over the model, no device icons.
    const tags = () => card(twin, '.rlabel').evaluateAll((els) => els.filter((e) => e.getClientRects().length).map((e) => e.textContent));
    assert.ok((await tags()).some((t) => /Salon z aneksem\s*20\.4°/.test(t)), String(await tags()));
    assert.equal(await card(twin, '.scene > .badge').evaluateAll((els) => els.filter((e) => e.getClientRects().length).length), 0);
    const camPos = () => twin.evaluate(() => document.querySelector('floorplan-card')._twin.api.cameraState());
    const home = await camPos();
    // Tapping a room tag flies the camera in; then its devices appear at projected points.
    await card(twin, '.rlabel').filter({ hasText: 'Salon' }).click();
    await twin.waitForTimeout(1100);
    const near = await camPos();
    assert.ok(near.distance < home.distance * 0.8, `${home.distance} -> ${near.distance}`);
    const pos = () => twin.evaluate(() => {
      const root = document.querySelector('floorplan-card').shadowRoot;
      const st = root.querySelector('.stage').getBoundingClientRect();
      return [...root.querySelectorAll('.scene > .badge')].filter((b) => b.getClientRects().length).map((b) => {
        const r = b.getBoundingClientRect();
        return { id: b.dataset.entity, left: b.style.left, x: r.left + r.width / 2 - st.left, y: r.top + r.height / 2 - st.top, w: st.width, h: st.height };
      });
    });
    const before = await pos();
    assert.ok(before.some((b) => b.id === 'light.salon') && !before.some((b) => b.id === 'light.sypialnia'), before.map((b) => b.id).join());
    assert.ok(before.every((b) => b.left.endsWith('px')), 'pixel positions');
    assert.ok(before.every((b) => b.x > 0 && b.x < b.w && b.y > 0 && b.y < b.h), 'inside the stage');
    if (shots) await twin.screenshot({ path: path.join(shots, 'twin.png') });
    // Rotating turns the camera: the badges move with the home.
    await card(twin, '.v-rot[data-dir="1"]').click();
    await twin.waitForTimeout(700);
    const after = await pos();
    assert.ok(after.some((b, i) => Math.hypot(b.x - before[i].x, b.y - before[i].y) > 20), 'badges follow the camera');
    // Back to the whole flat.
    await card(twin, '.v-back').click();
    await twin.waitForTimeout(1100);
    assert.ok(Math.abs((await camPos()).distance - home.distance) < 1, 'back home');
    assert.equal((await pos()).length, 0);
    // Lower walls rebuild the wall meshes; back to 2D puts the badges back on the plan.
    await card(twin, '.v-level[data-level="low"]').click();
    assert.equal(await card(twin, '.v-level.on').getAttribute('data-level'), 'low');
    await card(twin, '.v-mode').click();
    assert.equal(await card(twin, '.stage.istwin').count(), 0);
    assert.ok((await pos()).every((b) => b.left.endsWith('%')));
    assert.deepEqual(twinErrors, []);
  });

  await browser.close();
} finally {
  server.kill();
}
console.log(failed ? `# fail ${failed}` : '# all passed');
process.exit(failed ? 1 : 0);
