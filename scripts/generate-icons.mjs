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

function generateHeartIconPng(size, { transparentBg = false, heartScale = 0.42 } = {}) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const scale = size * heartScale;
  const centerX = size * 0.5;
  const baseY = size * (0.5 + heartScale * 0.54);
  const ringR = size * (transparentBg ? 0.30 : 0.37);

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - centerX;
      const dy = y + 0.5 - size * 0.5;
      const rad = Math.hypot(dx, dy);

      // Rich obsidian-crimson radial velvet background
      const nx = dx / scale;
      const ny = (baseY - (y + 0.5)) / scale;
      const bgGlow = transparentBg ? 0 : Math.exp(-((rad / (size * 0.55)) ** 2) * 1.9);

      let rr = 9 + bgGlow * 48;
      let gg = 3 + bgGlow * 10;
      let bb = 7 + bgGlow * 22;

      // Delicate rose-gold halo ring around emblem
      const ringDist = Math.abs(rad - ringR);
      const ringAlpha = Math.max(0, 1 - ringDist / Math.max(1.2, size * 0.012)) * 0.42;
      if (ringAlpha > 0 && !transparentBg) {
        rr = rr * (1 - ringAlpha) + 234 * ringAlpha;
        gg = gg * (1 - ringAlpha) + 178 * ringAlpha;
        bb = bb * (1 - ringAlpha) + 170 * ringAlpha;
      }

      // Soft crimson drop glow behind heart
      const dPx = sdHeart(nx, ny) * scale;
      if (!transparentBg && dPx > 0) {
        const dropGlow = Math.exp(-dPx / Math.max(4, size * 0.09)) * 0.34;
        rr += dropGlow * 175;
        gg += dropGlow * 42;
        bb += dropGlow * 74;
      }

      // Sculpted satin rose-crimson heart with top-left specular highlight
      const alpha = Math.max(0, Math.min(1, 0.5 - dPx / 1.35));
      if (alpha > 0) {
        const shade = Math.max(0, Math.min(1, 0.58 - nx * 0.32 + (ny - 0.5) * 0.42));
        const rim = Math.max(0, 1 - Math.abs(dPx) / Math.max(1.5, size * 0.016)) * 0.18;
        const hr = Math.min(255, 206 + shade * 46 + rim * 255);
        const hg = Math.min(255, 74 + shade * 112 + rim * 200);
        const hb = Math.min(255, 102 + shade * 92 + rim * 195);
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
      generateHeartIconPng(fgSize, { transparentBg: true, heartScale: 0.27 })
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
