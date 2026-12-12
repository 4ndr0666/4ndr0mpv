'use strict';
// writeedits.js — Export active mpv vf/rotation/ab-loop edits as JSONL for ffmpeg processing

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

function extractCrop(crop, filterList, filterName) {
  filterList = filterList || [];
  filterName = filterName || "crop";
  var params = crop.params || {};
  var w = (params["@0"] !== undefined) ? params["@0"] : params.w;
  var h = (params["@1"] !== undefined) ? params["@1"] : params.h;
  var x = (params["@2"] !== undefined) ? params["@2"] : params.x;
  var y = (params["@3"] !== undefined) ? params["@3"] : params.y;
  filterList.push(filterName + "=x=" + x + ":y=" + y + ":w=" + w + ":h=" + h);
  return filterList;
}

function processRotation(filterList) {
  var deg = mp.get_property_native("video-rotate");
  if (deg === 90) filterList.push("transpose=clock");
  else if (deg === 180) filterList.push("hflip,vflip");
  else if (deg === 270) filterList.push("transpose=cclock");
  return filterList;
}

function processLoopTimes() {
  var start = mp.get_property_native("ab-loop-a");
  var end = mp.get_property_native("ab-loop-b");
  return {
    loopStart: (start && start !== "no") ? start : null,
    loopEnd: (end && end !== "no") ? end : null
  };
}

function buildFilterList() {
  var filters = mp.get_property_native("vf") || [];
  var filterList = [];
  filters.forEach(function(filter) {
    if (!filter || !filter.name) return;
    if (filter.name === "crop" || filter.name === "lavfi-crop") {
      extractCrop(filter, filterList, "crop");
    } else if (filter.name === "delogo") {
      extractCrop(filter, filterList, "delogo");
    } else if (filter.name === "hflip" || filter.name === "vflip") {
      filterList.push(filter.name);
    }
  });
  return processRotation(filterList);
}

function cleanup() {
  mp.unregister_event(cleanup);
  mp.set_property("ab-loop-a", "no");
  mp.set_property("ab-loop-b", "no");
  mp.set_property("vf", "");
  mp.set_property("video-rotate", 0);
}

function getOptions() {
  var opts = { filename: "~~/ffmpeg_edits/edits.jsonl" };
  mp.options.read_options(opts, "writeedits");
  return opts;
}

function writeEdits(filename) {
  var target = kExpandPath(filename || getOptions().filename);
  var path = mp.get_property("path");
  var filterList = buildFilterList();
  var loopTimes = processLoopTimes();

  if (filterList.length === 0 && loopTimes.loopStart === null && loopTimes.loopEnd === null) {
    var msg = "No filters, rotations, or loop times set, not writing";
    mp.osd_message(msg);
    mp.msg.info(msg);
    return;
  }

  var out = {
    path: path,
    filters: filterList,
    start: loopTimes.loopStart,
    end: loopTimes.loopEnd,
    newFilename: "write-edits.txt"
  };
  var line = JSON.stringify(out);
  var existing = kReadFileOptional(target);
  if (existing) line = existing.replace(/\n+$/, "") + "\n" + line;

  kWriteFile(target, line + "\n");
  mp.osd_message('Wrote edit data to "' + target + '"');
  mp.msg.info('Wrote "' + path + '" to "' + target + '"');
  mp.register_event("end-file", cleanup);
}

mp.add_key_binding(null, "write_edits", writeEdits);
mp.register_script_message("write_edits", writeEdits);
