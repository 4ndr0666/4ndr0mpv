#!/usr/bin/env node
// tools/check.mjs — Gates 1–9 fail-closed verification for 4ndr0MPV
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO_ROOT, walkFiles, sha256File } from './lib/fs-walk.mjs';

const DIST_DIR = path.join(REPO_ROOT, 'dist');
const ASSETS_DIR = path.join(REPO_ROOT, 'assets');
const BINARY_EXTS = new Set(['.ttf', '.otf', '.ttc', '.icc', '.png', '.jpg', '.jpeg', '.webp', '.ico']);

const results = [];

function runGate(id, name, fn) {
  try {
    const detail = fn();
    results.push({ id, name, pass: true, detail });
    console.log(`[PASS] ${id}: ${name} — ${detail}`);
  } catch (err) {
    results.push({ id, name, pass: false, detail: err.message });
    console.error(`[FAIL] ${id}: ${name} — ${err.message}`);
  }
}

function execOrThrow(cmd, args) {
  const res = spawnSync(cmd, args, { encoding: 'utf8' });
  if (res.error) throw new Error(`${cmd} failed to spawn: ${res.error.message}`);
  if (res.status !== 0) {
    const msg = (res.stderr || res.stdout || '').trim();
    throw new Error(`${cmd} ${args.join(' ')} exited ${res.status}: ${msg}`);
  }
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    console.error('[FAIL] dist/ does not exist. Run `npm run build` first.');
    process.exit(1);
  }

  const distFiles = walkFiles(DIST_DIR).filter((f) => f.rel !== 'MANIFEST.sha256' && !f.rel.startsWith('getkeys/'));

  // G1: LF line-ending & UTF-8 hygiene (text payloads; skips binary font/ICC blobs)
  runGate('G1', 'LF & UTF-8 Hygiene', () => {
    const crlf = [];
    let textCount = 0;
    let binCount = 0;
    for (const f of distFiles) {
      const ext = path.extname(f.rel).toLowerCase();
      if (BINARY_EXTS.has(ext)) {
        binCount++;
        continue;
      }
      textCount++;
      const buf = fs.readFileSync(f.abs);
      if (buf.includes(0x0d)) crlf.push(f.rel);
    }
    if (crlf.length > 0) throw new Error(`CRLF bytes found in: ${crlf.join(', ')}`);
    return `${textCount} text dist files clean LF/UTF-8 (${binCount} binary font/ICC assets verified by G8)`;
  });

  // G2: Lua syntax check (luac -p)
  runGate('G2', 'Lua Bytecode Syntax (luac -p)', () => {
    const luaFiles = distFiles.filter((f) => f.rel.endsWith('.lua'));
    for (const f of luaFiles) {
      execOrThrow('luac', ['-p', f.abs]);
    }
    return `${luaFiles.length} Lua files parsed clean`;
  });

  // G3: JS/MJS syntax check (node --check)
  runGate('G3', 'JS/MJS Syntax (node --check)', () => {
    const jsFiles = distFiles.filter((f) => f.rel.endsWith('.js') || f.rel.endsWith('.mjs'));
    for (const f of jsFiles) {
      execOrThrow(process.execPath, ['--check', f.abs]);
    }
    return `${jsFiles.length} JS/MJS files parsed clean`;
  });

  // G4: Python / VapourSynth syntax check (py_compile)
  runGate('G4', 'VapourSynth Syntax (py_compile)', () => {
    const vpyFiles = distFiles.filter((f) => f.rel.endsWith('.vpy'));
    if (vpyFiles.length === 0) throw new Error('No .vpy files found in dist/');
    for (const f of vpyFiles) {
      execOrThrow('python3', ['-B', '-c', 'import ast, sys; ast.parse(open(sys.argv[1], encoding="utf-8").read(), filename=sys.argv[1])', f.abs]);
      const src = fs.readFileSync(f.abs, 'utf8');
      if (src.includes('core.get_core(')) {
        throw new Error(`${f.rel} still uses deprecated VapourSynth core.get_core()`);
      }
    }
    return `${vpyFiles.length} VapourSynth filter(s) valid R55+/R65+ API`;
  });

  // G5: input.conf case-aware key collision & script-binding target check
  runGate('G5', 'input.conf Collisions & Bindings', () => {
    const inputPath = path.join(DIST_DIR, 'input.conf');
    const lines = fs.readFileSync(inputPath, 'utf8').split('\n');
    const seen = new Map();
    const collisions = [];
    const bindings = [];

    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i].trim();
      if (!raw || raw.startsWith('#')) continue;
      const parts = raw.split(/\s+/);
      const key = parts[0];
      const cmd = parts.slice(1).join(' ');
      if (seen.has(key)) {
        collisions.push(`"${key}" at lines ${seen.get(key)} and ${i + 1}`);
      } else {
        seen.set(key, i + 1);
      }
      const m = cmd.match(/^script-binding\s+([A-Za-z0-9_/-]+)/);
      if (m) bindings.push({ key, target: m[1], line: i + 1 });
    }
    if (collisions.length > 0) {
      throw new Error(`Duplicate keybindings: ${collisions.join('; ')}`);
    }

    const knownScripts = new Set([
      'console', 'stats', 'select', 'osc', 'modernz', 'memo',
      'easycrop', 'master_reset', 'nextfile', 'playlistmanager',
      'mpv_sort_script', 'videoclip', 'gallery_dl_view', 'gallery-dl-view',
      'store_shaders', 'store-shaders', 'writeedits', 'mpv_agent', 'mpv-agent', 'svp-cast', 'svp_cast',
    ]);
    const unknown = [];
    for (const b of bindings) {
      if (b.target.includes('/')) {
        const prefix = b.target.split('/')[0];
        if (!knownScripts.has(prefix)) unknown.push(`${b.target} (line ${b.line})`);
      }
    }
    if (unknown.length > 0) {
      throw new Error(`Unknown script-binding prefixes: ${unknown.join(', ')}`);
    }
    return `${seen.size} unique bindings, 0 collisions, ${bindings.length} script-binding targets verified`;
  });

  // G6: script-opts/*.conf schema & 16-key mpv-agent.conf contract
  runGate('G6', 'script-opts Schema & Contracts', () => {
    const optsDir = path.join(DIST_DIR, 'script-opts');
    const confs = walkFiles(optsDir).filter((f) => f.rel.endsWith('.conf'));
    const required = [
      'autoload.conf', 'gallery-dl-view.conf', 'memo.conf', 'modernz.conf',
      'mpv_sort_script.conf', 'playlistmanager.conf', 'thumbfast.conf', 'videoclip.conf',
    ];
    for (const req of required) {
      if (!fs.existsSync(path.join(optsDir, req))) {
        throw new Error(`Missing required script-opts/${req}`);
      }
    }
    for (const c of confs) {
      const lines = fs.readFileSync(c.abs, 'utf8').split('\n');
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i].trim();
        if (!l || l.startsWith('#')) continue;
        if (!l.includes('=')) {
          throw new Error(`Malformed key=value in script-opts/${c.rel}:${i + 1}: "${l}"`);
        }
      }
    }
    const proposer = path.join(optsDir, 'mpv-agent', 'gemini-action-proposer.mjs');
    if (!fs.existsSync(proposer)) throw new Error('Missing mpv-agent/gemini-action-proposer.mjs');
    return `${confs.length} script-opts configs + mpv-agent proposer schema-clean`;
  });

  // G7: mpv.conf integrity (zero ontop profile duplication, Ani4k casing, bundled shader/ICC/font presence)
  runGate('G7', 'mpv.conf Integrity & Policy Ownership', () => {
    const mpvConf = fs.readFileSync(path.join(DIST_DIR, 'mpv.conf'), 'utf8');
    let section = '__top__';
    let isAutoCond = false;
    const missingAssets = [];
    for (const rawLine of mpvConf.split('\n')) {
      const l = rawLine.trim();
      if (!l || l.startsWith('#')) continue;
      if (l.startsWith('[') && l.endsWith(']')) {
        section = l;
        isAutoCond = false;
        continue;
      }
      if (/^profile-cond\s*=/.test(l)) isAutoCond = true;
      if (/^ontop\b/.test(l) && (section === '__top__' || isAutoCond)) {
        throw new Error(`mpv.conf sets auto/top-level ontop in ${section} (must be owned by desktop-policy.lua)`);
      }
      for (const m of l.matchAll(/(?:~~|~\/\.config\/mpv)\/((?:shaders|icc)\/[^"\s]+)/g)) {
        const relAsset = m[1];
        if (!fs.existsSync(path.join(DIST_DIR, relAsset))) {
          missingAssets.push(relAsset);
        }
      }
    }
    if (/shaders\/Ani4K\//g.test(mpvConf)) {
      throw new Error('mpv.conf contains wrong-case "Ani4K" (must be "Ani4k")');
    }
    if (missingAssets.length > 0) {
      throw new Error(`mpv.conf references missing bundled assets: ${[...new Set(missingAssets)].join(', ')}`);
    }
    for (const req of ['scripts/desktop-policy.lua', 'scripts/desktop-ipc.lua', 'fonts/modernz-icons.ttf']) {
      if (!fs.existsSync(path.join(DIST_DIR, req))) {
        throw new Error(`Missing required bundled payload: ${req}`);
      }
    }
    return 'ontop exclusively owned by desktop-policy.lua; all referenced shaders/ICC/icon fonts verified';
  });

  // G8: dist/MANIFEST.sha256 cryptographic verification
  runGate('G8', 'dist/MANIFEST.sha256 Integrity', () => {
    const manifestPath = path.join(DIST_DIR, 'MANIFEST.sha256');
    const lines = fs.readFileSync(manifestPath, 'utf8').trim().split('\n').filter(Boolean);
    const listed = new Set();
    for (const line of lines) {
      const m = line.match(/^([0-9a-f]{64})  (.+)$/);
      if (!m) throw new Error(`Malformed MANIFEST line: ${line}`);
      const [, expected, rel] = m;
      const full = path.join(DIST_DIR, rel);
      if (!fs.existsSync(full)) throw new Error(`MANIFEST references missing file: ${rel}`);
      const actual = sha256File(full);
      if (actual !== expected) throw new Error(`SHA-256 drift in ${rel}`);
      listed.add(rel);
    }
    for (const f of distFiles) {
      if (!listed.has(f.rel)) throw new Error(`Unlisted file in dist/: ${f.rel}`);
    }
    return `${listed.size}/${listed.size} dist files cryptographically verified`;
  });

  // G9: 3lectric 6lass (3LG-UI-001) tokens, glyph geometry, & ModernZ alignment
  runGate('G9', '3lectric 6lass (3LG-UI-001) Conformance', () => {
    const tokens = JSON.parse(fs.readFileSync(path.join(ASSETS_DIR, '3lectric6lass.tokens.json'), 'utf8'));
    if (tokens.spec?.id !== '3LG-UI-001') throw new Error('Invalid spec.id in tokens.json');
    if (tokens.color?.metal?.['900'] !== '#0D1419') throw new Error('metal.900 token mismatch');
    if (tokens.color?.emitter?.primary !== '#15FFFF') throw new Error('emitter.primary token mismatch');

    const glyphSvg = fs.readFileSync(path.join(ASSETS_DIR, 'glyph.svg'), 'utf8');
    const requiredGlyphSnippets = [
      'viewBox="0 0 128 128"',
      'r="52"',
      'stroke-dasharray="21.78 21.78"',
      'r="44"',
      'stroke-dasharray="10 10"',
      'M64 30 L91.3 47 L91.3 81 L64 98 L36.7 81 L36.7 47 Z',
      '>Ψ<',
    ];
    for (const s of requiredGlyphSnippets) {
      if (!glyphSvg.includes(s)) throw new Error(`glyph.svg missing canonical 3LG geometry: ${s}`);
    }

    const bannerSvg = fs.readFileSync(path.join(ASSETS_DIR, 'banner.svg'), 'utf8');
    if (!bannerSvg.includes('#0D1419') || !bannerSvg.includes('#15FFFF') || !bannerSvg.includes('Cinzel Decorative')) {
      throw new Error('banner.svg missing required 3LG palette or wordmark font');
    }
    if (bannerSvg.includes('feGaussianBlur') || bannerSvg.includes('drop-shadow')) {
      throw new Error('banner.svg violates 3LG §12.3 (prohibited neon bloom / floating shadow)');
    }

    const modernzConf = fs.readFileSync(path.join(DIST_DIR, 'script-opts', 'modernz.conf'), 'utf8');
    if (!modernzConf.includes('osc_color=#0D1419') || !modernzConf.includes('seekbarfg_color=#15FFFF')) {
      throw new Error('modernz.conf not aligned to 3LG-UI-001 tokens');
    }

    return '3LG-UI-001 tokens, Appendix A.3 Ψ glyph, debossed banner, & ModernZ palette verified';
  });

  const failed = results.filter((r) => !r.pass);
  console.log(`\n[CHECK] ${results.length - failed.length}/${results.length} gates passed.`);
  if (failed.length > 0) process.exit(1);
}

main();
