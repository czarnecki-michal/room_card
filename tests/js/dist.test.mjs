import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

test('dist bundle is up to date with sources and self-contained', () => {
  const out = path.join(mkdtempSync(path.join(tmpdir(), 'dist-')), 'fc.js');
  const r = spawnSync('npx', ['esbuild', 'www/floorplan/floorplan-card.js', '--bundle', '--format=esm',
    '--target=es2020', '--legal-comments=none', `--outfile=${out}`]);
  assert.equal(r.status, 0, String(r.stderr));
  const committed = readFileSync('dist/floorplan-card.js', 'utf8');
  assert.equal(committed, readFileSync(out, 'utf8'), 'run `npm run build` and commit dist/');
  assert.doesNotMatch(committed, /import\s*\(?\s*["']\.\//, 'bundle must not import relative files');
  assert.match(committed, /customElements\.define\("floorplan-card-editor"/);
  const hacs = JSON.parse(readFileSync('hacs.json', 'utf8'));
  assert.equal(hacs.filename, 'floorplan-card.js');
});

test('twin bundle (three.js) is up to date and loaded only on demand', () => {
  const out = path.join(mkdtempSync(path.join(tmpdir(), 'dist-')), 'twin.js');
  const r = spawnSync('npx', ['esbuild', 'www/floorplan/floorplan-twin.js', '--bundle', '--format=esm',
    '--target=es2020', '--minify', '--legal-comments=eof', `--outfile=${out}`]);
  assert.equal(r.status, 0, String(r.stderr));
  const committed = readFileSync('dist/floorplan-twin.js', 'utf8');
  assert.equal(committed, readFileSync(out, 'utf8'), 'run `npm run build` and commit dist/');
  assert.match(committed, /export\s*\{[^}]*createTwin/);
  const card = readFileSync('dist/floorplan-card.js', 'utf8');
  assert.doesNotMatch(card, /WebGLRenderer/, 'three.js must stay out of the main card bundle');
  assert.match(card, /floorplan-twin\.js/);
});
