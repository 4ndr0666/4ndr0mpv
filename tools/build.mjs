#!/usr/bin/env node
// tools/build.mjs — Compile src/ + kernel/ + vendor/ -> standalone dist/ + MANIFEST.sha256
import fs from 'node:fs';
import path from 'node:path';
import {
  REPO_ROOT,
  walkFiles,
  sha256File,
  ensureDir,
  copyFileAtomic,
  writeFileAtomic,
} from './lib/fs-walk.mjs';

const DIST_DIR = path.join(REPO_ROOT, 'dist');
const SRC_CONF = path.join(REPO_ROOT, 'src', 'conf');
const SRC_SCRIPTS = path.join(REPO_ROOT, 'src', 'scripts');
const KERNEL_DIR = path.join(REPO_ROOT, 'kernel');
const VENDOR_SCRIPTS = path.join(REPO_ROOT, 'vendor', 'scripts');
const VENDOR_SHADERS = path.join(REPO_ROOT, 'vendor', 'shaders');

function resolveKernelFile(spec, ext) {
  const clean = spec.trim().replace(/^\/+/, '');
  const candidates = [
    path.join(KERNEL_DIR, clean),
    path.join(KERNEL_DIR, `${clean}${ext}`),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      return c;
    }
  }
  throw new Error(`Unresolved @kernel directive: "${spec}" (checked ${candidates.join(', ')})`);
}

function compileWithKernels(srcPath) {
  const ext = path.extname(srcPath);
  const raw = fs.readFileSync(srcPath, 'utf8').replace(/\r\n/g, '\n');
  const lines = raw.split('\n');
  const seen = new Set();
  const out = [];
  const directiveRe = ext === '.lua'
    ? /^\s*--\s*@kernel\s+([^\s]+)\s*$/
    : /^\s*\/\/\s*@kernel\s+([^\s]+)\s*$/;
  const commentPrefix = ext === '.lua' ? '--' : '//';

  for (const line of lines) {
    const m = line.match(directiveRe);
    if (!m) {
      out.push(line);
      continue;
    }
    const spec = m[1];
    const kPath = resolveKernelFile(spec, ext);
    if (seen.has(kPath)) continue;
    seen.add(kPath);
    const kBody = fs.readFileSync(kPath, 'utf8').replace(/\r\n/g, '\n').trimEnd();
    out.push(`${commentPrefix} === BEGIN KERNEL: ${spec} ===`);
    out.push(kBody);
    out.push(`${commentPrefix} === END KERNEL: ${spec} ===`);
  }

  let compiled = out.join('\n');
  if (!compiled.endsWith('\n')) compiled += '\n';
  return compiled;
}

function main() {
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  ensureDir(DIST_DIR);

  let confCount = 0;
  let scriptCount = 0;
  let vendorCount = 0;
  let shaderCount = 0;

  // 1. Copy src/conf/* -> dist/* (configs, script-opts, icc/, fonts/, vapoursynth/)
  for (const file of walkFiles(SRC_CONF)) {
    const dst = path.join(DIST_DIR, file.rel);
    const mode = file.rel.endsWith('.mjs') ? 0o755 : 0o644;
    copyFileAtomic(file.abs, dst, mode);
    confCount++;
  }

  // 2. Compile src/scripts/* with @kernel inlining -> dist/scripts/*
  for (const file of walkFiles(SRC_SCRIPTS)) {
    const dst = path.join(DIST_DIR, 'scripts', file.rel);
    const compiled = compileWithKernels(file.abs);
    writeFileAtomic(dst, compiled, 0o644);
    scriptCount++;
  }

  // 3. Copy vendor/scripts/* -> dist/scripts/*
  for (const file of walkFiles(VENDOR_SCRIPTS)) {
    const dst = path.join(DIST_DIR, 'scripts', file.rel);
    if (fs.existsSync(dst)) {
      throw new Error(`Build collision: vendor/scripts/${file.rel} collides with compiled first-party script`);
    }
    copyFileAtomic(file.abs, dst, 0o644);
    vendorCount++;
  }

  // 4. Copy vendor/shaders/* -> dist/shaders/*
  if (fs.existsSync(VENDOR_SHADERS)) {
    for (const file of walkFiles(VENDOR_SHADERS)) {
      const dst = path.join(DIST_DIR, 'shaders', file.rel);
      copyFileAtomic(file.abs, dst, 0o644);
      shaderCount++;
    }
  }

  // 5. Write deterministic dist/MANIFEST.sha256
  const distFiles = walkFiles(DIST_DIR).filter((f) => f.rel !== 'MANIFEST.sha256');
  const manifestLines = distFiles.map((f) => `${sha256File(f.abs)}  ${f.rel}`);
  writeFileAtomic(path.join(DIST_DIR, 'MANIFEST.sha256'), manifestLines.join('\n') + '\n', 0o644);

  console.log(
    `[BUILD] PASS — ${distFiles.length} files compiled to dist/ ` +
    `(${confCount} conf/asset/filter, ${scriptCount} kernel-compiled 1P scripts, ${vendorCount} vendored scripts, ${shaderCount} shaders)`
  );
}

main();
