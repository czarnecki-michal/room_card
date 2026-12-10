// Sweet Home 3D usually saves its .sh3d without compression (a flat with a few detailed models
// easily passes 25 MB), more than Home Assistant takes in one upload (File editor: ~16 MB).
// This rewrites the archive with every entry deflated: same content, typically a third of the size.
// Sweet Home 3D opens the result as before.
import { zipIndex, readZipEntry } from './sh3d.js';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function deflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// buffer: the .sh3d (ArrayBuffer). Returns the compressed archive as an ArrayBuffer.
export async function compressSh3d(buffer, { onProgress } = {}) {
  const names = [...zipIndex(buffer).keys()];
  if (!names.includes('Home.xml') && !names.includes('Home')) throw new Error('To nie jest plik Sweet Home 3D (brak Home.xml)');
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;
  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    if (onProgress) onProgress(i + 1, names.length);
    const data = await readZipEntry(buffer, name);
    const packed = await deflateRaw(data);
    const store = packed.length >= data.length;
    const body = store ? data : packed;
    const nameBytes = enc.encode(name);
    const crc = crc32(data);
    const header = (sig, extraCentral) => {
      const h = new DataView(new ArrayBuffer(extraCentral ? 46 : 30));
      let p = 0;
      const u16 = (v) => { h.setUint16(p, v, true); p += 2; };
      const u32 = (v) => { h.setUint32(p, v >>> 0, true); p += 4; };
      u32(sig);
      if (extraCentral) u16(20); // made by
      u16(20); // needed to extract
      u16(0x0800); // UTF-8 names
      u16(store ? 0 : 8);
      u16(0); // time
      u16(0x21); // date: 1980-01-01
      u32(crc);
      u32(body.length);
      u32(data.length);
      u16(nameBytes.length);
      u16(0); // extra
      if (extraCentral) {
        u16(0); // comment
        u16(0); // disk
        u16(0); // internal attributes
        u32(0); // external attributes
        u32(offset);
      }
      return new Uint8Array(h.buffer);
    };
    const local = header(0x04034b50, false);
    central.push(header(0x02014b50, true), nameBytes);
    parts.push(local, nameBytes, body);
    offset += local.length + nameBytes.length + body.length;
  }
  const cdSize = central.reduce((n, b) => n + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, names.length, true);
  end.setUint16(10, names.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  const blob = new Blob([...parts, ...central, new Uint8Array(end.buffer)]);
  return blob.arrayBuffer();
}
