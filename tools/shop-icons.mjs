// Draws dist/shop-icons.webp, the pictures of the shopping card: node tools/shop-icons.mjs <folder with 1f34e.webp …>
// Source: Microsoft Fluent Emoji 3D (MIT), e.g. the npm package @lobehub/fluent-emoji-3d, folder assets/.
// Needs the pre-installed Playwright Chromium.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { SHEET, SHEET_COLS } from '../www/floorplan/home/products.js';

const require = createRequire(import.meta.url);
let pw;
try { pw = require('playwright'); } catch { pw = require(`${execSync('npm root -g').toString().trim()}/playwright`); }
const dir = process.argv[2];
const file = (e) => {
  const code = [...e].map((c) => c.codePointAt(0).toString(16));
  return [code.join('-'), code.filter((c) => c !== 'fe0f').join('-')].map((n) => `${dir}/${n}.webp`).find(existsSync);
};
const missing = SHEET.filter((e) => !file(e));
if (missing.length) throw new Error(`no picture for ${missing.join(' ')}`);
const browser = await pw.chromium.launch();
const page = await browser.newPage();
const url = await page.evaluate(async ([srcs, cols, size]) => {
  const c = Object.assign(document.createElement('canvas'), { width: cols * size, height: Math.ceil(srcs.length / cols) * size });
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  await Promise.all(srcs.map(async (src, i) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    g.drawImage(img, (i % cols) * size + 2, Math.floor(i / cols) * size + 2, size - 4, size - 4);
  }));
  return c.toDataURL('image/webp', 0.86);
}, [SHEET.map((e) => `data:image/webp;base64,${readFileSync(file(e)).toString('base64')}`), SHEET_COLS, 112]);
writeFileSync(new URL('../dist/shop-icons.webp', import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
await browser.close();
console.log(SHEET.length, 'pictures');
