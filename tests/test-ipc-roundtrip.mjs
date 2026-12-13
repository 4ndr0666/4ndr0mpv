#!/usr/bin/env node
// tests/test-ipc-roundtrip.mjs — Tailored Unix-socket IPC round-trip test for 4ndr0MPV (desktop-ipc.lua)
// Replaces legacy 2024 LuaSocket TCP probes with zero-dep Unix domain socket verification:
//   1. Protocol loopback test (runs everywhere, verifies JSON IPC framing & 108-byte sun_path contract)
//   2. Live host mpv + desktop-ipc.lua round-trip (runs automatically when mpv is installed)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

function sendIpcCommand(sockPath, payload, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      client.destroy();
      reject(new Error(`IPC timeout after ${timeoutMs}ms on ${sockPath}`));
    }, timeoutMs);

    let buf = '';
    const client = net.createConnection(sockPath, () => {
      client.write(JSON.stringify(payload) + '\n');
    });

    client.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const nl = buf.indexOf('\n');
      if (nl !== -1) {
        clearTimeout(timer);
        const line = buf.slice(0, nl);
        client.end();
        try {
          resolve(JSON.parse(line));
        } catch (err) {
          reject(new Error(`Invalid JSON IPC response: ${line}`));
        }
      }
    });

    client.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function testProtocolLoopback() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), '4ndr0mpv-ipc-'));
  const sockPath = path.join(tmpDir, `mpv-${process.pid}.sock`);
  assert.ok(sockPath.length < 108, `Socket path exceeds Linux 108B sun_path limit: ${sockPath}`);

  const server = net.createServer((conn) => {
    let data = '';
    conn.on('data', (chunk) => {
      data += chunk.toString('utf8');
      if (data.includes('\n')) {
        const req = JSON.parse(data.trim());
        if (Array.isArray(req.command) && req.command[0] === 'get_property' && req.command[1] === 'mpv-version') {
          conn.write(JSON.stringify({ data: 'mpv-loopback-ok', request_id: req.request_id || 0, error: 'success' }) + '\n');
        } else {
          conn.write(JSON.stringify({ error: 'unsupported command' }) + '\n');
        }
      }
    });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(sockPath, resolve);
  });

  try {
    const resp = await sendIpcCommand(sockPath, { command: ['get_property', 'mpv-version'], request_id: 42 });
    assert.equal(resp.error, 'success');
    assert.equal(resp.data, 'mpv-loopback-ok');
    assert.equal(resp.request_id, 42);
    console.log('[PASS] ipc-protocol-loopback: Unix socket JSON-RPC framing verified');
  } finally {
    await new Promise((r) => server.close(r));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function testLiveMpvIpc() {
  const probe = spawnSync('mpv', ['--version'], { encoding: 'utf8' });
  if (probe.error && probe.error.code === 'ENOENT') {
    console.log('[SKIP] host-mpv-ipc-roundtrip: mpv not installed in this environment');
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), '4ndr0mpv-live-'));
  const child = spawn('mpv', [
    `--config-dir=${DIST_DIR}`,
    '--idle=yes',
    '--force-window=no',
    '--no-terminal',
    '--vo=null',
    '--ao=null',
    '--msg-level=all=warn',
  ], {
    env: { ...process.env, XDG_RUNTIME_DIR: tmpDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  const sockPath = path.join(tmpDir, `mpv-${child.pid}.sock`);
  try {
    const deadline = Date.now() + 6000;
    while (!fs.existsSync(sockPath) && Date.now() < deadline) {
      if (child.exitCode !== null) {
        throw new Error(`mpv exited early with code ${child.exitCode} before creating ${sockPath}`);
      }
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.ok(fs.existsSync(sockPath), `desktop-ipc.lua did not create ${sockPath}`);

    const resp = await sendIpcCommand(sockPath, { command: ['get_property', 'mpv-version'], request_id: 7 });
    assert.equal(resp.error, 'success');
    assert.equal(typeof resp.data, 'string');
    assert.ok(resp.data.length > 0, 'Expected non-empty mpv-version string');

    await sendIpcCommand(sockPath, { command: ['quit'], request_id: 8 }).catch(() => {});
    console.log(`[PASS] host-mpv-ipc-roundtrip: live desktop-ipc.lua socket responded (${resp.data})`);
  } finally {
    if (child.exitCode === null) child.kill('SIGTERM');
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

await testProtocolLoopback();
await testLiveMpvIpc();
