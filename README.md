<p align="center">
  <img src="assets/banner.svg" alt="4NDR0MPV — Standalone Kernel-Compiled MPV Suite (3LG-UI-001)" width="100%" />
</p>

<p align="center">
  <a href="https://github.com/4ndr0666/4ndr0mpv/actions/workflows/ci.yml"><img src="https://github.com/4ndr0666/4ndr0mpv/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/4ndr0666/4ndr0mpv/actions/workflows/codeql.yml"><img src="https://github.com/4ndr0666/4ndr0mpv/actions/workflows/codeql.yml/badge.svg" alt="CodeQL" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/4ndr0666/4ndr0mpv?color=15FFFF&labelColor=0D1419" alt="License: MIT" /></a>
  <a href="https://github.com/4ndr0666/4ndr0mpv/releases"><img src="https://img.shields.io/github/v/release/4ndr0666/4ndr0mpv?color=15FFFF&labelColor=0D1419" alt="Release" /></a>
</p>

<p align="center">
  <code>3LG-UI-001</code> · <code>4ndr0neering-suckless</code> · <code>Zero-Dep Node ESM (&gt;=18)</code> · <code>Standalone dist/</code>
</p>

## Architecture

**4ndr0MPV** compiles first-party Lua/MuJS scripts (`src/scripts/`) against shared Suckless kernels (`kernel/`), canonical configs and bundled fonts/ICC profiles (`src/conf/`), and pinned vendored upstream scripts & GLSL shaders (`vendor/`) into a 100% self-contained `dist/` tree that deploys atomically to `~/.config/mpv`.

