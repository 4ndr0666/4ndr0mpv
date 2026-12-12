#!/usr/bin/env node
// tests/test-js-scripts.mjs — Isolated Node VM smoke tests for compiled dist/scripts/*.js
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { REPO_ROOT } from '../tools/lib/fs-walk.mjs';

const DIST_SCRIPTS = path.join(REPO_ROOT, 'dist', 'scripts');
let passed = 0;

function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

function makeMpvJsContext(opts = {}) {
  const props = { ...(opts.props || {}) };
  const files = { ...(opts.files || {}) };
  const events = {};
  const messages = {};
  const bindings = {};
  const osd = [];

  const mp = {
    utils: {
      getenv: (k) => (opts.env && k in opts.env ? opts.env[k] : undefined),
      read_file: (p) => {
        if (!(p in files)) throw new Error(`cannot open file ${p}`);
        return files[p];
      },
      write_file: (uri, content) => {
        const clean = uri.replace(/^file:\/\//, '');
        files[clean] = content;
      },
    },
    options: {
      read_options: () => {},
    },
    msg: {
      info: () => {},
      warn: () => {},
    },
    get_property: (k) => props[k],
    get_property_native: (k) => props[k],
    set_property: (k, v) => { props[k] = v; },
    osd_message: (m) => { osd.push(m); },
    command_native: (arr) => {
      if (arr[0] === 'expand-path') return arr[1].replace(/^~~/, '/mock/mpv');
      return null;
    },
    register_event: (ev, fn) => { events[ev] = fn; },
    unregister_event: (fn) => {
      for (const k of Object.keys(events)) {
        if (events[k] === fn) delete events[k];
      }
    },
    register_script_message: (name, fn) => { messages[name] = fn; },
    add_key_binding: (key, name, fn) => { bindings[name] = { key, fn }; },
  };

  return { ctx: vm.createContext({ mp }), props, files, events, messages, bindings, osd };
}

test('store-shaders.js: snapshots on file-loaded and restores using POSIX colon separator', () => {
  const s = makeMpvJsContext({
    props: { 'glsl-shaders': '/shaders/a.glsl,/shaders/b.glsl' },
    env: { OS: 'Linux' },
  });
  vm.runInContext(fs.readFileSync(path.join(DIST_SCRIPTS, 'store-shaders.js'), 'utf8'), s.ctx);
  s.events['file-loaded']();
  s.props['glsl-shaders'] = '';
  s.bindings['store-shaders'].fn();
  assert.equal(s.props['glsl-shaders'], '/shaders/a.glsl:/shaders/b.glsl');
});

test('writeedits.js: exports crop + rotation + ab-loop as valid JSONL and registers end-file cleanup', () => {
  const s = makeMpvJsContext({
    props: {
      path: '/media/clip.mp4',
      'video-rotate': 90,
      'ab-loop-a': 12.5,
      'ab-loop-b': 24.0,
      vf: [{ name: 'crop', params: { '@0': 640, '@1': 360, '@2': 10, '@3': 20 } }],
    },
  });
  vm.runInContext(fs.readFileSync(path.join(DIST_SCRIPTS, 'writeedits.js'), 'utf8'), s.ctx);
  s.bindings.write_edits.fn();
  const written = s.files['/mock/mpv/ffmpeg_edits/edits.jsonl'];
  assert.ok(written, 'edits.jsonl was not written');
  const parsed = JSON.parse(written.trim());
  assert.equal(parsed.path, '/media/clip.mp4');
  assert.deepEqual(parsed.filters, ['crop=x=10:y=20:w=640:h=360', 'transpose=clock']);
  assert.equal(parsed.start, 12.5);
  assert.equal(parsed.end, 24.0);
  // Trigger end-file cleanup
  assert.ok(s.events['end-file'], 'end-file cleanup not registered');
  s.events['end-file']();
  assert.equal(s.props['video-rotate'], 0);
  assert.equal(s.props['ab-loop-a'], 'no');
});

console.log(`ALL ${passed} JS VM TESTS PASSED`);
