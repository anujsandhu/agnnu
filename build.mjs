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

function generateHeartIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter type 0
    for (let x = 0; x < size; x++) {
      // Normalized coordinates centered on canvas
      const nx = ((x + 0.5) / size - 0.5) * 2.55;
      const ny = -(((y + 0.5) / size - 0.53) * 2.55);
      const r2 = nx * nx + ny * ny;

      // Soft ambient rose glow behind heart
      const glow = Math.exp(-r2 * 1.9) * 0.22;
      let rr = 8 + glow * 234;
      let gg = 7 + glow * 140;
      let bb = 10 + glow * 130;

      // Smooth heart implicit surface (x^2 + y^2 - 1)^3 - x^2 * y^3 <= 0
      const a = r2 - 1;
      const f = a * a * a - nx * nx * ny * ny * ny;
      // Approximate smooth anti-aliased edge
      const alpha = Math.max(0, Math.min(1, 0.5 - f * 4.5));

      if (alpha > 0) {
        // Subtle 3D shading from top-left highlight to warm rose-coral core
        const shade = Math.max(0, Math.min(1, 0.72 - nx * 0.18 + ny * 0.25));
        const hr = 228 + shade * 26;
        const hg = 132 + shade * 74;
        const hb = 124 + shade * 68;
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
