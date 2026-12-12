import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export function toPosix(p) {
  return p.split(path.sep).join('/');
}

export function walkFiles(dir, baseDir = dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      results.push(...walkFiles(full, baseDir));
    } else if (ent.isFile()) {
      results.push({
        abs: full,
        rel: toPosix(path.relative(baseDir, full)),
      });
    }
  }
  return results;
}

export function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function sha256File(filePath) {
  return sha256Buffer(fs.readFileSync(filePath));
}

export function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

export function copyFileAtomic(src, dst, mode = null) {
  ensureDir(path.dirname(dst));
  const buf = fs.readFileSync(src);
  const tmp = `${dst}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, buf);
  if (mode !== null) {
    fs.chmodSync(tmp, mode);
  } else {
    const st = fs.statSync(src);
    fs.chmodSync(tmp, st.mode & 0o777);
  }
  fs.renameSync(tmp, dst);
}

export function writeFileAtomic(dst, content, mode = 0o644) {
  ensureDir(path.dirname(dst));
  const tmp = `${dst}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, content, 'utf8');
  fs.chmodSync(tmp, mode);
  fs.renameSync(tmp, dst);
}
