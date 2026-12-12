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
