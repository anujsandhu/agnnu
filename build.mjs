import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = process.cwd();

// Minimal zero-dependency PNG generator for crisp iOS/Android app icons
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
  const crcBuf = Buffer.concat([tag, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcBuf), 0);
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

function generateHeartIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const scale = size * 0.44;
  const centerX = size * 0.5;
  const baseY = size * 0.74;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - centerX) / scale;
      const ny = (baseY - (y + 0.5)) / scale;

      // Soft warm radial halo centered on the heart
      const gx = nx;
      const gy = ny - 0.55;
      const glow = Math.exp(-(gx * gx + gy * gy) * 1.4) * 0.16;
      let rr = 6 + glow * 234;
      let gg = 5 + glow * 136;
      let bb = 8 + glow * 130;

      const dPx = sdHeart(nx, ny) * scale;
      const alpha = Math.max(0, Math.min(1, 0.5 - dPx / 1.4));

      if (alpha > 0) {
        // Subtle 3D satin gradient across the heart
        const shade = Math.max(0, Math.min(1, 0.65 - nx * 0.28 + (ny - 0.55) * 0.35));
        const hr = 224 + shade * 30;
        const hg = 114 + shade * 78;
        const hb = 108 + shade * 72;
        rr = rr * (1 - alpha) + hr * alpha;
        gg = gg * (1 - alpha) + hg * alpha;
        bb = bb * (1 - alpha) + hb * alpha;
      }

      const px = rowStart + 1 + x * 4;
      raw[px] = Math.min(255, Math.round(rr));
      raw[px + 1] = Math.min(255, Math.round(gg));
      raw[px + 2] = Math.min(255, Math.round(bb));
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const idat = zlib.deflateSync(raw);

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

const iconSpecs = [
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512]
];

for (const [name, size] of iconSpecs) {
  fs.writeFileSync(path.join(root, name), generateHeartIconPng(size));
}

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const js = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

const jpegFiles = fs.readdirSync(root).filter((f) => f.toLowerCase().endsWith('.jpeg') || f.toLowerCase().endsWith('.jpg'));
const embedded = {};
for (const file of jpegFiles) {
  const buf = fs.readFileSync(path.join(root, file));
  embedded[file] = `data:image/jpeg;base64,${buf.toString('base64')}`;
}

const bundle = html
  .replace('<link rel="stylesheet" href="styles.css" />', `<style>\n${css}\n</style>`)
  .replace(
    '<script src="app.js"></script>',
    `<script>\nwindow.EMBEDDED_PORTRAITS = ${JSON.stringify(embedded)};\n</script>\n<script>\n${js}\n</script>`
  );

const bundleName = 'anvesha-living-portrait.html';
fs.writeFileSync(path.join(root, bundleName), bundle, 'utf8');

const distDir = path.join(root, 'dist');
fs.mkdirSync(distDir, { recursive: true });
const staticAssets = [
  'index.html',
  'styles.css',
  'app.js',
  'manifest.webmanifest',
  'sw.js',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  bundleName,
  ...jpegFiles
];
for (const asset of staticAssets) {
  fs.copyFileSync(path.join(root, asset), path.join(distDir, asset));
}

const sizeKB = (Buffer.byteLength(bundle, 'utf8') / 1024).toFixed(1);
console.log(`Bundled ${jpegFiles.length} portraits into ${bundleName} (${sizeKB} KB) and dist/`);
