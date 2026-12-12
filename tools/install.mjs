#!/usr/bin/env node
// tools/install.mjs — Atomic backup, deploy, pre-heal, check, & rollback for ~/.config/mpv
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  REPO_ROOT,
  walkFiles,
  sha256File,
  ensureDir,
  copyFileAtomic,
  writeFileAtomic,
} from './lib/fs-walk.mjs';

const DIST_DIR = path.join(REPO_ROOT, 'dist');

const LEGACY_PATHS = [
  'scripts/modernz',
  'scripts/nextfile',
  'scripts/modules.lua',
  'vapoursynth/vapoursynth.vpy:4:4',
];

const ALLOWED_MPV_AGENT_KEYS = new Set([
  'enabled', 'backend', 'agent_access', 'mpv_access',
  'key_toggle', 'key_stop', 'key_copy', 'key_copy_transcript',
  'key_approve', 'key_deny', 'custom_command', 'timeout_sec',
  'max_actions', 'openai_model', 'openai_base_url', 'openai_api_key_env',
]);

function parseArgs(argv) {
  const opts = {
    mode: 'apply',
    configDir: process.env.MPV_CONFIG_DIR || path.join(os.homedir(), '.config', 'mpv'),
    repoDir: '/home/git/clone/Jonny-GM/mpv-agent',
    rollbackDir: '',
    symlink: false,
    installGetkeys: false,
    skipAgentSetup: false,
    getkeysDir: process.env.GETKEYS_DIR || path.join(process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share'), '4ndr0666', 'getkeys'),
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--apply') opts.mode = 'apply';
    else if (a === '--dry-run') opts.mode = 'dry-run';
    else if (a === '--check') opts.mode = 'check';
    else if (a === '--rollback') { opts.mode = 'rollback'; opts.rollbackDir = argv[++i] || ''; }
    else if (a === '--config-dir') opts.configDir = argv[++i] || '';
    else if (a === '--repo-dir') opts.repoDir = argv[++i] || '';
    else if (a === '--symlink') opts.symlink = true;
    else if (a === '--install-getkeys') opts.installGetkeys = true;
    else if (a === '--skip-agent-setup') opts.skipAgentSetup = true;
    else if (a === '--getkeys-dir') opts.getkeysDir = argv[++i] || '';
    else if (a === '-h' || a === '--help') {
      console.log(
        'Usage: node tools/install.mjs [--apply|--dry-run|--check|--rollback <backup-dir>]\n' +
        '                              [--config-dir <path>] [--repo-dir <path>]\n' +
        '                              [--symlink] [--install-getkeys] [--skip-agent-setup]'
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${a}`);
    }
  }
  return opts;
}

function readManifest() {
  const mp = path.join(DIST_DIR, 'MANIFEST.sha256');
  if (!fs.existsSync(mp)) throw new Error('dist/MANIFEST.sha256 missing. Run `npm run build` first.');
  return fs.readFileSync(mp, 'utf8')
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^([0-9a-f]{64})  (.+)$/);
      if (!m) throw new Error(`Malformed MANIFEST line: ${line}`);
      return { sha: m[1], rel: m[2] };
    });
}

function preHealMpvAgentConf(configDir, dryRun) {
  const confPath = path.join(configDir, 'script-opts', 'mpv-agent.conf');
  const proposer = path.join(configDir, 'script-opts', 'mpv-agent', 'gemini-action-proposer.mjs');
  const desired = {
    enabled: 'yes',
    backend: 'custom-action',
    agent_access: 'restricted',
    mpv_access: 'guarded',
    custom_command: `node ${proposer}`,
    timeout_sec: '30',
    max_actions: '8',
    key_toggle: 'Ctrl+a',
    key_stop: 'Ctrl+2',
    key_copy: 'Ctrl+3',
    key_copy_transcript: 'Ctrl+4',
    key_approve: 'Ctrl+5',
    key_deny: 'Ctrl+ESC',
  };

  const existing = {};
  const removedKeys = [];
  if (fs.existsSync(confPath)) {
    const lines = fs.readFileSync(confPath, 'utf8').split('\n');
    for (const raw of lines) {
      const l = raw.trim();
      if (!l || l.startsWith('#') || !l.includes('=')) continue;
      const idx = l.indexOf('=');
      const k = l.slice(0, idx).trim();
      const v = l.slice(idx + 1).trim();
      if (ALLOWED_MPV_AGENT_KEYS.has(k)) {
        existing[k] = v;
      } else {
        removedKeys.push(k);
      }
    }
  }

  const merged = { ...existing, ...desired };
  const body = Object.entries(merged).map(([k, v]) => `${k}=${v}`).join('\n') + '\n';
  if (!dryRun) {
    writeFileAtomic(confPath, body, 0o644);
  }
  return { confPath, removedKeys };
}

function doCheck(opts, manifest) {
  let failures = 0;
  for (const item of manifest) {
    const target = path.join(opts.configDir, item.rel);
    if (!fs.existsSync(target)) {
      console.error(`[FAIL] Missing: ${item.rel}`);
      failures++;
      continue;
    }
    const actual = sha256File(target);
    if (actual !== item.sha) {
      console.error(`[FAIL] Drift: ${item.rel} (${actual.slice(0, 12)} != ${item.sha.slice(0, 12)})`);
      failures++;
    }
  }
  for (const leg of LEGACY_PATHS) {
    if (fs.existsSync(path.join(opts.configDir, leg))) {
      console.error(`[FAIL] Legacy residue present: ${leg}`);
      failures++;
    }
  }
  const agentConf = path.join(opts.configDir, 'script-opts', 'mpv-agent.conf');
  if (fs.existsSync(agentConf)) {
    const lines = fs.readFileSync(agentConf, 'utf8').split('\n');
    for (const raw of lines) {
      const l = raw.trim();
      if (!l || l.startsWith('#') || !l.includes('=')) continue;
      const k = l.slice(0, l.indexOf('=')).trim();
      if (!ALLOWED_MPV_AGENT_KEYS.has(k)) {
        console.error(`[FAIL] Disallowed key in script-opts/mpv-agent.conf: ${k}`);
        failures++;
      }
    }
  }
  if (failures > 0) {
    console.error(`[CHECK] FAILED with ${failures} issue(s).`);
    process.exit(1);
  }
  console.log(`[CHECK] PASS — all ${manifest.length} files verified clean with zero legacy residue.`);
}

function doRollback(opts) {
  if (!opts.rollbackDir || !fs.existsSync(opts.rollbackDir)) {
    throw new Error(`Rollback directory not found: ${opts.rollbackDir}`);
  }
  const files = walkFiles(opts.rollbackDir);
  let restored = 0;
  for (const f of files) {
    const dst = path.join(opts.configDir, f.rel);
    copyFileAtomic(f.abs, dst);
    restored++;
  }
  console.log(`[ROLLBACK] PASS — restored ${restored} file(s) from ${opts.rollbackDir}`);
}

function doApply(opts, manifest, dryRun) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.join(opts.configDir, '.backups', `4ndr0mpv-${stamp}`);
  let backedUp = 0;
  let deployed = 0;
  let cleaned = 0;

  if (!dryRun) ensureDir(opts.configDir);

  // 1. Clean legacy residue (backing up first)
  for (const leg of LEGACY_PATHS) {
    const full = path.join(opts.configDir, leg);
    if (fs.existsSync(full)) {
      if (dryRun) {
        console.log(`[DRY-RUN] remove legacy: ${leg}`);
      } else {
        const bDst = path.join(backupDir, leg);
        ensureDir(path.dirname(bDst));
        fs.cpSync(full, bDst, { recursive: true });
        fs.rmSync(full, { recursive: true, force: true });
      }
      cleaned++;
    }
  }

  // 2. Deploy all manifest payloads atomically (or symlink)
  for (const item of manifest) {
    const src = path.join(DIST_DIR, item.rel);
    const dst = path.join(opts.configDir, item.rel);
    const exists = fs.existsSync(dst);
    const unchanged = exists && !fs.lstatSync(dst).isSymbolicLink() && sha256File(dst) === item.sha;

    if (unchanged && !opts.symlink) continue;

    if (dryRun) {
      console.log(`[DRY-RUN] ${exists ? 'update' : 'install'}: ${item.rel}`);
      deployed++;
      continue;
    }

    if (exists) {
      if (!fs.lstatSync(dst).isSymbolicLink()) {
        copyFileAtomic(dst, path.join(backupDir, item.rel));
        backedUp++;
      } else {
        fs.unlinkSync(dst);
      }
    }

    ensureDir(path.dirname(dst));
    if (opts.symlink) {
      fs.symlinkSync(src, dst);
    } else {
      copyFileAtomic(src, dst);
    }
    deployed++;
  }

  // 3. Pre-heal mpv-agent.conf (strict 16-key schema)
  const heal = preHealMpvAgentConf(opts.configDir, dryRun);
  if (heal.removedKeys.length > 0) {
    console.log(`[${dryRun ? 'DRY-RUN' : 'HEAL'}] Pruned deprecated mpv-agent.conf keys: ${heal.removedKeys.join(', ')}`);
  }

  // 4. Optionally install getkeys/mpv sheet
  if (opts.installGetkeys) {
    const gkSrc = path.join(DIST_DIR, 'getkeys', 'mpv');
    const gkDst = path.join(opts.getkeysDir, 'mpv');
    if (fs.existsSync(gkSrc)) {
      if (dryRun) {
        console.log(`[DRY-RUN] install getkeys sheet -> ${gkDst}`);
      } else {
        copyFileAtomic(gkSrc, gkDst, 0o644);
        console.log(`[OK] Installed getkeys sheet -> ${gkDst}`);
      }
    }
  }

  // 5. Run mpv-agent setup.js install/doctor on host if present and not skipped
  const setupJs = path.join(opts.repoDir, 'scripts', 'setup.js');
  if (!dryRun && !opts.skipAgentSetup && fs.existsSync(setupJs)) {
    const res = spawnSync(process.execPath, [setupJs, 'install', '--config-dir', opts.configDir], {
      stdio: 'inherit',
    });
    if (res.status !== 0) {
      throw new Error(`mpv-agent setup.js install failed with exit code ${res.status}`);
    }
  }

  const label = dryRun ? 'DRY-RUN' : 'APPLY';
  console.log(
    `[${label}] PASS — deployed=${deployed}, unchanged=${manifest.length - deployed}, ` +
    `legacyCleaned=${cleaned}, backedUp=${backedUp}` +
    (!dryRun && (backedUp > 0 || cleaned > 0) ? ` (backup: ${backupDir})` : '')
  );
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.mode === 'rollback') {
    doRollback(opts);
    return;
  }
  const manifest = readManifest();
  if (opts.mode === 'check') {
    doCheck(opts, manifest);
  } else {
    doApply(opts, manifest, opts.mode === 'dry-run');
  }
}

main();
