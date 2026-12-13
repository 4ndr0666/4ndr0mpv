#!/usr/bin/env node
// tools/smoke.mjs — Execute isolated Lua VM, JS VM, Gemini loopback, Unix IPC, & optional host mpv smoke tests
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { REPO_ROOT, writeFileAtomic } from './lib/fs-walk.mjs';

const DIST_DIR = path.join(REPO_ROOT, 'dist');
const EVIDENCE_FILE = path.join(REPO_ROOT, 'evidence', 'smoke-latest.json');

function runSuite(id, cmd, args, optional = false) {
  const start = Date.now();
  const res = spawnSync(cmd, args, { cwd: REPO_ROOT, encoding: 'utf8', timeout: 15000 });
  const durationMs = Date.now() - start;

  if (res.error && res.error.code === 'ENOENT' && optional) {
    console.log(`[SKIP] ${id} (${cmd} not installed in this environment)`);
    return { id, status: 'SKIPPED', durationMs, detail: `${cmd} not available` };
  }
  const ok = !res.error && res.status === 0;
  const output = ((res.stdout || '') + (res.stderr || '')).trim();
  if (ok) {
    console.log(`[PASS] ${id} (${durationMs}ms)`);
  } else {
    console.error(`[FAIL] ${id} (${durationMs}ms)\n${output}`);
  }
  return {
    id,
    status: ok ? 'PASS' : 'FAIL',
    exitCode: res.status,
    durationMs,
    lines: output.split('\n').filter(Boolean),
  };
}

function main() {
  if (!fs.existsSync(DIST_DIR)) {
    console.error('[FAIL] dist/ missing. Run `npm run build` first.');
    process.exit(1);
  }

  const suites = [
    runSuite('lua-vm', 'lua', [path.join(REPO_ROOT, 'tests', 'test-lua-scripts.lua'), DIST_DIR], false),
    runSuite('js-vm', process.execPath, [path.join(REPO_ROOT, 'tests', 'test-js-scripts.mjs')], false),
    runSuite('gemini-proposer-loopback', process.execPath, [path.join(REPO_ROOT, 'tests', 'test-gemini-proposer.mjs')], false),
    runSuite('ipc-socket-roundtrip', process.execPath, [path.join(REPO_ROOT, 'tests', 'test-ipc-roundtrip.mjs')], false),
    runSuite('host-mpv-idle-boot', 'mpv', [
      `--config-dir=${DIST_DIR}`,
      `--script-opts-append=memo-history_path=${path.join(os.tmpdir(), '4ndr0mpv-smoke-memo.log')}`,
      '--idle=no',
      '--keep-open=no',
      '--force-window=no',
      '--no-terminal',
      '--vo=null',
      '--ao=null',
      '--msg-level=all=warn',
      'av://lavfi:color=c=black:s=16x16:d=0.1',
    ], true),
  ];

  const failed = suites.filter((s) => s.status === 'FAIL');
  const receipt = {
    schema: '4ndr0mpv.smoke-receipt.v1',
    timestamp: new Date().toISOString(),
    nodeVersion: process.version,
    overall: failed.length === 0 ? 'PASS' : 'FAIL',
    suites,
  };

  writeFileAtomic(EVIDENCE_FILE, JSON.stringify(receipt, null, 2) + '\n', 0o644);
  console.log(`\n[SMOKE] ${receipt.overall} — evidence written to evidence/smoke-latest.json`);
  if (failed.length > 0) process.exit(1);
}

main();
