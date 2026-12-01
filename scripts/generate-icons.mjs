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

function sdHeart(px, py) {
  const x = Math.abs(px);
  const y = py;
  if (y + x > 1.0) {
    return Math.hypot(x - 0.25, y - 0.75) - Math.SQRT2 / 4.0;
  }
  const t = 0.5 * Math.max(x + y, 0.0);
  const d1 = x * x + (y - 1.0) * (y - 1.0);
  const d2 = (x - t) * (x - t) + (y - t) * (y - t);
  return Math.sqrt(Math.min(d1, d2)) * Math.sign(x - y);
}

function generateHeartIconPng(size, { transparentBg = false, heartScale = 0.44 } = {}) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const scale = size * heartScale;
  const centerX = size * 0.5;
  const baseY = size * (0.5 + heartScale * 0.54);

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - centerX) / scale;
      const ny = (baseY - (y + 0.5)) / scale;
      const gx = nx;
      const gy = ny - 0.55;
      const glow = transparentBg ? 0 : Math.exp(-(gx * gx + gy * gy) * 1.4) * 0.16;

      let rr = 6 + glow * 234;
      let gg = 5 + glow * 136;
      let bb = 8 + glow * 130;

      const dPx = sdHeart(nx, ny) * scale;
      const alpha = Math.max(0, Math.min(1, 0.5 - dPx / 1.4));
      if (alpha > 0) {
        const shade = Math.max(0, Math.min(1, 0.65 - nx * 0.28 + (ny - 0.55) * 0.35));
        const hr = 224 + shade * 30;
        const hg = 114 + shade * 78;
        const hb = 108 + shade * 72;
        rr = transparentBg ? hr : rr * (1 - alpha) + hr * alpha;
        gg = transparentBg ? hg : gg * (1 - alpha) + hg * alpha;
        bb = transparentBg ? hb : bb * (1 - alpha) + hb * alpha;
      }

      const px = rowStart + 1 + x * 4;
      raw[px] = Math.min(255, Math.round(rr));
      raw[px + 1] = Math.min(255, Math.round(gg));
      raw[px + 2] = Math.min(255, Math.round(bb));
      raw[px + 3] = transparentBg ? Math.round(alpha * 255) : 255;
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

for (const [name, size] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
  fs.writeFileSync(path.join(publicDir, name), generateHeartIconPng(size));
}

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
    fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), launcherBuf);
    fs.writeFileSync(
      path.join(dir, 'ic_launcher_foreground.png'),
      generateHeartIconPng(fgSize, { transparentBg: true, heartScale: 0.28 })
    );
  }
}

// Ensure portrait JPEGs are available in public/ for Vite
for (const file of fs.readdirSync(root)) {
  if (file.toLowerCase().endsWith('.jpeg') || file.toLowerCase().endsWith('.jpg')) {
    const dest = path.join(publicDir, file);
    if (!fs.existsSync(dest)) {
      fs.copyFileSync(path.join(root, file), dest);
    }
  }
}
