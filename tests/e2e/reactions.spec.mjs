// Slow devices and impatient fingers: every tap answers at once and ends in the state of the last tap.
// Usage: node tests/e2e/reactions.spec.mjs   (DIST=1: the built files)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = process.env.DIST ? readFileSync(path.join(root, 'dist/floorplan-card.js'), 'utf8') : null;
const PORT = 8768;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: root, stdio: 'ignore' });
const base = `http://127.0.0.1:${PORT}/demo/`;
for (let i = 0; i < 50; i++) {
  try { await fetch(base); break; } catch { await new Promise((r) => setTimeout(r, 100)); }
}

const browser = await chromium.launch();
const errors = [];
async function open(url, { wide = false } = {}) {
  const pg = await browser.newPage({ viewport: wide ? { width: 1400, height: 900 } : { width: 390, height: 844 }, hasTouch: !wide });
  pg.setDefaultTimeout(5000);
  pg.on('pageerror', (e) => errors.push(`${url}: ${e.message}`));
  if (DIST) {
    await pg.route('**/www/floorplan/floorplan-card.js', (r) => r.fulfill({ body: DIST, contentType: 'text/javascript' }));
    await pg.route('**/www/floorplan/modules/**', (r) => r.abort());
  }
  await pg.goto(base + url);
  await pg.waitForTimeout(700);
  return pg;
}
const calls = (pg) => pg.evaluate(() => window.__calls);
const names = async (pg) => (await calls(pg)).map((c) => c[1]);
const popup = (pg, sel) => pg.locator(`.fp-popup-host ${sel}`);

