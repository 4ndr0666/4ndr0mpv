#!/usr/bin/env node
// tools/inventory.mjs — Generate inventory.json, dist/getkeys/mpv, and update README.md inventory table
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
  if (rel.startsWith('vapoursynth/')) return 'vapoursynth-filter';
  if (rel.startsWith('script-opts/mpv-agent/')) return 'mpv-agent';
  if (rel.startsWith('script-opts/')) return 'script-opt';
  return 'core-config';
}

function buildGetkeysSheet() {
  return [
    '   _ __ ___  _ ____   __',
    '  | \'_ ` _ \\| \'_ \\ \\ / /',
    '  | | | | | | |_) \\ V /',
    '  |_| |_| |_| .__/ \\_/',
    '            |_|',
    '  mpv is the media player (4ndr0MPV / input-default-bindings=no).',
    '',
    '  t-p-h - Apply HQ shader/scaler profile',
    '  t-p-r - Apply reverse playback profile',
    '  t-p-p - Apply playdir profile',
    '  t-p-n - Apply network profile',
    '  W - Cycle video aspect ratio (16:9 / 4:3 / 2.35:1 / auto)',
    '  F3 - Toggle playlist shuffle',
    '  WHEEL_UP / WHEEL_DOWN - Zoom in / out (0.25 step)',
    '  = / - - Rotate video +90 / -90 degrees',
    '  Alt+Left / Right / Up / Down - Pan video',
    '  0 - Clear zoom, pan, and rotation',
    '  \\ - Reset playback speed to 1.0x',
    '  Ctrl++ / Ctrl+- - Audio delay +100ms / -100ms',
    '  Alt+0 - Master reset (EQ, hue, geometry, panscan, speed, crop, ab-loop)',
    '  % - Console: seek to absolute percent',
    '  Ctrl+o - Console: load file or URL (Tab completes paths)',
    '  Alt+v - Toggle VapourSynth MVTools interpolation (~~/vapoursynth/vapoursynth.vpy)',
    '  V - Toggle VapourSynth MVTools with yuv420p + 4 buffered/concurrent frames',
    '',
    '  Ctrl+a - Toggle mpv-agent prompt / panel (Gemini custom-action)',
    '  Ctrl+2 - mpv-agent: stop active request',
    '  Ctrl+3 / Ctrl+4 - mpv-agent: copy selection / copy transcript',
    '  Ctrl+5 / Ctrl+ESC - mpv-agent: approve / deny action',
    '',
    '  i - Toggle ModernZ OSC visibility',
    '  Ctrl+p - Toggle ModernZ persistent progress bar',
    '  h - Open Memo watch history menu',
    '  Shift+ENTER - Toggle Playlistmanager overlay',
    '  F1 - Peek at playlist while held',
    '  Playlistmanager open: 1 (sort), 2 (shuffle), BS (remove), F2 (load), F4 (save)',
    '  bs / Shift+bs - Nextfile: previous / next media file in directory (natural sort)',
    '',
    '  r - Easycrop: start/cancel interactive crop (Left-click 2 corners; r again uncrops)',
    '  c - Open Videoclip menu (s/e start/end, c/a clip, p prefs, ESC close)',
    '  Ctrl+Shift+x - Write active vf/rotation/ab-loop edits to ~~/ffmpeg_edits/edits.jsonl',
    '  Ctrl+Shift+i - Print active vf filter chain',
    '  F10 / Shift+F10 - Restore stored GLSL shader stack / re-snapshot current stack',
    '  x - Gallery-dl-view: download current gallery image (Thorium cookies)',
    '',
  ].join('\n');
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    console.error('[FAIL] dist/ missing. Run `npm run build` first.');
    process.exit(1);
  }

  const distFiles = walkFiles(DIST_DIR).filter(
    (f) => f.rel !== 'MANIFEST.sha256' && !f.rel.startsWith('getkeys/')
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

  // Sync README.md auto-generated inventory block if markers exist
  if (fs.existsSync(README_PATH)) {
    const readme = fs.readFileSync(README_PATH, 'utf8');
    const startTag = '<!-- INVENTORY:START -->';
    const endTag = '<!-- INVENTORY:END -->';
    const sIdx = readme.indexOf(startTag);
    const eIdx = readme.indexOf(endTag);
    if (sIdx !== -1 && eIdx !== -1 && eIdx > sIdx) {
      const rows = [
        '| Category | Count | Files |',
        '| :--- | :---: | :--- |',
      ];
      const byCat = new Map();
      for (const it of items) {
        if (!byCat.has(it.category)) byCat.set(it.category, []);
        byCat.get(it.category).push(it.path);
      }
      for (const [cat, list] of byCat.entries()) {
        const preview = list.length <= 5
          ? list.map((p) => `\`${p}\``).join(', ')
          : `${list.slice(0, 4).map((p) => `\`${p}\``).join(', ')} (+${list.length - 4} more)`;
        rows.push(`| \`${cat}\` | ${list.length} | ${preview} |`);
      }
      const block = `${startTag}\n${rows.join('\n')}\n\n_Total compiled payloads: **${items.length}** (${inventory.totalBytes.toLocaleString('en-US')} bytes) — verified by \`dist/MANIFEST.sha256\`._\n${endTag}`;
      const updated = readme.slice(0, sIdx) + block + readme.slice(eIdx + endTag.length);
      writeFileAtomic(README_PATH, updated, 0o644);
    }
  }

  console.log(`[INVENTORY] PASS — ${items.length} payloads indexed in inventory.json + dist/getkeys/mpv generated`);
}

main();
