import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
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

// Also populate dist/ cleanly for Vercel static deployment
const distDir = path.join(root, 'dist');
fs.mkdirSync(distDir, { recursive: true });
for (const asset of ['index.html', 'styles.css', 'app.js', bundleName, ...jpegFiles]) {
  fs.copyFileSync(path.join(root, asset), path.join(distDir, asset));
}

const sizeKB = (Buffer.byteLength(bundle, 'utf8') / 1024).toFixed(1);
console.log(`Bundled ${jpegFiles.length} portraits into ${bundleName} (${sizeKB} KB) and dist/`);
