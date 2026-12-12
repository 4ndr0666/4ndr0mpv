#!/usr/bin/env node
// tests/test-gemini-proposer.mjs — Self-contained loopback tests for gemini-action-proposer.mjs
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runProposer } from '../dist/script-opts/mpv-agent/gemini-action-proposer.mjs';

const ALLOWED_MPV_AGENT_KEYS = new Set([
  'enabled', 'backend', 'agent_access', 'mpv_access',
  'key_toggle', 'key_stop', 'key_copy', 'key_copy_transcript',
  'key_approve', 'key_deny', 'custom_command', 'timeout_sec',
  'max_actions', 'openai_model', 'openai_base_url', 'openai_api_key_env',
]);

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

await test('curated mpv-agent.conf keys conform strictly to 16-key upstream schema', () => {
  const curated = {
    enabled: 'yes',
    backend: 'custom-action',
    agent_access: 'restricted',
    mpv_access: 'guarded',
    custom_command: 'node /home/andro/.config/mpv/script-opts/mpv-agent/gemini-action-proposer.mjs',
    timeout_sec: '30',
    max_actions: '8',
    key_toggle: 'Ctrl+a',
    key_stop: 'Ctrl+2',
    key_copy: 'Ctrl+3',
    key_copy_transcript: 'Ctrl+4',
    key_approve: 'Ctrl+5',
    key_deny: 'Ctrl+ESC',
  };
  for (const k of Object.keys(curated)) {
    assert.ok(ALLOWED_MPV_AGENT_KEYS.has(k), `Disallowed mpv-agent.conf key: ${k}`);
  }
  assert.equal(curated.backend, 'custom-action');
  assert.equal(curated.key_toggle, 'Ctrl+a');
});

await test('fails closed when GEMINI_API_KEY is missing', async () => {
  const out = await runProposer(JSON.stringify({ request: 'pause', allowed_actions: ['set_property'] }), {});
  assert.equal(out.type, 'action_plan');
  assert.deepEqual(out.actions, []);
  assert.match(out.message, /Missing GEMINI_API_KEY/);
});

await test('fails closed on malformed stdin JSON', async () => {
  const out = await runProposer('{not-json', { GEMINI_API_KEY: 'dummy' });
  assert.equal(out.type, 'action_plan');
  assert.deepEqual(out.actions, []);
  assert.match(out.message, /Invalid JSON/);
});

await test('loopback Gemini mock returns valid action_plan, loads instructions.md, and filters disallowed actions', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'mpv-agent-test-'));
  const server = http.createServer((req, res) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      assert.equal(req.headers['x-goog-api-key'], 'test-secret-token');
      assert.ok(!req.url.includes('test-secret-token'), 'API key must not appear in URL');
      const parsed = JSON.parse(body);
      assert.match(parsed.systemInstruction.parts[0].text, /Prefer English subtitles/);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        candidates: [{
          content: {
            parts: [{
              text: JSON.stringify({
                type: 'action_plan',
                message: 'Switching to English subtitles.',
                actions: [
                  { type: 'set_property', property: 'sid', value: 2 },
                  { type: 'evil_action', payload: 'rm -rf /' },
                ],
              }),
            }],
          },
        }],
      }));
    });
  });

  try {
    await mkdir(join(scratch, 'mpv-agent'), { recursive: true });
    await writeFile(join(scratch, 'mpv-agent', 'instructions.md'), 'Prefer English subtitles.\n');
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    const out = await runProposer(
      JSON.stringify({
        request: 'english subs',
        context: { config_paths: [{ name: 'script-opts', path: scratch }] },
        allowed_actions: ['set_property', 'command', 'show_osd'],
        response_format: 'action_plan',
      }),
      {
        GEMINI_API_KEY: 'test-secret-token',
        MPV_AGENT_GEMINI_BASE_URL: `http://127.0.0.1:${port}/v1beta`,
      },
    );
    assert.equal(out.type, 'action_plan');
    assert.equal(out.message, 'Switching to English subtitles.');
    assert.deepEqual(out.actions, [{ type: 'set_property', property: 'sid', value: 2 }]);
  } finally {
    server.close();
    await rm(scratch, { recursive: true, force: true });
  }
});

console.log(`ALL ${passed} GEMINI PROPOSER TESTS PASSED`);