- **Zero runtime coupling:** `tools/build.mjs` inlines `-- @kernel` / `// @kernel` modules at build time so `mpv` executes flat standalone files with zero `require()` path fragility and zero Node runtime overhead (except `mpv-agent`'s optional proposer).
- **Zero external npm or runtime download dependencies:** Every tool in `tools/` uses pure Node.js ESM standard library (`node >=18` and `26.x`), and every shader, ICC profile, and active font referenced by `mpv.conf` / `modernz.conf` is bundled verbatim and cryptographically verified by `dist/MANIFEST.sha256`.
- **3lectric 6lass (`3LG-UI-001` v1.0) visual alignment:** Canonical design tokens (`assets/3lectric6lass.tokens.json`), Appendix A.3 `Ψ` glyph (`assets/glyph.svg`), debossed metal plate banner (`assets/banner.svg`), and 3LG-aligned ModernZ OSC palette (`#0D1419` root plate, `#111A20` panel interior, `#26343B` edge metal, `#C7D1D5` primary text, `#15FFFF` restrained active emitter).

### Repository Layout

```text
4ndr0MPV/
├── assets/         # 3LG-UI-001 tokens, canonical Ψ glyph.svg, debossed banner.svg
├── kernel/         # Shared Lua (guard, osd, fs) & MuJS (mpv_env) modules inlined at build
├── src/
│   ├── conf/       # Canonical mpv.conf, input.conf, script-opts/*, icc/*, fonts/*, vapoursynth/
│   └── scripts/    # 7 first-party hardened scripts composing kernel/ modules
├── vendor/
│   ├── scripts/    # 7 pinned upstream packages (ModernZ v0.3.3, thumbfast, memo, playlistmanager,
│   │               # mpv_sort_script v0.1.0, gallery-dl-view, videoclip) + UPSTREAM.json
│   └── shaders/    # 24 verbatim GLSL/.hook shaders referenced by canonical mpv.conf profiles
├── tools/          # Zero-dep ESM toolchain: build, check (G1–G9), smoke, inventory, install
├── tests/          # Isolated Lua VM, Node VM, Gemini loopback, & Unix-socket IPC round-trip tests
├── dist/           # Compiled standalone ~/.config/mpv output + MANIFEST.sha256 + getkeys/mpv
└── evidence/       # Timestamped JSON smoke receipts (evidence/smoke-latest.json)
```

## Quick Start

```bash
# 1. Build, run Gates 1–9, execute isolated Lua/JS/Gemini/IPC smoke proofs, & sync inventory
npm run verify:all

# 2. Preview deployment against ~/.config/mpv without mutating files
npm run install:dry-run

# 3. Deploy atomically (backs up existing files, prunes legacy residue, pre-heals mpv-agent.conf)
npm run install:mpv

# 4. Verify live installation against dist/MANIFEST.sha256
npm run install:check
```

### Environment Variables

| Variable | Default | Scope | Description |
| :--- | :--- | :--- | :--- |
| `MPV_CONFIG_DIR` | `~/.config/mpv` | `tools/install.mjs` | Overrides the target `mpv` config directory when `--config-dir` is not passed. |
| `GETKEYS_DIR` | `${XDG_DATA_HOME:-~/.local/share}/4ndr0666/getkeys` | `tools/install.mjs` | Overrides the destination directory for `dist/getkeys/mpv` when `--install-getkeys` is used without `--getkeys-dir`. |
| `XDG_DATA_HOME` | `~/.local/share` | `tools/install.mjs` | Base data directory used to resolve the default `GETKEYS_DIR` path. |
| `XDG_RUNTIME_DIR` | _(system runtime dir)_ | `desktop-ipc.lua`, `desktop-policy.lua` | Must be an absolute path; stores per-player IPC sockets (`mpv-<pid>.sock`) and per-player log files (`mpv-<pid>-<ts>.log`). |
| `GEMINI_API_KEY` | _(required for `mpv-agent`)_ | `gemini-action-proposer.mjs` | Google AI Studio / Gemini API key used by the `mpv-agent` custom-action proposer (free tier supported). |
| `MPV_AGENT_GEMINI_MODEL` | `gemini-2.5-flash` | `gemini-action-proposer.mjs` | Gemini model ID queried by `mpv-agent` when proposing guarded playback actions. |
| `MPV_AGENT_GEMINI_BASE_URL` | `https://generativelanguage.googleapis.com/v1beta` | `gemini-action-proposer.mjs` | Base HTTP/HTTPS API endpoint for the Gemini proposer. |
| `MPV_AGENT_GEMINI_TIMEOUT_MS` | `25000` | `gemini-action-proposer.mjs` | Positive integer request timeout in milliseconds for `mpv-agent` API calls. |
| `MPV_AGENT_MAX_ACTIONS` | `8` | `gemini-action-proposer.mjs` | Positive integer cap on the maximum number of actions returned per `mpv-agent` proposal. |

### Optional Installer Flags (`tools/install.mjs`)

| Flag | Default | Behavior |
| :--- | :--- | :--- |
| `--apply` | _(default mode)_ | Atomically backs up existing target files to `~/.config/mpv/.backups/4ndr0mpv-<timestamp>`, deploys all payloads listed in `dist/MANIFEST.sha256`, prunes legacy residue (`scripts/modernz`, `scripts/nextfile`, `scripts/modules.lua`, `vapoursynth/vapoursynth.vpy:4:4`), pre-heals `script-opts/mpv-agent.conf` to the strict 16-key schema, and runs `mpv-agent` `scripts/setup.js install` if `--repo-dir` is present. |
| `--dry-run` | `false` | Previews every install/update, legacy path removal, `mpv-agent.conf` key repair, and optional `getkeys` copy without modifying disk. |
| `--check` | `false` | Verifies every live file in `--config-dir` against `dist/MANIFEST.sha256`; exits non-zero on missing/drifted files, legacy residue, or disallowed `mpv-agent.conf` keys. |
| `--rollback <backup-dir>` | _(none)_ | Atomically restores all backed-up files from a previous `~/.config/mpv/.backups/4ndr0mpv-<timestamp>` snapshot. |
| `--config-dir <path>` | `$MPV_CONFIG_DIR` or `~/.config/mpv` | Targets a custom `mpv` configuration directory instead of `~/.config/mpv`. |
| `--repo-dir <path>` | `/home/git/clone/Jonny-GM/mpv-agent` | Path to a local `mpv-agent` checkout used when invoking `scripts/setup.js install`. |
| `--symlink` | `false` | Creates symlinks pointing into `dist/` instead of atomic file copies (live development mode). |
| `--install-getkeys` | `false` | Copies the generated `dist/getkeys/mpv` keybind cheat sheet into `--getkeys-dir`. |
| `--getkeys-dir <path>` | `$GETKEYS_DIR` or `${XDG_DATA_HOME:-~/.local/share}/4ndr0666/getkeys` | Custom destination directory for the `getkeys/mpv` reference sheet. |
| `--skip-agent-setup` | `false` | Skips running `mpv-agent`'s `scripts/setup.js install` while still deploying all `4ndr0mpv` payloads and healing `mpv-agent.conf`. |
| `-h`, `--help` | — | Prints the CLI usage summary and exits `0`. |

Common combinations:

```bash
# Deploy + install the nsxiv-style getkeys reference sheet
node tools/install.mjs --apply --install-getkeys

# Live-link dist/ into a staging config directory without touching mpv-agent setup
node tools/install.mjs --apply --symlink --skip-agent-setup --config-dir /tmp/mpv-test

# Roll back any deployment from its timestamped backup directory
node tools/install.mjs --rollback ~/.config/mpv/.backups/4ndr0mpv-<timestamp>
```

## Installed Scripts

### First-Party Scripts & Filters

| Script / Module | Runtime | Description |
| :--- | :---: | :--- |
| [`desktop-ipc.lua`](src/scripts/desktop-ipc.lua) | Lua | Assigns each desktop `mpv` instance an independent Unix IPC socket (`$XDG_RUNTIME_DIR/mpv-<pid>.sock`) without a background polling daemon. |
| [`desktop-policy.lua`](src/scripts/desktop-policy.lua) | Lua | Creates one per-player log file under `$XDG_RUNTIME_DIR` and acts as the single authoritative owner of automatic `ontop` window pinning. |
| [`easycrop.lua`](src/scripts/easycrop.lua) | Lua | Interactive two-click video cropper with ASS overlay guide (`r` to start/cancel/uncrop), compatible with `mpv 0.42+`, Wayland, and ModernZ. |
| [`master_reset.lua`](src/scripts/master_reset.lua) | Lua | One-key (`Alt+0`) purge resetting EQ (`contrast`/`brightness`/`gamma`/`saturation`/`hue`), zoom, pan, rotation, panscan, speed, `easycrop` filter, and A-B loop. |
| [`nextfile.lua`](src/scripts/nextfile.lua) | Lua | Zero-subprocess, natural-sorted directory media stepper (`bs` / `Shift+bs`) across images, audio, and video with optional wrap-around. |
| [`store-shaders.js`](src/scripts/store-shaders.js) | MuJS | POSIX-safe GLSL shader stack snapshot & restore (`F10` to restore/snapshot, `Shift+F10` to re-snapshot). |
| [`writeedits.js`](src/scripts/writeedits.js) | MuJS | Exports active `vf` crop filters, rotation (`transpose`/`hflip,vflip`), and A-B loop ranges as JSONL (`~~/ffmpeg_edits/edits.jsonl`) for `ffmpeg` post-processing. |
| [`gemini-action-proposer.mjs`](src/conf/script-opts/mpv-agent/gemini-action-proposer.mjs) | Node ESM | Guarded `mpv-agent` custom-action proposer calling the Gemini API to translate natural-language requests into bounded `mpv` command plans. |
| [`vapoursynth.vpy`](src/conf/vapoursynth/vapoursynth.vpy) | VapourSynth | MVTools motion-interpolation filter (`Alt+v` / `V`), compatible with VapourSynth `R55+` / `R65+`. |

### Vendored Upstream Scripts

Pinned in [`vendor/UPSTREAM.json`](vendor/UPSTREAM.json) and compiled cleanly into `dist/scripts/`:

| Package | Version / Ref | License | Description |
| :--- | :---: | :---: | :--- |
| [ModernZ](https://github.com/Samillion/ModernZ) (`scripts/modernz.lua`) | `v0.3.3` | `LGPL-2.1-or-later` | Modern flat OSC interface themed to `3LG-UI-001` (`script-opts/modernz.conf`), with `modernz-icons.ttf`, persistent progress bar, and thumbnail integration. |
| [thumbfast](https://github.com/po5/thumbfast) (`scripts/thumbfast.lua`) | `3b02f84d6f` | `MPL-2.0` | High-performance on-the-fly seekbar thumbnailer feeding ModernZ hover previews. |
| [memo](https://github.com/po5/memo) (`scripts/memo.lua`) | `main` | `MIT` | Persistent watch-history menu (`h` -> `memo-history`) writing to `~~/memo-history.log` (`script-opts/memo.conf`). |
| [mpv-playlistmanager](https://github.com/jonniek/mpv-playlistmanager) (`scripts/playlistmanager.lua`) | `2eb09e1e7a` | `Unlicense` | Interactive on-screen playlist overlay (`Shift+ENTER`, `F1` peek) with sorting, shuffling, removal, and `.m3u` save/load. |
| [mpv_sort_script](https://github.com/TheAMM/mpv_sort_script) (`scripts/mpv_sort_script.lua`) | `v0.1.0` | `MIT` | Flexible playlist sorting engine supporting natural filename, date, size, and random ordering. |
| [gallery-dl-view](https://github.com/noctuid/gallery-dl-view) (`scripts/gallery-dl-view/main.js`) | `master` | `GPL-3.0-or-later` | Stream and download remote image/video galleries via `gallery-dl` directly inside `mpv` (`x` to save current item). |
| [videoclip](https://github.com/Ajatt-Tools/videoclip) (`scripts/videoclip/main.lua`) | `ae77e54014` | `GPL-3.0-or-later` | Interactive video/audio clip exporter menu (`c`) for cutting segments with subtitles/audio to disk. |

<!-- INVENTORY:START -->
_Total compiled payloads: **70** (34,339,758 bytes) — verified by `dist/MANIFEST.sha256` and indexed in [`inventory.json`](inventory.json)._
<!-- INVENTORY:END -->

## Keybinds

`4ndr0MPV` sets `input-default-bindings=no` in `mpv.conf` to eliminate silent key collisions; every active shortcut is explicitly declared in [`dist/input.conf`](dist/input.conf) (plus `mpv-agent.conf` panel keys).

### Playback, Profiles & Navigation

| Key | Command | Action |
| :--- | :--- | :--- |
| `q` / `CLOSE_WIN` | `quit` | Quit `mpv` |
| `Q` | `quit-watch-later` | Quit and save watch-later position |
| `p` | `cycle pause` | Toggle pause |
| `v` | `cycle video` | Toggle video track |
| `T` | `cycle ontop` | Toggle always-on-top window pin |
| `W` | `cycle-values video-aspect-override "16:9" "4:3" "2.35:1" "-1"` | Cycle aspect ratio override |
| `l` | `ab-loop` | Set / clear A-B loop points |
| `L` | `cycle-values loop-file "inf" "no"` | Toggle single-file loop |
| `F3` | `cycle-values shuffle "yes" "no"` | Toggle playlist shuffle |
| `LEFT` / `RIGHT` | `seek -5` / `seek 5` | Seek backward / forward 5 seconds |
| `down` / `up` | `seek -60` / `seek 60` | Seek backward / forward 60 seconds |
| `[` / `]` | `multiply speed 0.9091` / `multiply speed 1.1` | Decrease / increase playback speed |
| `\` | `set speed 1.0` | Reset playback speed to `1.0x` |
| `.` / `,` | `frame-step` / `frame-back-step` | Step forward / backward one frame |
| `ctrl++` / `ctrl+-` | `add audio-delay 0.100` / `-0.100` | Shift audio sync `+100ms` / `-100ms` |
| `t-p-h` | `apply-profile HQ` | Activate `HQ` scaler/shader profile |
| `t-p-r` | `apply-profile reverse` | Activate `reverse` playback profile |
| `t-p-p` | `apply-profile playdir` | Activate `playdir` profile |
| `t-p-n` | `apply-profile network` | Activate `network` streaming profile |

### Geometry, Screenshots & Console

| Key | Command | Action |
| :--- | :--- | :--- |
| `WHEEL_UP` / `WHEEL_DOWN` | `add video-zoom 0.25` / `-0.25` | Zoom in / out (`0.25` step) |
| `=` / `-` | `add video-rotate 90` / `-90` | Rotate video `+90°` / `-90°` |
| `Alt+left` / `right` / `up` / `down` | `add video-pan-x/y ±0.05` | Pan video viewport |
| `0` | `set video-zoom 0; ...` | Clear zoom, pan, and rotation |
| `Alt+0` | `script-binding master_reset/master_clean` | Master reset (EQ, geometry, speed, crop, A-B loop) |
| `s` | `screenshot` | Save screenshot (with subtitles) |
| `Shift+s` | `screenshot each-frame` | Toggle per-frame screenshot capture |
| `Ctrl+s` | `screenshot window` | Save full window screenshot (with OSD) |
| `%` | `script-message-to console type "seek absolute-percent; keypress ESC" 6` | Console: jump to absolute percentage |
| `Ctrl+o` | `script-message-to console type "loadfile ''; keypress ESC" 11` | Console: open file or URL (Tab completes paths) |

### Scripts, Shaders, VapourSynth & `mpv-agent`

| Key | Command | Action |
| :--- | :--- | :--- |
| `i` | `script-binding modernz/visibility` | Cycle ModernZ OSC visibility |
| `Ctrl+p` | `script-binding modernz/progress-toggle` | Toggle ModernZ persistent progress bar |
| `Shift+ENTER` | `script-binding playlistmanager/showplaylist` | Toggle Playlistmanager overlay (`1` sort, `2` shuffle, `BS` remove, `F2` load, `F4` save) |
| `F1` | `script-binding playlistmanager/peek_at_playlist` | Peek at playlist while held |
| `<` / `>` | `playlist-prev` / `playlist-next` | Previous / next playlist entry |
| `bs` / `Shift+bs` | `script-binding nextfile/previousfile` / `nextfile` | Previous / next media file in directory (natural sort) |
| `h` | `script-binding memo-history` | Open Memo watch history menu |
| `r` | `script-binding easycrop/easy_crop` | Start/cancel interactive crop (Left-click 2 corners; `r` again uncrops) |
| `c` | `script-binding videoclip-menu-open` | Open Videoclip export menu (`s`/`e` bounds, `c`/`a` clip, `p` prefs, `ESC` close) |
| `Ctrl+Shift+x` | `script-binding writeedits/write_edits` | Write active `vf`/rotation/A-B loop edits to `~~/ffmpeg_edits/edits.jsonl` |
| `Ctrl+Shift+i` | `print-text "${vf}"` | Print active `vf` filter chain |
| `F10` / `Shift+F10` | `store-shaders` / `store-shaders-reset` | Restore stored GLSL shader stack / re-snapshot current stack |
| `Alt+v` | `vf toggle vapoursynth=~~/vapoursynth/vapoursynth.vpy` | Toggle VapourSynth MVTools interpolation |
| `V` | `vf toggle format=yuv420p,vapoursynth=~~/vapoursynth/vapoursynth.vpy:buffered-frames=4:concurrent-frames=4` | Toggle VapourSynth MVTools (`yuv420p`, 4 buffered/concurrent frames) |
| `Ctrl+a` | `script-binding mpv_agent/prompt` | Toggle `mpv-agent` prompt / panel |
| `Ctrl+2` | `mpv-agent` (`key_stop`) | Stop active `mpv-agent` request |
| `Ctrl+3` / `Ctrl+4` | `mpv-agent` (`key_copy` / `key_copy_transcript`) | Copy selection / full transcript |
| `Ctrl+5` / `Ctrl+ESC` | `mpv-agent` (`key_approve` / `key_deny`) | Approve / deny proposed `mpv-agent` action |

## Bundled Assets (Shaders, ICC Profiles, Fonts)

Every shader, ICC profile, and active font referenced by canonical `src/conf/mpv.conf` and `script-opts/modernz.conf` is bundled verbatim in the repository and deployed to `~/.config/mpv/` by `tools/install.mjs`:

| Directory | Bundled Payloads | Usage |
| :--- | :--- | :--- |
| `dist/shaders/` (`vendor/shaders/`) | 24 verbatim `.glsl` / `.hook` shaders (`Ani4k`, `Anime4K`, `ArtCNN`, `CfL_Prediction`, `igv`, `nnedi3`, `other`, `ravu`) | Exact shader set referenced by `src/conf/mpv.conf`; verified present at build time by Gate `G7` and pinned by `G8`. |
| `dist/icc/` (`src/conf/icc/`) | `DCI-P3-D65.icc`, `DCI-P3-DCI.icc`, `ITU-RBT709ReferenceDisplay.icc`, `ITU-R_BT2020(beta).icc` | Color-management profiles for explicit ICC profiles in `mpv.conf` (default playback uses `icc-profile-auto`). |
| `dist/fonts/` (`src/conf/fonts/`) | `modernz-icons.ttf`, `NotoSansCJK-Bold.ttc` | ModernZ `v0.3.3` vector icon font (`local icon_font = "modernz-icons"`) plus CJK OSD/subtitle font loaded via `osd-fonts-dir="~~/fonts/"`. |

> **Non-destructive installer guarantee:** `tools/install.mjs` only writes files listed in `dist/MANIFEST.sha256`, prunes the 4 legacy paths, and heals `script-opts/mpv-agent.conf`. Extra user-local files in `~/.config/mpv/` (`watch_later/`, `cache/`, `memo-history.log`, extra shaders) are never deleted.

## Configuration & Q&A

### Color Config

`mpv.conf` uses **ARGB** (`#AARRGGBB`, where `AA` is alpha from `00` transparent to `FF` opaque), whereas `script-opts/modernz.conf` uses 6-digit **RGB** hex (`#RRGGBB`).

**`3LG-UI-001` (3lectric 6lass) ModernZ Palette (`dist/script-opts/modernz.conf`):**

| Role | Hex | Key(s) in `modernz.conf` |
| :--- | :---: | :--- |
| Root Plate | `#0D1419` | `osc_color` |
| Panel Interior | `#111A20` | `thumbnail_box_color` |
| Seekbar Track | `#202B31` | `seekbarbg_color` |
| Edge Metal | `#26343B` | `thumbnail_box_outline` |
| Primary Text / Icons | `#C7D1D5` | `title_color`, `window_title_color`, `side_buttons_color`, `middle_buttons_color` |
| Secondary / Muted | `#8D9AA0` | `cache_info_color`, `chapter_title_color`, `held_element_color` |
| Active Emitter (Cyan) | `#15FFFF` | `seekbarfg_color`, `seek_handle_color`, `time_color`, `playpause_color`, `hover_effect_color` |
| Cache / Loop Accent | `#00666B` | `seekbar_cache_color`, `ab_loop_color` |
| Destructive / Close Hover | `#E32655` | `windowcontrols_close_hover` |

**`mpv.conf` ARGB Reference:**

| Color | ARGB String | Example Usage |
| :--- | :---: | :--- |
| Opaque White | `#FFFFFFFF` | `sub-color='#FFFFFFFF'` |
| Opaque Black | `#FF000000` | `sub-border-color='#FF000000'` |
| 50% Alpha Black | `#80000000` | `sub-back-color='#80000000'` |
| 3LG Active Cyan | `#FF15FFFF` | `osd-color='#FF15FFFF'` |
| Fully Transparent | `#00000000` | `background-color='#00000000'` |

You can also cycle or set subtitle colors live from `input.conf`:

```conf
# Cycle subtitle color at runtime (White -> 3LG Cyan -> Yellow)
Alt+c cycle-values sub-color "#FFFFFFFF" "#FF15FFFF" "#FFFFFF00"

# Set subtitle text + border color simultaneously
Alt+b set sub-color "#FFFFFFFF" ; set sub-border-color "#FF000000"
```

### How to Enable Context Menu

- **Linux / Wayland (built-in `select.lua` menu — recommended):** `mpv` ships with a built-in OSD menu (`select.lua`, enabled by default unless `load-select=no` is uncommented in `src/conf/mpv.conf`). ModernZ already maps right-clicking the playlist button to `script-binding select/menu`. Because `4ndr0MPV` sets `input-default-bindings=no`, bind right-click explicitly in `src/conf/input.conf` if you want a global right-click menu:

  ```conf
  MBTN_RIGHT script-binding select/menu
  ```

- **Native OS context menu (Windows / optional `mpv-menu-plugin`):** Uncomment `load-context-menu=yes` in `src/conf/mpv.conf` (line 361) or install [mpv-menu-plugin](https://github.com/tsl0922/mpv-menu-plugin) on Windows, then bind `MBTN_RIGHT` to the menu command in `src/conf/input.conf`.

## License

First-party configuration, kernels, scripts, and toolchain are licensed under the **MIT License** (`LICENSE`). Vendored upstream scripts under `vendor/scripts/` retain their respective upstream licenses listed in [`vendor/UPSTREAM.json`](vendor/UPSTREAM.json).
