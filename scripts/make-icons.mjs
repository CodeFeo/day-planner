import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const crcTable = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeAndData = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typeAndData), 0);
  return Buffer.concat([len, typeAndData, crc]);
}

function makePng(size, rgbaAt) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  let pos = 0;
  for (let y = 0; y < size; y++) {
    raw[pos++] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b, a] = rgbaAt(x, y, size);
      raw[pos++] = r; raw[pos++] = g; raw[pos++] = b; raw[pos++] = a;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

function insideRoundedRect(x, y, left, top, right, bottom, radius) {
  if (x < left || x >= right || y < top || y >= bottom) return false;
  const cx = x < left + radius ? left + radius : x >= right - radius ? right - radius - 1 : x;
  const cy = y < top + radius ? top + radius : y >= bottom - radius ? bottom - radius - 1 : y;
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2 || (x >= left + radius && x < right - radius) || (y >= top + radius && y < bottom - radius);
}

function drawPixel(x, y, s) {
  const u = (v) => v * s;
  const bg = [243, 245, 248, 255];
  if (!insideRoundedRect(x, y, u(0.06), u(0.06), u(0.94), u(0.94), u(0.14))) return bg;
  const white = [255, 255, 255, 255];
  const border = [201, 210, 223, 255];
  if (!insideRoundedRect(x, y, u(0.065), u(0.065), u(0.935), u(0.935), u(0.135))) return border;
  if (!insideRoundedRect(x, y, u(0.08), u(0.08), u(0.92), u(0.92), u(0.12))) return white;

  const blue = [29, 78, 216, 255];
  const lightBlue = [56, 189, 248, 255];
  const track = [237, 241, 247, 255];
  if (x >= u(0.16) && x < u(0.31) && y >= u(0.2) && y < u(0.34)) return blue;

  if (x >= u(0.37) && x < u(0.82)) {
    if (y >= u(0.22) && y < u(0.31)) return blue;
  }
  if (x >= u(0.16) && x < u(0.82) && y >= u(0.44) && y < u(0.56)) {
    if (x < u(0.64)) return blue;
    return track;
  }
  if (x >= u(0.16) && x < u(0.82) && y >= u(0.65) && y < u(0.77)) {
    if (x < u(0.35)) return lightBlue;
    return track;
  }
  return white;
}

const outDir = path.resolve('public/icons');
fs.mkdirSync(outDir, { recursive: true });
for (const size of [192, 512]) {
  fs.writeFileSync(path.join(outDir, `icon-${size}.png`), makePng(size, drawPixel));
  console.log(`generated icon-${size}.png`);
}

fs.writeFileSync('public/favicon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#FFFFFF" stroke="#C9D2DF" stroke-width="3"/><rect x="10" y="12" width="12" height="11" rx="2" fill="#1D4ED8"/><rect x="26" y="14" width="28" height="7" rx="2" fill="#1D4ED8"/><rect x="10" y="28" width="44" height="8" rx="2" fill="#EDF1F7"/><rect x="10" y="28" width="32" height="8" rx="2" fill="#1D4ED8"/><rect x="10" y="43" width="44" height="8" rx="2" fill="#EDF1F7"/><rect x="10" y="43" width="15" height="8" rx="2" fill="#38BDF8"/></svg>\n`);
console.log('generated favicon.svg');
