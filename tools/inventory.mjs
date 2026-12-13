#!/usr/bin/env node
// tools/inventory.mjs — Generate inventory.json, dist/getkeys/mpv, and sync README.md payload totals
import fs from 'node:fs';
import path from 'node:path';
import { REPO_ROOT, walkFiles, sha256File, writeFileAtomic } from './lib/fs-walk.mjs';

const DIST_DIR = path.join(REPO_ROOT, 'dist');
const INVENTORY_PATH = path.join(REPO_ROOT, 'inventory.json');
const README_PATH = path.join(REPO_ROOT, 'README.md');
const GETKEYS_OUT = path.join(DIST_DIR, 'getkeys', 'mpv');

const FIRST_PARTY_SCRIPTS = new Set([
  'scripts/easycrop.lua',
  'scripts/master_reset.lua',
  'scripts/nextfile.lua',
  'scripts/desktop-policy.lua',
  'scripts/desktop-ipc.lua',
  'scripts/store-shaders.js',
  'scripts/writeedits.js',
]);

function classify(rel) {
  if (FIRST_PARTY_SCRIPTS.has(rel)) return 'first-party-script';
  if (rel.startsWith('scripts/')) return 'vendored-upstream';
  if (rel.startsWith('shaders/')) return 'vendored-shader';
  if (rel.startsWith('fonts/')) return 'font-asset';
  if (rel.startsWith('icc/')) return 'icc-profile';
  if (rel.startsWith('vapoursynth/')) return 'vapoursynth-filter';
  if (rel.startsWith('script-opts/mpv-agent/')) return 'mpv-agent';
  if (rel.startsWith('script-opts/')) return 'script-opt';
  return 'core-config';
}

function buildGetkeysSheet() {
  const row = (key, desc) => `  ${key.padEnd(18)}  ${desc}`;
  return [
    '4NDR0MPV — Keybinds (input-default-bindings=no)',
    '========================================================================',
    '',
    '[PROFILES & PLAYBACK]',
    row('t-p-h / t-p-r', 'HQ shader profile / reverse playback'),
    row('t-p-p / t-p-n', 'Playdir profile / network profile'),
    row('W / F3', 'Cycle aspect (16:9,4:3,2.35,auto) / shuffle'),
    row('\\', 'Reset playback speed (1.0x)'),
    row('Ctrl++ / Ctrl+-', 'Audio delay +100ms / -100ms'),
    row('% / Ctrl+o', 'Console: seek % / load file or URL'),
    '',
    '[VIEW, ZOOM & FILTERS]',
    row('WHEEL_UP / DOWN', 'Zoom in / out (0.25 step)'),
    row('= / -', 'Rotate +90 / -90 deg'),
    row('Alt+Arrows', 'Pan video'),
    row('0 / Alt+0', 'Clear zoom+pan+rot / master reset all'),
    row('Alt+v / V', 'VapourSynth MVTools / MVTools yuv420p (4-buf)'),
    row('F10 / Shift+F10', 'Restore shader stack / snapshot current stack'),
    '',
    '[OSC, HISTORY & PLAYLIST]',
    row('i / Ctrl+p', 'Toggle ModernZ OSC / persistent progress bar'),
    row('h', 'Memo watch history menu'),
    row('Shift+ENTER / F1', 'Playlistmanager toggle / peek while held'),
    row('  (in playlist)', '1:sort  2:shuffle  BS:rm  F2:load  F4:save'),
    row('BS / Shift+BS', 'Nextfile: prev / next media (natural sort)'),
    '',
    '[SCRIPTS & MPV-AGENT]',
    row('Ctrl+a / Ctrl+2', 'mpv-agent panel / stop active request'),
    row('Ctrl+3 / Ctrl+4', 'mpv-agent: copy selection / copy transcript'),
    row('Ctrl+5 / Ctrl+ESC', 'mpv-agent: approve / deny action'),
    row('r / c', 'Easycrop toggle / Videoclip menu'),
    row('Ctrl+Shift+x / i', 'Export vf/rot/ab-loop edits / print vf chain'),
    row('x', 'Gallery-dl-view: download current image'),
    '',
  ].join('\n');
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    console.error('[FAIL] dist/ missing. Run `npm run build` first.');
    process.exit(1);
  }

  const distFiles = walkFiles(DIST_DIR).filter(
    (f) => f.rel !== 'MANIFEST.sha256' && f.rel !== 'memo-history.log' && !f.rel.startsWith('getkeys/')
  );

  const items = distFiles.map((f) => {
    const stat = fs.statSync(f.abs);
    return {
      path: f.rel,
      category: classify(f.rel),
      bytes: stat.size,
      sha256: sha256File(f.abs),
    };
  });

  const counts = {};
  for (const it of items) {
    counts[it.category] = (counts[it.category] || 0) + 1;
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  const upstream = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'vendor', 'UPSTREAM.json'), 'utf8'));

  const inventory = {
    name: pkg.name,
    version: pkg.version,
    designSystem: '3LG-UI-001 (3lectric 6lass v1.0)',
    totalFiles: items.length,
    totalBytes: items.reduce((acc, i) => acc + i.bytes, 0),
    counts,
    upstreamPackages: upstream.packages,
    files: items,
  };

  writeFileAtomic(INVENTORY_PATH, JSON.stringify(inventory, null, 2) + '\n', 0o644);
  writeFileAtomic(GETKEYS_OUT, buildGetkeysSheet(), 0o644);

  // Sync README.md auto-generated payload summary line if markers exist
  if (fs.existsSync(README_PATH)) {
    const readme = fs.readFileSync(README_PATH, 'utf8');
    const startTag = '<!-- INVENTORY:START -->';
    const endTag = '<!-- INVENTORY:END -->';
    const sIdx = readme.indexOf(startTag);
    const eIdx = readme.indexOf(endTag);
    if (sIdx !== -1 && eIdx !== -1 && eIdx > sIdx) {
      const block = `${startTag}\n_Total compiled payloads: **${items.length}** (${inventory.totalBytes.toLocaleString('en-US')} bytes) — verified by \`dist/MANIFEST.sha256\` and indexed in [\`inventory.json\`](inventory.json)._\n${endTag}`;
      const updated = readme.slice(0, sIdx) + block + readme.slice(eIdx + endTag.length);
      writeFileAtomic(README_PATH, updated, 0o644);
    }
  }

  console.log(`[INVENTORY] PASS — ${items.length} payloads indexed in inventory.json + dist/getkeys/mpv generated`);
}

main();
