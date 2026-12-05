import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = process.cwd();
const publicDir = path.join(root, 'public');
fs.mkdirSync(publicDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const tag = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([tag, data])), 0);
  return Buffer.concat([len, tag, data, crc]);
}

// Unfiltered RGBA PNG master of the clay launcher heart.
const heart = fs.readFileSync(new URL('./assets/launcher-heart.png', import.meta.url));
const artSize = heart.readUInt32BE(16);
const artStride = artSize * 4 + 1;
const art = zlib.inflateSync(heart.subarray(41, 41 + heart.readUInt32BE(33)));

function generateHeartIconPng(size, { adaptiveForeground = false, round = false } = {}) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const markSize = size * (adaptiveForeground ? 0.48 : 0.69);
  const center = size * 0.5;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - center;
      const dy = y + 0.5 - center;
      const sourceX = (dx / markSize + 0.5) * artSize - 0.5;
      const sourceY = (dy / markSize + 0.5) * artSize - 0.5;
      const left = Math.floor(sourceX);
      const top = Math.floor(sourceY);
      const sample = [0, 0, 0, 0];
      for (let sy = top; sy <= top + 1; sy++) {
        for (let sx = left; sx <= left + 1; sx++) {
          if (sx < 0 || sy < 0 || sx >= artSize || sy >= artSize) continue;
          const offset = sy * artStride + 1 + sx * 4;
          const weight = (1 - Math.abs(sourceX - sx)) * (1 - Math.abs(sourceY - sy));
          const alpha = art[offset + 3] / 255 * weight;
          for (let channel = 0; channel < 3; channel++) {
            sample[channel] += art[offset + channel] * alpha;
          }
          sample[3] += alpha;
        }
      }

      const alpha = sample[3];
      const glow = Math.exp(-7 * ((dx / size + 0.1) ** 2 + (dy / size + 0.15) ** 2));
      const background = [29 + 39 * glow, 13 + 19 * glow, 26 + 29 * glow];
      const mask = round ? Math.max(0, Math.min(1, center + 0.5 - Math.hypot(dx, dy))) : 1;
      const px = rowStart + 1 + x * 4;
      for (let channel = 0; channel < 3; channel++) {
        raw[px + channel] = Math.round(adaptiveForeground
          ? sample[channel] / (alpha || 1)
          : background[channel] * (1 - alpha) + sample[channel]);
      }
      raw[px + 3] = Math.round(255 * (adaptiveForeground ? alpha : mask));
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = zlib.deflateSync(raw);

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function wrapPngAsIco(pngBuf, size) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);

  const entry = Buffer.alloc(16);
  entry[0] = size >= 256 ? 0 : size;
  entry[1] = size >= 256 ? 0 : size;
  entry[2] = 0;
  entry[3] = 0;
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(pngBuf.length, 8);
  entry.writeUInt32LE(22, 12);

  return Buffer.concat([header, entry, pngBuf]);
}

for (const [name, size] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
  fs.writeFileSync(path.join(publicDir, name), generateHeartIconPng(size));
}
fs.writeFileSync(path.join(publicDir, 'favicon.ico'), wrapPngAsIco(generateHeartIconPng(32), 32));

// Generate Android launcher & adaptive foreground icons when android/ exists
const androidRes = path.join(root, 'android', 'app', 'src', 'main', 'res');
if (fs.existsSync(androidRes)) {
  const densities = [
    ['mdpi', 48, 108],
    ['hdpi', 72, 162],
    ['xhdpi', 96, 216],
    ['xxhdpi', 144, 324],
    ['xxxhdpi', 192, 432]
  ];
  for (const [density, launcherSize, fgSize] of densities) {
    const dir = path.join(androidRes, `mipmap-${density}`);
    if (!fs.existsSync(dir)) continue;
    const launcherBuf = generateHeartIconPng(launcherSize);
    fs.writeFileSync(path.join(dir, 'ic_launcher.png'), launcherBuf);
    fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), generateHeartIconPng(launcherSize, { round: true }));
    fs.writeFileSync(
      path.join(dir, 'ic_launcher_foreground.png'),
      generateHeartIconPng(fgSize, { adaptiveForeground: true })
    );
  }
}

// Keep personal portraits in src/assets/portraits (never public/) so Vite bundles hashed modules behind AppLock.