const CHECKS = {
  'plan: a finger that moves a little still taps, a real drag does not': async () => {
    const pg = await open('index.html');
    const cdp = await pg.context().newCDPSession(pg);
    const b = await pg.locator('floorplan-card .badge[data-entity="light.salon"]').boundingBox();
    const at = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    const made = [];
    for (const d of [0, 8, 12, 60]) {
      const n = (await calls(pg)).length;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
      if (d) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x + d, y: at.y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await pg.waitForTimeout(250);
      made.push((await calls(pg)).length - n);
    }
    assert.deepEqual(made, [1, 1, 1, 0]);
  },
  'plan: a tap beside a popup only closes it': async () => {
    for (const wide of [true, false]) {
      const pg = await open('index.html', { wide });
      await pg.locator('floorplan-card .badge[data-entity="climate.salon"]').click();
      await popup(pg, '.power').waitFor();
      const lamp = pg.locator('floorplan-card .badge[data-entity="light.salon"]');
      await lamp.click({ force: true });
      assert.equal(await pg.locator('.fp-popup-host').count(), 0);
      assert.equal((await calls(pg)).length, 0);
      await lamp.click();
      assert.deepEqual(await names(pg), ['turn_off'], 'the next tap works');
      if (!wide) continue;
      // With a mouse another icon opens its own popup at once.
      await pg.locator('floorplan-card .badge[data-entity="climate.salon"]').click();
      await pg.locator('floorplan-card .badge[data-entity="fan.klarta"]').click();
      await popup(pg, '.pct-in').waitFor();
    }
  },
  'popups: a slider that is only touched does not freeze': async () => {
    const pg = await open('index.html', { wide: true });
    await pg.locator('floorplan-card .badge[data-entity="fan.klarta"]').click();
    const range = popup(pg, '.pct-in');
    const r = await range.boundingBox();
    const v = Number(await range.inputValue());
    await pg.mouse.move(r.x + 8 + (r.width - 16) * (v / 100), r.y + r.height / 2);
    await pg.mouse.down();
    await pg.mouse.up();
    await pg.waitForTimeout(150);
    await popup(pg, '.power.main').click();
    await pg.waitForTimeout(200);
    assert.ok(!(await popup(pg, '.power.main').getAttribute('class')).split(' ').includes('on'));
  },
  'dishwasher: a command says it was sent, and is sent once': async () => {
    const pg = await open('index.html?lag=1500');
    await pg.locator('floorplan-card .badge[data-entity="sensor.zmywarka_operation_state"]').tap();
    await popup(pg, '[data-press]').first().tap();
    await pg.waitForTimeout(150);
    assert.match(await popup(pg, '.sub').first().innerText(), /wysłano/);
    for (let i = 0; i < 2; i++) await popup(pg, '[data-press]').first().tap({ force: true });
    await pg.waitForTimeout(2000);
    assert.equal((await names(pg)).filter((s) => s === 'press').length, 1);
    assert.match(await popup(pg, '[data-press]').first().innerText(), /Wznów/);
    assert.ok(await popup(pg, '[data-press]').first().isEnabled());
  },
  'printer: pause says it is being sent': async () => {
    const pg = await open('home.html?lag=1500&printer=running');
    const b = pg.locator('home-printer-card .pr');
    await b.click();
    await pg.waitForTimeout(150);
    assert.match(await b.innerText(), /Wstrzymuję/);
    assert.ok(await b.isDisabled());
  },
  'room: two quick taps on a device end where the card says': async () => {
    const pg = await open('home.html?lag=800');
    const chip = pg.locator('home-room-card').nth(1).locator('.chip').nth(1);
    const on = async () => (await chip.getAttribute('class')).split(' ').includes('on');
    const was = await on();
    await chip.tap();
    await pg.waitForTimeout(250);
    assert.equal(await on(), !was);
    await chip.tap();
    await pg.waitForTimeout(2600);
    assert.equal(await on(), was);
    assert.deepEqual(await names(pg), was ? ['turn_off', 'turn_on'] : ['turn_on', 'turn_off']);
  },
  'room: three quick taps on a lamp never flash back': async () => {
    const pg = await open('home.html?lag=800');
    const tile = pg.locator('home-room-card').first().locator('.tile').nth(2);
    for (let i = 0; i < 3; i++) { await tile.locator('.name').tap(); await pg.waitForTimeout(200); }
    const seen = new Set();
    for (let i = 0; i < 25; i++) { seen.add(await tile.getAttribute('aria-pressed')); await pg.waitForTimeout(100); }
    assert.deepEqual([...seen], ['true']);
  },
  'player: stop is silent at once, and a station tapped right after plays on': async () => {
    const pg = await open('player.html?lag=900');
    const m = pg.locator('media-hub-card').first();
    await m.locator('.stop').tap();
    await pg.waitForTimeout(150);
    assert.equal(await m.getAttribute('data-idle'), '');
    await m.locator('.station', { hasText: 'TOK FM' }).tap();
    await pg.waitForTimeout(100);
    assert.match(await m.locator('.title').innerText(), /Włączam: TOK FM/);
    assert.match(await m.locator('.station', { hasText: 'TOK FM' }).getAttribute('class'), /starting/);
    await pg.waitForTimeout(2200);
    assert.match(await m.locator('.title').innerText(), /Poranek/);
    assert.equal(await m.locator('.starting').count(), 0);
    assert.ok(!(await names(pg)).includes('clear_playlist'), 'the new queue is left alone');
  },
  'player: stop ends in the idle look and stays there': async () => {
    const pg = await open('player.html?lag=900');
    const m = pg.locator('media-hub-card').first();
    await m.locator('.stop').tap();
    for (let i = 0; i < 30; i++) {
      await pg.waitForTimeout(100);
      assert.equal(await m.getAttribute('data-idle'), '', `after ${i * 100} ms`);
    }
    assert.ok((await names(pg)).includes('clear_playlist'));
  },
  'player: of two stations the last one tapped plays': async () => {
    const pg = await open('player.html?lag=900');
    const m = pg.locator('media-hub-card').first();
    await m.locator('.station', { hasText: 'Radio Paradise' }).first().tap(); // found by a slow search
    await pg.waitForTimeout(200);
    await m.locator('.station', { hasText: 'TOK FM' }).tap();
    await pg.waitForTimeout(3000);
    assert.match(await m.locator('.title').innerText(), /Poranek/);
    assert.equal((await names(pg)).filter((s) => s === 'play_media').length, 1);
  },
  'player: next says what is coming, three taps are three tracks; play and pause never cross': async () => {
    const pg = await open('player.html?lag=900');
    const m = pg.locator('media-hub-card').first();
    for (let i = 0; i < 3; i++) await m.locator('.next').tap();
    assert.match(await m.locator('.title').innerText(), /Następny utwór/);
    assert.equal((await names(pg)).filter((s) => s === 'media_next_track').length, 3);
    await pg.waitForTimeout(1500);
    await m.locator('.play').tap();
    await m.locator('.play').tap();
    await pg.waitForTimeout(100);
    assert.deepEqual((await names(pg)).slice(-2), ['media_pause', 'media_play']);
    assert.equal(await m.getAttribute('data-playing'), '');
  },
  'player: seek stays where it was let go; five small volume steps add up': async () => {
    const pg = await open('player.html?lag=900', { wide: true });
    const m = pg.locator('media-hub-card').first();
    const b = await m.locator('.bar').boundingBox();
    await pg.mouse.click(b.x + b.width * 0.75, b.y + b.height / 2);
    for (let i = 0; i < 12; i++) {
      const w = await m.locator('.bar .fill').evaluate((e) => parseFloat(e.style.width));
      assert.ok(w > 72 && w < 78, `${w}% after ${i * 120} ms`);
      await pg.waitForTimeout(120);
    }
    const vol = m.locator('input.vol').first();
    const from = Math.round(Number(await vol.inputValue()) * 100);
    await vol.focus();
    for (let i = 0; i < 5; i++) await pg.keyboard.press('ArrowRight');
    await pg.waitForTimeout(100);
    assert.equal(Math.round(Number(await vol.inputValue()) * 100), from + 5);
  },
  'player: moving the music keeps the card busy, a third speaker waits for its turn': async () => {
    const pg = await open('player.html?lag=600');
    const m = pg.locator('media-hub-card').first();
    await m.locator('.speaker-btn').tap();
    await m.locator('.sp[data-entity="media_player.sypialnia"] .nm').tap();
    await pg.waitForTimeout(100);
    assert.match(await m.locator('.title').innerText(), /Przenoszę: Sypialnia/);
    assert.equal(await m.getAttribute('data-idle'), null);
    await m.locator('.play').tap();
    await m.locator('.sp[data-entity="media_player.oliwka"] .nm').tap();
    await pg.waitForTimeout(3500);
    assert.deepEqual((await calls(pg)).map((c) => [c[1], c[3].entity_id]),
      [['transfer_queue', 'media_player.sypialnia'], ['transfer_queue', 'media_player.oliwka']]);
    assert.match(await m.locator('.sn').innerText(), /Oliwki/);
    assert.match(await m.locator('.title').innerText(), /Strawberry/);
  },
  'phone: one light swipe, one room; a tall room scrolls inside first; a computer keeps its layout': async () => {
    const pg = await open('home.html?dock=1&pages=1');
    await pg.waitForTimeout(1500);
    const cdp = await pg.context().newCDPSession(pg);
    const swipe = async (dy) => {
      const y = dy > 0 ? 300 : 720; // not on the volume slider: it keeps the finger to itself
      const send = (type, to) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 200, y: to }] });
      await send('touchStart', y);
      for (let i = 1; i <= 8; i++) { await send('touchMove', y + (dy * i) / 8); await pg.waitForTimeout(25); }
      await pg.waitForTimeout(100);
      await send('touchEnd');
      await pg.waitForTimeout(1500);
      return pg.evaluate(() => [...document.querySelectorAll('home-room-card')].map((e) => Math.round(e.getBoundingClientRect().top)));
    };
    assert.deepEqual((await swipe(-110)).indexOf(12), 0, 'the first room is at the top');
    assert.deepEqual((await swipe(-110)).indexOf(12), 1, 'the second room');
    assert.deepEqual((await swipe(-30)).indexOf(12), 1, 'a slip of the finger changes nothing');
    assert.deepEqual((await swipe(110)).indexOf(12), 0, 'and back');
    await pg.setViewportSize({ width: 375, height: 600 });
    await pg.waitForTimeout(1500);
    // More lights than even the tightest tiles can take.
    await pg.evaluate(() => {
      const el = document.querySelector('home-room-card');
      el.setConfig({ ...el._config, lights: Array.from({ length: 16 }, () => 'light.salon') });
      el.hass = window.fakeHass();
    });
    await pg.waitForTimeout(1500);
    await pg.evaluate(() => scrollBy(0, document.querySelector('home-room-card').getBoundingClientRect().top - 12));
    await pg.waitForTimeout(600);
    const tall = await swipe(-60);
    assert.ok(tall[0] < 0 && tall[0] > -130 && tall[1] > 300, `still in the tall room: ${tall}`);
    let next = -1;
    for (let i = 0; i < 5 && next < 0; i++) next = (await swipe(-110)).indexOf(12);
    assert.equal(next, 1, 'then the next one');
    await pg.setViewportSize({ width: 1400, height: 900 });
    await pg.waitForTimeout(1300);
    assert.deepEqual(await pg.evaluate(() => [document.documentElement.style.scrollSnapType, document.querySelectorAll('home-room-card[page]').length,
      [...document.querySelectorAll('home-room-card')].map((e) => e.style.marginTop).join('')]), ['', 0, '']);
  },
  'phone: the tiles tighten until the room fits its screen, and loosen again': async () => {
    const pg = await open('home.html?dock=1&pages=1');
    const look = async (height) => {
      await pg.setViewportSize({ width: 390, height });
      await pg.waitForTimeout(1500);
      return pg.evaluate(() => {
        const el = document.querySelector('home-room-card');
        return [el.fit, el.offsetHeight - parseFloat(getComputedStyle(el).minHeight)];
      });
    };
    const [roomy, mid, small] = [await look(900), await look(740), await look(600)];
    assert.equal(roomy[0], 0);
    assert.ok(mid[0] > 0 && small[0] >= mid[0], `steps: ${[roomy, mid, small]}`);
    for (const [, over] of [roomy, mid, small]) assert.ok(over <= 1, `fits: ${[roomy, mid, small]}`);
    assert.equal((await look(900))[0], 0, 'back to large tiles');
    await pg.setViewportSize({ width: 1400, height: 900 });
    await pg.waitForTimeout(1300);
    assert.equal(await pg.locator('home-room-card[fit]').count(), 0);
  },
  'phone: a graph that arrives late does not push the room off its screen': async () => {
    const pg = await open('home.html?dock=1&pages=1');
    await pg.setViewportSize({ width: 390, height: 755 });
    await pg.evaluate(() => { const g = document.querySelector('home-room-card'); g._history = null; g._renderGraph(); });
    await pg.waitForTimeout(1500);
    await pg.evaluate(() => document.querySelector('home-room-card')._loadHistory());
    await pg.waitForTimeout(1500);
    const [graph, over] = await pg.evaluate(() => {
      const el = document.querySelector('home-room-card');
      return [!!el.shadowRoot.querySelector('.graph svg'), el.offsetHeight - parseFloat(getComputedStyle(el).minHeight)];
    });
    assert.ok(graph && over <= 1, `${graph}, ${over} px too tall`);
  },
  'phone: thermostats shrink first; a tap gives plus and minus, then the tile closes by itself': async () => {
    const pg = await open('home.html?dock=1&pages=1');
    await pg.setViewportSize({ width: 390, height: 755 });
    await pg.waitForTimeout(1500);
    const room = pg.locator('home-room-card').first();
    assert.deepEqual(await room.evaluate((el) => [el._climate.hasAttribute('fit'), el._lights.hasAttribute('fit')]), [true, false], 'the lights stay large');
    await room.evaluate((el) => scrollBy(0, el.getBoundingClientRect().top - 12));
    await pg.waitForTimeout(500);
    const row = room.locator('home-climate-card .row').first();
    const height = (await row.boundingBox()).height;
    assert.ok(height < 62);
    assert.match(await row.locator('.short').innerText(), /→ 22°/);
    assert.equal(await row.locator('.plus').isVisible(), false);
    await row.locator('.nm').tap();
    assert.equal((await calls(pg)).length, 0, 'opening changes nothing');
    await row.locator('.plus').tap();
    await row.locator('.plus').tap();
    await pg.waitForTimeout(1200);
    assert.equal((await calls(pg)).at(-1)[2].temperature, 23);
    assert.equal((await row.boundingBox()).height, height, 'nothing jumps');
    await pg.waitForTimeout(4700);
    assert.equal(await row.locator('.plus').isVisible(), false);
    await row.locator('.dot').tap();
    assert.equal((await calls(pg)).at(-1)[1], 'turn_off', 'the icon still switches it off');
  },
  'phone: the first screen tightens when more comes onto it, and not when the speakers are opened': async () => {
    const pg = await open('home.html?theme=pigment&dock=1&pages=1');
    await pg.setViewportSize({ width: 390, height: 755 });
    await pg.waitForTimeout(1300);
    const state = () => pg.evaluate(() => {
      const hub = document.querySelector('media-hub-card');
      const dock = document.querySelector('home-dock-card').shadowRoot.querySelector('nav').getBoundingClientRect().top;
      return { over: Math.round(hub.getBoundingClientRect().bottom - dock), fit: Number(hub.getAttribute('fit') || 0) };
    });
    const calm = await state();
    assert.ok(calm.over < 0, JSON.stringify(calm));
    const extra = (on) => pg.evaluate((add) => {
      if (!add) return document.getElementById('extra').remove();
      const el = Object.assign(document.createElement('div'), { id: 'extra' });
      el.style.height = '50px';
      return document.getElementById('page').prepend(el);
    }, on);
    await extra(true);
    await pg.waitForTimeout(1300);
    const busy = await state();
    assert.ok(busy.over < 0 && busy.fit > calm.fit, JSON.stringify(busy));
    await pg.locator('media-hub-card .speaker-btn').tap();
    await pg.waitForTimeout(1300);
    assert.deepEqual(await state(), busy, 'the speakers open inside the card, nothing moves');
    const box = pg.locator('media-hub-card .speakers');
    assert.ok((await box.boundingBox()).height > 90);
    await box.evaluate((e) => e.scrollTo(0, 999));
    await pg.locator('media-hub-card .sp').last().locator('.nm').tap();
    assert.equal(await pg.evaluate(() => scrollY), 0);
    await pg.locator('media-hub-card .speaker-btn').tap();
    assert.ok(await pg.locator('media-hub-card .controls').isVisible());
    await pg.locator('media-hub-card [data-tab="search"]').tap();
    await pg.locator('media-hub-card .search input').fill('co');
    await pg.waitForTimeout(1300);
    assert.equal((await state()).over, busy.over, 'nor for the search');
    await pg.locator('media-hub-card [data-tab="radio"]').tap();
    await extra(false);
    await pg.waitForTimeout(1300);
    assert.deepEqual(await state(), calm, 'roomy again');
  },
  'phone turned on its side and back: a small dock, then the whole one, also where Safari keeps old sizes': async () => {
    const pg = await open('home.html?theme=pigment&dock=1&pages=1');
    const dock = () => pg.evaluate(() => {
      const r = document.querySelector('home-dock-card').shadowRoot.querySelector('nav').getBoundingClientRect();
      return { left: r.left, right: innerWidth - r.right, bottom: innerHeight - r.bottom, height: r.height };
    });
    const before = await dock();
    await pg.setViewportSize({ width: 844, height: 390 });
    await pg.waitForTimeout(1300);
    assert.ok((await dock()).height < 50);
    assert.ok(await pg.locator('home-shortcuts-card').isVisible());
    await pg.setViewportSize({ width: 390, height: 844 });
    await pg.waitForTimeout(1300);
    assert.deepEqual(await dock(), before);
    // The visible part of the screen ends 60 px above the page's own idea of it.
    await pg.evaluate(() => {
      Object.defineProperty(window, 'visualViewport', { configurable: true, value: { width: 390, height: innerHeight - 60, offsetTop: 0, scale: 1, addEventListener() {} } });
      dispatchEvent(new Event('orientationchange'));
    });
    await pg.waitForTimeout(1300);
    assert.ok((await dock()).bottom >= 60, 'lifted into sight');
    await pg.evaluate(() => { delete window.visualViewport; Object.defineProperty(window, 'visualViewport', { configurable: true, value: { width: 390, height: innerHeight, offsetTop: 0, scale: 1 } }); dispatchEvent(new Event('resize')); });
    await pg.waitForTimeout(1300);
    assert.deepEqual(await dock(), before, 'and back');
  },
  'phone: the small buttons lead to the rooms': async () => {
    const pg = await open('home.html?dock=1&pages=1');
    await pg.waitForTimeout(1500);
    const nav = pg.locator('home-shortcuts-card button');
    assert.deepEqual(await nav.locator('span').allInnerTexts(), ['Salon', 'Sypialnia', 'Łazienka']);
    await nav.nth(1).tap();
    await pg.waitForTimeout(1300);
    const top = await pg.evaluate(() => document.querySelectorAll('home-room-card')[1].getBoundingClientRect().top);
    assert.ok(Math.abs(top - 12) < 3, `${top}`);
    const wide = await open('home.html?dock=1&pages=1', { wide: true });
    await wide.waitForTimeout(1200);
    assert.equal(await wide.locator('home-shortcuts-card').isVisible(), false);
  },
  'shopping: suggestions, quick taps, the basket, undo, own shelves, a lost connection': async () => {
    const pg = await open('home.html?shop=1');
    await pg.waitForTimeout(600);
    const shop = pg.locator('home-shopping-card');
    const list = () => pg.evaluate(() => window.__todo.map((i) => `${i.summary}|${i.status === 'completed' ? 'done' : 'open'}`));
    const row = (name) => shop.locator('.item', { hasText: name });
    const group = (name) => shop.locator('.group', { has: pg.locator('h2', { hasText: name }) });
    assert.equal(await shop.locator('.good').first().evaluate((e) => e.classList.contains('in')), false, 'first what is not on the list');
    // Half a word and Enter; a few things at once.
    const input = shop.locator('.find input');
    await input.fill('ogó');
    await input.press('Enter');
    await input.fill('2 czekolady, śrubki M4');
    await input.press('Enter');
    assert.equal(await group('Warzywa').locator('.item', { hasText: 'Ogórki' }).count(), 1);
    assert.equal(await shop.locator('.listpage').isVisible(), false, 'the list is a page of its own');
    await pg.waitForTimeout(1300);
    for (const s of ['Ogórki|open', 'Czekolada ×2|open', 'Śrubki M4|open']) assert.ok((await list()).includes(s), `${s}: ${await list()}`);
    // Three quick taps on a picture are one item.
    await shop.locator('[data-tab="napoje"]').tap();
    const juice = shop.locator('.good', { hasText: 'Sok jabłkowy' });
    for (let i = 0; i < 4; i++) await juice.locator('.add').tap();
    await juice.locator('.sub').tap();
    assert.equal(await juice.locator('.n').innerText(), '3');
    await pg.waitForTimeout(1000);
    assert.equal((await list()).filter((s) => s.startsWith('Sok')).join(), 'Sok jabłkowy ×3|open');
    // One more while the item is still on its way is not lost.
    const wine = shop.locator('.good', { hasText: 'Kompot' });
    await wine.locator('.add').tap();
    await pg.waitForTimeout(620);
    await wine.locator('.add').tap();
    await pg.waitForTimeout(1500);
    assert.equal((await list()).filter((s) => s.startsWith('Kompot')).join(), 'Kompot ×2|open');
    const left = (await list()).filter((s) => s.endsWith('open')).length;
    assert.equal(await shop.locator('.tolist span').innerText(), String(left));
    await shop.locator('.tolist').tap();
    assert.equal(await shop.locator('.shop').isVisible(), false);
    // Into the basket and back at once: the last tap counts.
    await row('Chleb').locator('.tick').tap();
    assert.equal(await group('W koszyku').locator('.item', { hasText: 'Chleb' }).count(), 1);
    await row('Chleb').locator('.tick').tap();
    await pg.waitForTimeout(600);
    assert.ok((await list()).includes('Chleb|open'));
    await row('Chleb').locator('.tick').tap();
    // Removed, and back.
    await row('Cebula').locator('[data-less]').tap();
    assert.equal(await row('Cebula').count(), 0);
    await shop.locator('[data-undo]').tap();
    await pg.waitForTimeout(1500);
    assert.equal((await list()).filter((s) => s === 'Cebula|open').length, 1);
    // A product of our own gets its shelf, and keeps it.
    await row('Zawiasy').locator('[data-where]').tap();
    await shop.locator('[data-shelf="chemia"]').tap();
    assert.equal(await group('Dom i chemia').locator('.item', { hasText: 'Zawiasy' }).count(), 1);
    await pg.waitForTimeout(1000);
    const saved = await pg.evaluate(() => window.__userData.home_shopping);
    assert.equal(saved.shelves['zawiasy do szafki'], 'chemia');
    assert.ok(saved.items['sok jablkowy'].n >= 1);
    // The basket is emptied on the second tap only.
    await shop.locator('[data-clear]').tap();
    assert.ok((await list()).some((s) => s.endsWith('done')));
    await shop.locator('[data-clear]').tap();
    await pg.waitForTimeout(1300);
    assert.ok(!(await list()).some((s) => s.endsWith('done')), `${await list()}`);
    // Not saved: said so, and shown as it really is.
    await pg.evaluate(() => { window.__todoBroken = true; });
    await row('Jajka').locator('.tick').tap();
    await pg.waitForTimeout(400);
    assert.match(await shop.locator('.toast').innerText(), /Nie udało się/);
    assert.equal(await group('Nabiał').locator('.item', { hasText: 'Jajka' }).count(), 1);
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await shop.locator('.back').tap();
    assert.ok(await shop.locator('.rail').isVisible());
    const fits = await shop.evaluate((e) => e.shadowRoot.querySelector('.shop').getBoundingClientRect().bottom - document.querySelector('home-dock-card').shadowRoot.querySelector('nav').getBoundingClientRect().top);
    assert.ok(fits <= 0, `${fits} px under the dock`);
    // The address with #lista leads to the list; a wide screen shows both.
    await pg.evaluate(() => { location.hash = '#lista'; });
    assert.ok(await shop.locator('.listpage').isVisible());
    const wide = await open('home.html?shop=1', { wide: true });
    assert.ok(await wide.locator('home-shopping-card .rail').isVisible() && await wide.locator('home-shopping-card .listpage').isVisible());
  },
  'shopping: an old sheet of pictures kept by the phone is not cut up': async () => {
    const pg = await open('home.html?shop=1');
    const pictures = () => pg.evaluate(() => [...document.querySelector('home-shopping-card').shadowRoot.querySelectorAll('.good .pic')].map((e) => e.style.backgroundImage));
    await pg.waitForTimeout(600);
    assert.ok((await pictures()).every((b) => /shop-icons\.webp\?v=\d/.test(b)), 'asked for by version');
    const old = Buffer.from((await pg.evaluate(() => Object.assign(document.createElement('canvas'), { width: 1344, height: 1232 }).toDataURL('image/png'))).split(',')[1], 'base64');
    await pg.route('**/shop-icons.webp*', (r) => r.fulfill({ body: old, contentType: 'image/png' }));
    await pg.reload();
    await pg.locator('home-shopping-card .good').first().waitFor();
    await pg.waitForTimeout(600);
    const now = await pictures();
    assert.ok(now.length && now.every((b) => !b), 'the plain emoji stand in');
    if (process.env.SHOT) await pg.screenshot({ path: process.env.SHOT });
  },
  'the screen off and on: the same view, the same place, the list at once': async () => {
    const pg = await open('home.html?shop=1');
    const shop = pg.locator('home-shopping-card');
    const hide = (on) => pg.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, value: h }); document.dispatchEvent(new Event('visibilitychange')); }, on);
    // What Home Assistant does after five minutes in the background.
    const nap = async () => {
      await hide(true);
      await pg.evaluate(() => { window.__page = document.getElementById('page'); window.__home = window.__page.parentNode; window.__page.remove(); });
      await pg.waitForTimeout(200);
      await pg.evaluate(() => window.__home.prepend(window.__page));
      await hide(false);
      await pg.waitForTimeout(700);
    };
    await shop.locator('[data-tab="spizarnia"]').click();
    await shop.locator('.goods').evaluate((e) => { e.scrollTop = 300; });
    await nap();
    assert.equal(await shop.locator('.goods').evaluate((e) => e.scrollTop), 300);
    assert.equal(await shop.locator('[data-tab="spizarnia"]').getAttribute('aria-pressed'), 'true');
    await shop.locator('.tolist').click();
    await pg.evaluate(() => scrollTo(0, 260));
    await nap();
    assert.ok(await shop.locator('.listpage').isVisible(), 'still the list');
    assert.equal(await pg.evaluate(() => scrollY), 260);
    // The app loaded anew, and Home Assistant slow to answer.
    const names = await shop.locator('.listpage .item').count();
    await hide(true);
    await pg.reload();
    await shop.locator('.listpage .item').first().waitFor();
    await pg.waitForTimeout(900);
    assert.equal(await shop.locator('.listpage .item').count(), names);
    assert.equal(await pg.evaluate(() => scrollY), 260);
    // A finger on the screen wins.
    await shop.locator('.back').evaluate((e) => e.click());
    assert.equal(await pg.evaluate(() => location.hash), '');
  },
  'the screen off and on: the home view comes back to its room': async () => {
    const pg = await open('home.html?theme=pigment&dock=1&pages=1');
    await pg.locator('home-shortcuts-card button').nth(1).click();
    await pg.waitForTimeout(1300);
    const at = await pg.evaluate(() => scrollY);
    assert.ok(at > 300);
    const hide = (on) => pg.evaluate((h) => { Object.defineProperty(document, 'hidden', { configurable: true, value: h }); document.dispatchEvent(new Event('visibilitychange')); }, on);
    await hide(true);
    await pg.evaluate(() => { window.__page = document.getElementById('page'); window.__home = window.__page.parentNode; window.__page.remove(); });
    await pg.waitForTimeout(200);
    await pg.evaluate(() => window.__home.prepend(window.__page));
    await hide(false);
    await pg.waitForTimeout(1500);
    assert.ok(Math.abs(await pg.evaluate(() => scrollY) - at) <= 2);
  },
  'room camera: nothing is loaded before the tap, and it stops by itself off the screen': async () => {
    const pg = await open('home.html');
    const asked = [];
    await pg.route('**/api/camera_proxy_stream/**', (r) => { asked.push(r.request().url()); return r.abort(); });
    const cam = pg.locator('home-room-card .cam');
    await cam.scrollIntoViewIfNeeded();
    assert.equal(await cam.locator('img').getAttribute('src'), null);
    await cam.locator('.play').tap();
    await pg.waitForTimeout(800);
    assert.equal(asked.length, 1, 'the live stream is asked for');
    assert.ok(await cam.locator('img').getAttribute('src'), 'snapshots when the stream fails');
    await cam.locator('.stop').tap();
    assert.equal(await cam.locator('img').getAttribute('src'), null);
    await cam.locator('.play').tap();
    await pg.waitForTimeout(400);
    await pg.evaluate(() => scrollTo(0, 0));
    await pg.waitForTimeout(500);
    assert.equal(await cam.locator('img').getAttribute('src'), null, 'off the screen');
    assert.equal(await cam.getAttribute('class'), 'cam');
  },
};

const only = process.argv[2];
const list = Object.entries(CHECKS).filter(([n]) => !only || n.includes(only));
let failed = 0;
// A few pages at a time: each has its own fake home.
await Promise.all([0, 1, 2].map(async () => {
  for (let next = list.shift(); next; next = list.shift()) {
    const [name, fn] = next;
    try { await fn(); console.log(`ok - ${name}`); } catch (e) {
      failed += 1;
      console.log(`not ok - ${name}\n  ${String(e.message).slice(0, 700)}`);
    }
  }
}));
if (errors.length) { failed += 1; console.log('not ok - page errors', errors); }
await browser.close();
server.kill();
console.log(failed ? `# fail ${failed}` : '# all passed');
process.exit(failed ? 1 : 0);
