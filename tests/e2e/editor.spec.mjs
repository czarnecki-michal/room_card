// End-to-end check of the visual editor on demo/editor.html.
// Usage: node tests/e2e/editor.spec.mjs [screenshotDir]
import { createRequire } from 'node:module';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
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

const PORT = 8766;
const url = `http://127.0.0.1:${PORT}/demo/editor.html`;

const tmp = mkdtempSync(path.join(tmpdir(), 'fp-e2e-'));
spawnSync('python3', [path.join(root, 'tests/fixtures/make_sh3d.py'), path.join(tmp, 't.sh3d')]);
const realModel = process.env.SH3D_MODEL;
const fixture = readFileSync(path.join(tmp, 't.sh3d'));

const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
let failed = 0;
async function check(name, fn) {
  try { await fn(); console.log(`ok - ${name}`); }
  catch (e) { failed++; console.log(`not ok - ${name}\n  ${e.message.split('\n')[0]}`); }
}

try {
  for (let i = 0; i < 50; i++) { try { await fetch(url); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(3000);
  await useDist(page);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  const ed = (sel) => page.locator(`floorplan-card-editor ${sel}`);
  const last = () => page.evaluate(() => window.__lastConfig());
  const count = () => page.evaluate(() => window.__configs.length);

  await check('starts without plan', async () => {
    await ed('.status').waitFor();
    assert.match(await ed('.status').innerText(), /Brak planu/);
  });
  await check('non-zip file shows error, no config change', async () => {
    await ed('input[type=file]').setInputFiles({ name: 'x.sh3d', mimeType: 'application/octet-stream', buffer: Buffer.from('nope') });
    await ed('.error').waitFor();
    assert.match(await ed('.error').innerText(), /To nie jest plik Sweet Home 3D \(brak Home.xml\)/);
    assert.equal(await count(), 0);
  });
  await check('loading sh3d sets plan_data', async () => {
    await ed('input[type=file]').setInputFiles({ name: 't.sh3d', mimeType: 'application/octet-stream', buffer: fixture });
    await ed('.status').filter({ hasText: '2 pokoje' }).waitFor();
    const cfg = await last();
    assert.equal(cfg.plan_data.rooms.length, 2);
    assert.equal(await page.locator('floorplan-card path.room').count(), 2);
  });
  await check('rename room', async () => {
    await ed('input.room-name[data-room-id="room-a"]').fill('Salon');
    await ed('input.room-name[data-room-id="room-a"]').press('Enter');
    await ed('input.room-name[data-room-id="room-a"]').blur();
    assert.equal((await last()).plan_data.rooms[0].name, 'Salon');
  });
  await check('Tab after renaming keeps focus flow and updates preview label', async () => {
    await ed('input.room-name[data-room-id="room-a"]').fill('Salon2');
    await ed('input.room-name[data-room-id="room-a"]').press('Tab');
    // Tab goes on to the same room's temperature sensor, then to the next room.
    const focused = () => page.evaluate(() => {
      const el = document.querySelector('floorplan-card-editor').shadowRoot.activeElement;
      return el && `${el.className}|${el.dataset.roomId}`;
    });
    assert.equal(await focused(), 'room-temp|room-a');
    await page.keyboard.press('Tab');
    assert.equal(await focused(), 'room-name|room-b');
    assert.match(await ed('.preview .room-label').first().textContent(), /Salon2/);
    await ed('input.room-name[data-room-id="room-a"]').fill('Salon');
    await ed('input.room-name[data-room-id="room-a"]').press('Tab');
  });
  await check('room temperature sensor is linked to the room', async () => {
    await ed('input.room-temp[data-room-id="room-b"]').fill('sensor.temp_b');
    await ed('input.room-temp[data-room-id="room-b"]').press('Enter');
    await ed('input.room-temp[data-room-id="room-b"]').blur();
    assert.deepEqual((await last()).room_temperatures, { 'room-b': 'sensor.temp_b' });
  });
  await check('add entity via fallback input', async () => {
    await ed('input.add-entity').fill('light.salon');
    await ed('button.add-btn').click();
    assert.equal(await ed('.drag-badge').count(), 1);
    assert.deepEqual((await last()).entities.map((e) => e.entity), ['light.salon']);
  });
  await check('unknown entity shows error', async () => {
    await ed('input.add-entity').fill('light.nie_ma');
    await ed('button.add-btn').click();
    assert.match(await ed('.error').innerText(), /Nie znaleziono encji light.nie_ma/);
    assert.equal((await last()).entities.length, 1);
  });
  await check('drag badge moves entity', async () => {
    const before = (await last()).entities[0];
    const box = await ed('.drag-badge').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 - 100, box.y + box.height / 2 + 40, { steps: 5 });
    await page.mouse.up();
    const after = (await last()).entities[0];
    assert.ok(after.x < before.x, `x ${before.x} -> ${after.x}`);
    assert.ok(Number.isInteger(after.x) && Number.isInteger(after.y));
    assert.equal(await page.locator('floorplan-card button.badge').count(), 1);
  });
  await check('drag beyond plan clamps to bounds', async () => {
    const box = await ed('.drag-badge').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(5, 5, { steps: 5 });
    await page.mouse.up();
    const cfg = await last();
    assert.equal(cfg.entities[0].x, Math.round(cfg.plan_data.bounds.minX));
    assert.equal(cfg.entities[0].y, Math.round(cfg.plan_data.bounds.minY));
  });
  await check('entity name and icon', async () => {
    await ed('.ent .ent-name').fill('Lampa');
    await ed('.ent .ent-name').press('Enter');
    await ed('.ent .ent-name').blur();
    await ed('.ent .ent-icon').fill('mdi:lamp');
    await ed('.ent .ent-icon').press('Tab');
    const e = (await last()).entities[0];
    assert.equal(e.name, 'Lampa');
    assert.equal(e.icon, 'mdi:lamp');
  });
  await check('reloading sh3d keeps entities and names', async () => {
    await ed('input[type=file]').setInputFiles({ name: 't.sh3d', mimeType: 'application/octet-stream', buffer: fixture });
    await page.waitForFunction(() => window.__configs.at(-1).plan_data && window.__configs.length > 0);
    await page.waitForTimeout(300);
    const cfg = await last();
    assert.equal(cfg.plan_data.rooms[0].name, 'Salon');
    assert.equal(cfg.entities.length, 1);
  });
  await check('vacuum: link plan rooms to Roborock rooms', async () => {
    await ed('input.add-entity').fill('vacuum.robot');
    await ed('button.add-btn').click();
    const row = ed('.ent[data-i="1"]');
    await row.locator('details.vac-rooms summary').click();
    await row.locator('select.vac-room').first().waitFor();
    const sel = row.locator('select.vac-room').first();
    assert.match(await sel.locator('option').first().innerText(), /auto: Salon|— brak —/);
    await sel.selectOption('18');
    const e = (await last()).entities[1];
    const roomId = await sel.getAttribute('data-room-id');
    assert.deepEqual(e.rooms, { [roomId]: 18 });
    if (shots) await page.screenshot({ path: `${shots}/editor-vacuum-rooms.png`, fullPage: true });
    await ed('.ent[data-i="1"] button.remove').click();
  });
  await check('remove entity', async () => {
    await ed('.ent button.remove').click();
    assert.equal((await last()).entities.length, 0);
    assert.equal(await ed('.drag-badge').count(), 0);
  });
  await check('no page errors', async () => assert.deepEqual(errors, []));

  if (shots && realModel) {
    await ed('input[type=file]').setInputFiles(realModel);
    await ed('.status').filter({ hasText: '8 pokoi' }).waitFor({ timeout: 10000 });
    for (const id of ['media_player.salon', 'media_player.satellite1', 'light.salon']) {
      await ed('input.add-entity').fill(id);
      await ed('button.add-btn').click();
    }
    const names = ['Salon z aneksem', 'Łazienka mała', 'Przedpokój', 'Łazienka', 'Sypialnia', 'Korytarz', 'Pokoik', 'Balkon'];
    for (let i = 0; i < names.length; i++) {
      const input = ed('input.room-name').nth(i);
      await input.fill(names[i]);
      await input.press('Tab');
    }
    const drag = async (i, dx, dy) => {
      const box = await ed('.drag-badge').nth(i).boundingBox();
      await page.mouse.move(box.x + 18, box.y + 18);
      await page.mouse.down();
      await page.mouse.move(box.x + 18 + dx, box.y + 18 + dy, { steps: 5 });
      await page.mouse.up();
    };
    await drag(0, 0, 90);
    await drag(1, 30, -200);
    await drag(2, 60, 20);
    await page.screenshot({ path: `${shots}/editor-desktop.png`, fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: `${shots}/editor-mobile.png`, fullPage: true });
  }
  await browser.close();
} finally {
  server.kill();
}
console.log(failed ? `# fail ${failed}` : '# all passed');
process.exit(failed ? 1 : 0);
