import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const distDir = path.resolve('apps/web/dist');
const indexHtmlPath = path.join(distDir, 'index.html');

if (!fs.existsSync(indexHtmlPath)) {
  throw new Error(`Missing web build at ${indexHtmlPath}`);
}

const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
const scriptMatches = [...indexHtml.matchAll(/<script[^>]+src="([^"]+\.js)"/g)];
if (scriptMatches.length === 0) {
  throw new Error('No initial script tags found in apps/web/dist/index.html');
}

let initialGzipBytes = 0;
for (const match of scriptMatches) {
  const rel = match[1].replace(/^\//, '');
  const fullPath = path.join(distDir, rel);
  const content = fs.readFileSync(fullPath);
  initialGzipBytes += zlib.gzipSync(content).byteLength;
}

const limitBytes = 250 * 1024;
console.log(
  `Initial JS gzipped: ${(initialGzipBytes / 1024).toFixed(2)} KB (limit 250.00 KB)`,
);
if (initialGzipBytes > limitBytes) {
  throw new Error(
    `T-OPS-10 failed: initial JS gzipped ${initialGzipBytes} bytes exceeds ${limitBytes} bytes`,
  );
}

// T-MOCK-03: ensure neither mock marker nor test-session route is present in production dist.
const forbiddenMarkers = ['__PULIKKAL_MOCK_API__', '/api/test/session'];
function walkFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(full));
    } else if (/\.(html|js|css)$/.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

for (const file of walkFiles(distDir)) {
  const text = fs.readFileSync(file, 'utf8');
  for (const marker of forbiddenMarkers) {
    if (text.includes(marker)) {
      throw new Error(`T-MOCK-03 failed: found "${marker}" in ${file}`);
    }
  }
}

console.log('T-MOCK-03 and T-OPS-10 checks passed.');
