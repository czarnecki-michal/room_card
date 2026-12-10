import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { compressSh3d, crc32 } from '../../www/floorplan/sh3d-compress.js';
import { sh3dToPlan, zipIndex } from '../../www/floorplan/sh3d.js';

test('crc32 matches zlib', () => {
  const b = Buffer.from('Sweet Home 3D ąę');
  assert.equal(crc32(b), zlib.crc32(b));
});

test('compressSh3d shrinks a stored archive, keeps every entry and the plan', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'cmp-'));
  const src = path.join(dir, 't.sh3d');
  execFileSync('python3', ['tests/fixtures/make_sh3d.py', src, 'Home.xml', 'twin']);
  // Re-store it uncompressed, padded with a big repetitive model, like Sweet Home saves.
  const stored = path.join(dir, 's.sh3d');
  execFileSync('python3', ['-I', '-c', `
import zipfile, sys
s = zipfile.ZipFile(sys.argv[1])
with zipfile.ZipFile(sys.argv[2], 'w', zipfile.ZIP_STORED) as d:
    for n in s.namelist(): d.writestr(n, s.read(n))
    d.writestr('9/big.dae', '<v>1 2 3</v>' * 50000)
`, src, stored]);
  const before = new Uint8Array(readFileSync(stored)).buffer;
  const after = await compressSh3d(before);
  assert.ok(after.byteLength < before.byteLength / 5, `${before.byteLength} -> ${after.byteLength}`);
  assert.deepEqual([...zipIndex(after).keys()].sort(), [...zipIndex(before).keys()].sort());
  assert.deepEqual(await sh3dToPlan(after, {}, { shapes: true }), await sh3dToPlan(before, {}, { shapes: true }));
  // Python's zipfile (strict about CRCs and headers) reads it too.
  const out = path.join(dir, 'c.sh3d');
  writeFileSync(out, Buffer.from(after));
  assert.equal(execFileSync('python3', ['-I', '-c', 'import zipfile,sys; print(zipfile.ZipFile(sys.argv[1]).testzip())', out]).toString().trim(), 'None');
});

test('compressSh3d refuses a zip that is not Sweet Home', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'cmp-'));
  const f = path.join(dir, 'x.zip');
  execFileSync('python3', ['-I', '-c', "import zipfile,sys; zipfile.ZipFile(sys.argv[1],'w').writestr('a.txt','x')", f]);
  await assert.rejects(compressSh3d(new Uint8Array(readFileSync(f)).buffer), /brak Home.xml/);
});
