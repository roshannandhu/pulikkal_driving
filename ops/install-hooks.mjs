import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const hooksDir = path.join(root, '.git', 'hooks');
const src = path.join(root, 'ops', 'hooks', 'pre-commit');
const dest = path.join(hooksDir, 'pre-commit');

if (fs.existsSync(hooksDir) && fs.existsSync(src)) {
  fs.copyFileSync(src, dest);
  try {
    fs.chmodSync(dest, 0o755);
  } catch {
    // Windows filesystems ignore POSIX mode bits.
  }
}
