/**
 * Builds the single-file, 100% self-contained shareable HTML edition of the
 * Pulikkal Motor Driving School ERP Smart Manual Guidance.
 *
 * Usage: node ops/build-manual-single.mjs
 * Output: apps/web/public/manual/Pulikkal-ERP-Smart-Manual.html
 *
 * Zero external dependencies — uses Node built-in fs/path only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const MANUAL_DIR = path.join(ROOT, 'apps', 'web', 'public', 'manual');
const ASSETS_DIR = path.join(MANUAL_DIR, 'assets');
const FONTS_DIR = path.join(ASSETS_DIR, 'fonts');
const OUT_FILE = path.join(MANUAL_DIR, 'Pulikkal-ERP-Smart-Manual.html');

const CHAPTER_FILES = [
  { id: 'index', file: 'index.html' },
  { id: 'signin-and-apps', file: 'signin-and-apps.html' },
  { id: 'staff-dashboard', file: 'staff-dashboard.html' },
  { id: 'staff-students', file: 'staff-students.html' },
  { id: 'staff-student-profile', file: 'staff-student-profile.html' },
  { id: 'staff-payments', file: 'staff-payments.html' },
  { id: 'staff-groups', file: 'staff-groups.html' },
  { id: 'staff-safety', file: 'staff-safety.html' },
  { id: 'staff-money', file: 'staff-money.html' },
  { id: 'staff-paperwork', file: 'staff-paperwork.html' },
  { id: 'staff-staff', file: 'staff-staff.html' },
  { id: 'staff-whatsapp', file: 'staff-whatsapp.html' },
  { id: 'staff-reports-settings', file: 'staff-reports-settings.html' },
  { id: 'whatsapp-automation', file: 'whatsapp-automation.html' },
  { id: 'instructor', file: 'instructor.html' },
  { id: 'admin', file: 'admin.html' },
  { id: 'vehicle-incharge', file: 'vehicle-incharge.html' },
  { id: 'quick-reference', file: 'quick-reference.html' },
];

function toDataUri(filePath, mime) {
  const b64 = fs.readFileSync(filePath).toString('base64');
  return `data:${mime};base64,${b64}`;
}

function escapeInlineScript(jsSource) {
  return jsSource.replace(/<\/script/gi, '<\\/script');
}

function extractManualContainer(html, fileName) {
  const openMatch = html.match(/<div\s+class="manual-container"([^>]*)>/);
  if (!openMatch || openMatch.index === undefined) {
    throw new Error(`Could not find <div class="manual-container"...> in ${fileName}`);
  }
  const extraAttrs = openMatch[1] || '';
  const contentStart = openMatch.index + openMatch[0].length;
  const mainEnd = html.indexOf('</main>', contentStart);
  if (mainEnd < 0) {
    throw new Error(`Could not find </main> after manual-container in ${fileName}`);
  }
  const beforeMainEnd = html.slice(contentStart, mainEnd);
  const lastCloseDiv = beforeMainEnd.lastIndexOf('</div>');
  if (lastCloseDiv < 0) {
    throw new Error(`Could not find closing </div> for manual-container in ${fileName}`);
  }
  const inner = beforeMainEnd.slice(0, lastCloseDiv).trim();
  if (!inner) {
    throw new Error(`Extracted empty manual-container from ${fileName}`);
  }
  return { inner, extraAttrs };
}

function buildSingleFile() {
  const logo64Uri = toDataUri(path.join(ASSETS_DIR, 'logo-64.webp'), 'image/webp');
  const logo128Uri = toDataUri(path.join(ASSETS_DIR, 'logo-128.webp'), 'image/webp');

  // 1. Inline all 8 .woff2 fonts directly into CSS
  let css = fs.readFileSync(path.join(ASSETS_DIR, 'manual.css'), 'utf8');
  const fontFiles = fs.readdirSync(FONTS_DIR).filter((f) => f.endsWith('.woff2'));
  let inlinedFonts = 0;
  for (const fontFile of fontFiles) {
    const uri = toDataUri(path.join(FONTS_DIR, fontFile), 'font/woff2');
    const token = `./fonts/${fontFile}`;
    if (css.includes(token)) {
      css = css.split(token).join(uri);
      inlinedFonts += 1;
    }
  }
  if (inlinedFonts !== fontFiles.length) {
    throw new Error(`Expected to inline ${fontFiles.length} fonts, inlined ${inlinedFonts}`);
  }
  if (css.includes('./fonts/')) {
    throw new Error('Found un-inlined ./fonts/ reference in bundled CSS');
  }

  // 2. Read manual.js & demos.js
  const manualJs = escapeInlineScript(fs.readFileSync(path.join(ASSETS_DIR, 'manual.js'), 'utf8'));
  const demosJs = escapeInlineScript(fs.readFileSync(path.join(ASSETS_DIR, 'demos.js'), 'utf8'));

  // 3. Extract all 18 chapter views & inline logo data URIs
  const seenIds = new Map();
  const chapterArticles = CHAPTER_FILES.map(({ id, file }, idx) => {
    const rawHtml = fs.readFileSync(path.join(MANUAL_DIR, file), 'utf8');
    const extracted = extractManualContainer(rawHtml, file);
    let body = extracted.inner;

    // Check for duplicate DOM IDs across bundled chapters
    for (const m of body.matchAll(/\bid="([^"]+)"/g)) {
      const domId = m[1];
      if (seenIds.has(domId)) {
        throw new Error(`Duplicate id="${domId}" found in ${file} and ${seenIds.get(domId)}`);
      }
      seenIds.set(domId, file);
    }

    body = body
      .split('./assets/logo-64.webp')
      .join(logo64Uri)
      .split('./assets/logo-128.webp')
      .join(logo128Uri);

    if (body.includes('./assets/')) {
      throw new Error(`Found un-inlined ./assets/ reference inside ${file}`);
    }

    const activeCls = idx === 0 ? ' active' : '';
    return `          <article class="manual-chapter-view${activeCls}" data-chapter-id="${id}"${extracted.extraAttrs}>\n${body}\n          </article>`;
  });

  // 4. Assemble one self-contained HTML file
  const assetsBootstrap = JSON.stringify({
    logo64: logo64Uri,
    logo128: logo128Uri,
  });

  const finalHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Pulikkal Motor Driving School ERP — Smart User Manual (All 18 Chapters · 1-File Edition)</title>
    <link rel="icon" type="image/webp" href="${logo64Uri}" />
    <style>
${css}
    </style>
  </head>
  <body data-page="index" data-single-file="true">
    <div class="manual-shell">
      <main class="manual-main">
        <div class="manual-container">
${chapterArticles.join('\n\n')}
        </div>
      </main>
    </div>
    <script>
      window.PULIKKAL_MANUAL_ASSETS = ${assetsBootstrap};
    </script>
    <script>
${manualJs}
    </script>
    <script>
${demosJs}
    </script>
  </body>
</html>
`;

  fs.writeFileSync(OUT_FILE, finalHtml, 'utf8');
  const kb = (Buffer.byteLength(finalHtml, 'utf8') / 1024).toFixed(1);
  console.log(
    `Built ${path.relative(ROOT, OUT_FILE)} (${kb} KB · ${CHAPTER_FILES.length} chapters · ${inlinedFonts} fonts + 2 logos inlined · 0 external assets).`,
  );
}

buildSingleFile();
