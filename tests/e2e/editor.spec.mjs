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
  // Files "in Home Assistant's www folder".
  await page.route((u) => new URL(u).pathname.startsWith('/local/'), (r) => {
    const name = new URL(r.request().url()).pathname.slice('/local/'.length);
    if (name === 't.sh3d') return r.fulfill({ body: fixture, contentType: 'application/octet-stream' });
    if (name === 'zly.sh3d') return r.fulfill({ body: 'nope', contentType: 'application/octet-stream' });
    if (name === 'real.sh3d' && realModel) return r.fulfill({ path: realModel, contentType: 'application/octet-stream' });
    return r.fulfill({ status: 404, body: 'not found' });
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  const ed = (sel) => page.locator(`floorplan-card-editor ${sel}`);
  const last = () => page.evaluate(() => window.__lastConfig());
  const count = () => page.evaluate(() => window.__configs.length);

  const setModel = async (value) => {
    await ed('input.opt-model').fill(value);
    await ed('input.opt-model').press('Enter');
    await ed('input.opt-model').blur();
  };
  await check('starts without plan, explains where the file goes', async () => {
    await ed('input.opt-model').waitFor();
    assert.match(await ed('.hint').first().innerText(), /homeassistant\/www\//);
    assert.equal(await ed('input[type=file]:not(.shrink-file)').count(), 0, 'no upload: the card reads the file itself');
  });
  await check('a too big .sh3d is shrunk in the browser and downloaded', async () => {
    const big = Buffer.from(spawnSync('python3', ['-I', '-c', `
import zipfile, io, sys
s = zipfile.ZipFile(sys.argv[1]); b = io.BytesIO()
with zipfile.ZipFile(b, 'w', zipfile.ZIP_STORED) as d:
    for n in s.namelist(): d.writestr(n, s.read(n))
    d.writestr('9/big.dae', '<v>1 2 3</v>' * 50000)
sys.stdout.buffer.write(b.getvalue())
`, path.join(tmp, 't.sh3d')]).stdout);
    const download = page.waitForEvent('download');
    await ed('input.shrink-file').setInputFiles({ name: 'mieszkanie.sh3d', mimeType: 'application/octet-stream', buffer: big });
    const d = await download;
    assert.equal(d.suggestedFilename(), 'mieszkanie.sh3d');
    const size = (await import('node:fs')).statSync(await d.path()).size;
    assert.ok(size < big.length / 5, `${big.length} -> ${size}`);
    assert.match(await ed('.shrink-status').textContent(), /MB → .*MB.*homeassistant\/www/);
  });
  await check('the card kind is chosen in the editor: 2D, 3D or both', async () => {
    assert.equal(await ed('.modes .mode.on').getAttribute('data-mode'), '2d', 'a new card from "Add card" is 2D');
    await ed('.modes .mode[data-mode="3d"]').click();
    assert.equal((await last()).mode, '3d');
    await ed('.modes .mode[data-mode="both"]').click();
    assert.equal('mode' in (await last()), false);
    await ed('.modes .mode[data-mode="2d"]').click();
    assert.equal((await last()).mode, '2d');
  });
  await check('a file that is not Sweet Home shows an error', async () => {
    await setModel('homeassistant/www/zly.sh3d');
    await ed('.error').waitFor();
    assert.match(await ed('.error').innerText(), /To nie jest plik Sweet Home 3D \(brak Home.xml\)/);
  });
  await check('a missing file says where to put it', async () => {
    await setModel('homeassistant/www/brak.sh3d');
    await ed('.error').filter({ hasText: 'brak.sh3d' }).waitFor();
    assert.match(await ed('.error').innerText(), /\/local\/brak\.sh3d.*homeassistant\/www/s);
  });
  await check('the model path loads the plan (preview and card), nothing big in the config', async () => {
    await setModel('homeassistant/www/t.sh3d');
    await ed('.status').filter({ hasText: '2 pokoje' }).waitFor({ timeout: 5000 });
    const cfg = await last();
    assert.equal(cfg.model, 'homeassistant/www/t.sh3d');
    assert.equal('plan_data' in cfg, false);
    assert.match(await ed('.status').innerText(), /\/local\/t\.sh3d/);
    await page.locator('floorplan-card path.room').nth(1).waitFor();
    assert.equal(await page.locator('floorplan-card path.room').count(), 2);
  });
  await check('rename room', async () => {
    await ed('input.room-name[data-room-id="room-a"]').fill('Salon');
    await ed('input.room-name[data-room-id="room-a"]').press('Enter');
    await ed('input.room-name[data-room-id="room-a"]').blur();
    assert.deepEqual((await last()).room_names, { 'room-a': 'Salon' });
    await page.locator('floorplan-card svg .room-label').filter({ hasText: 'Salon' }).waitFor();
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
    assert.equal(await focused(), 'room-hum|room-a');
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
    await ed('input.room-hum[data-room-id="room-b"]').fill('sensor.hum_b');
    await ed('input.room-hum[data-room-id="room-b"]').press('Enter');
    await ed('input.room-hum[data-room-id="room-b"]').blur();
    assert.deepEqual((await last()).room_humidities, { 'room-b': 'sensor.hum_b' });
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
    await page.waitForTimeout(60); // the move is saved just after the finger is up
    const after = (await last()).entities[0];
    assert.ok(after.x < before.x, `x ${before.x} -> ${after.x}`);
    assert.ok(Number.isInteger(after.x) && Number.isInteger(after.y));
    assert.equal(await page.locator('floorplan-card button.badge').count(), 1);
  });
  await check('a tap on an icon (a finger jitters a little) moves nothing and shows its settings', async () => {
    const n = await count();
    const box = await ed('.drag-badge').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 2, box.y + box.height / 2 + 1);
    await page.mouse.up();
    await page.waitForTimeout(100);
    assert.equal(await count(), n, 'no config change');
    assert.equal(await ed('.ent.flash').count(), 1, 'its settings flash');
    await page.waitForTimeout(900); // the page scrolls smoothly to the settings
    await ed('.preview').evaluate((el) => el.scrollIntoView({ block: 'center' }));
  });
  await check('drag beyond plan clamps to bounds', async () => {
    const box = await ed('.drag-badge').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(5, 5, { steps: 5 });
    await page.mouse.up();
    await page.waitForTimeout(60); // the move is saved just after the finger is up
    const cfg = await last();
    const bounds = await page.evaluate(() => document.querySelector('floorplan-card').planBounds);
    assert.equal(cfg.entities[0].x, Math.round(bounds.minX));
    assert.equal(cfg.entities[0].y, Math.round(bounds.minY));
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
  await check('another spelling of the same file keeps entities and names', async () => {
    await setModel('/local/t.sh3d');
    await ed('.status').filter({ hasText: '2 pokoje' }).waitFor();
    const cfg = await last();
    assert.equal(cfg.room_names['room-a'], 'Salon');
    assert.equal(cfg.entities.length, 1);
    assert.equal(await ed('input.room-name[data-room-id="room-a"]').inputValue(), 'Salon');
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
  await check('3D objects: add, point at a file, size, rotate, drag on the plan, remove', async () => {
    await ed('.obj-add').click();
    let o = (await last()).objects[0];
    assert.ok(o.id && typeof o.x === 'number' && typeof o.y === 'number', JSON.stringify(o));
    await ed('.obj .obj-model').fill('homeassistant/www/modele/klarta.glb');
    await ed('.obj .obj-model').press('Enter');
    await ed('.obj .obj-model').blur();
    await ed('.obj .obj-entity').fill('light.salon');
    await ed('.obj .obj-entity').press('Enter');
    await ed('.obj .obj-entity').blur();
    assert.equal((await last()).objects[0].entity, 'light.salon');
    assert.equal(await ed('.drag-badge[data-entity="light.salon"]').count(), 0, 'a linked entity follows its object');
    await ed('.obj .obj-dim[data-k="height"]').fill('70');
    await ed('.obj .obj-dim[data-k="height"]').press('Enter');
    await ed('.obj .obj-dim[data-k="height"]').blur();
    await ed('.obj .obj-rot[data-by="15"]').click();
    await ed('.obj .obj-rot[data-by="15"]').click();
    o = (await last()).objects[0];
    assert.equal(o.model, 'homeassistant/www/modele/klarta.glb');
    assert.equal(o.height, 70);
    assert.equal(o.angle, 30);
    assert.equal(await ed('.obj .obj-angle').innerText(), '30°');
    await ed('.drag-obj').scrollIntoViewIfNeeded();
    const box = await ed('.drag-obj').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 10, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(60); // the move is saved just after the finger is up
    const moved = (await last()).objects[0];
    assert.ok(moved.x > o.x, `${o.x} -> ${moved.x}`);
    assert.equal(await page.locator('floorplan-card svg g.objects .obj').count(), 1, 'the card draws it on the 2D plan');
    if (shots) await page.screenshot({ path: `${shots}/editor-objects.png`, fullPage: true });
    await ed('.obj .obj-remove').click();
    assert.equal('objects' in (await last()), false);
  });
  await check('options: daylight, shadows, furniture', async () => {
    await ed('details.sec[data-sec="opts"] summary').click();
    await ed('.opt-shadows').uncheck();
    assert.equal((await last()).twin_shadows, false);
    await ed('.opt-shadows').check();
    assert.equal('twin_shadows' in (await last()), false);
    await ed('.opt-intro').uncheck();
    assert.equal((await last()).intro, false);
    await ed('.opt-intro').check();
    assert.equal('intro' in (await last()), false);
    await ed('.opt-full').uncheck();
    assert.equal((await last()).full_height, false);
    await ed('.opt-full').check();
    assert.equal('full_height' in (await last()), false);
    await ed('.opt-furniture').selectOption('boxes');
    assert.equal((await last()).furniture, 'boxes');
    await ed('.opt-furniture').selectOption('');
    assert.equal('furniture' in (await last()), false);
  });
  await check('remove entity', async () => {
    await ed('.ent button.remove').click();
    assert.equal((await last()).entities.length, 0);
    assert.equal(await ed('.drag-badge').count(), 0);
  });
  await check('no page errors', async () => assert.deepEqual(errors, []));

  if (shots && realModel) {
    await setModel('homeassistant/www/real.sh3d');
    await ed('.status').filter({ hasText: '8 pokoi' }).waitFor({ timeout: 20000 });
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
      await page.waitForTimeout(60); // the move is saved just after the finger is up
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
