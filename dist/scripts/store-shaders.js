'use strict';
// store-shaders.js — POSIX-safe shader stack snapshot & restore for mpv

// === BEGIN KERNEL: js/mpv_env ===
// kernel/js/mpv_env.js — POSIX/Windows path-list separator & safe mpv file helpers (MuJS ES5)

var K_SEP = (mp.utils.getenv("OS") === "Windows_NT") ? ";" : ":";

function kExpandPath(p) {
  return mp.command_native(["expand-path", p]);
}

function kReadFileOptional(absPath) {
  try {
    return mp.utils.read_file(absPath);
  } catch (e) {
    if (String(e.message || e).match(/cannot open file/i)) {
      return null;
    }
    throw e;
  }
}

function kWriteFile(absPath, content) {
  mp.utils.write_file("file://" + absPath, content);
}
// === END KERNEL: js/mpv_env ===

var stored_shaders = "";
var has_snapshot = false;

function snapshot_shaders(announce) {
  var current = mp.get_property("glsl-shaders") || "";
  if (current) {
    stored_shaders = current;
    has_snapshot = true;
    if (announce) {
      mp.osd_message("Stored shader stack", 2);
    }
  } else if (announce) {
    mp.osd_message("No active shaders to store", 2);
  }
}

function store_or_restore_shaders() {
  if (!has_snapshot) {
    snapshot_shaders(true);
    return;
  }
  mp.set_property("glsl-shaders", stored_shaders.replace(/,/g, K_SEP));
  mp.osd_message("Restored shader stack", 2);
}

mp.register_event("file-loaded", function() {
  if (!has_snapshot) {
    snapshot_shaders(false);
  }
});

mp.register_script_message("store-shaders", store_or_restore_shaders);
mp.register_script_message("store-shaders-reset", function() { snapshot_shaders(true); });
mp.add_key_binding("F10", "store-shaders", store_or_restore_shaders);
