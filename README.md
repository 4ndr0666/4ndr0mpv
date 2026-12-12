<p align="center">
  <img src="assets/banner.svg" alt="4NDR0MPV — Standalone Kernel-Compiled MPV Suite (3LG-UI-001)" width="100%" />
</p>

<p align="center">
  <code>3LG-UI-001</code> · <code>4ndr0neering-suckless</code> · <code>Zero-Dep Node ESM (&gt;=18)</code> · <code>Standalone dist/</code>
</p>

## Architecture

**4ndr0MPV** compiles first-party Lua/MuJS scripts (`src/scripts/`) against shared Suckless kernels (`kernel/`), audited configs (`src/conf/`), and pinned vendored upstream packages (`vendor/`) into a 100% self-contained `dist/` tree that deploys atomically to `~/.config/mpv`.

- **Zero runtime coupling:** `tools/build.mjs` inlines `-- @kernel` / `// @kernel` modules at build time so `mpv` executes flat standalone files with zero `require()` path fragility and zero Node runtime overhead (except `mpv-agent`'s optional proposer).
- **Zero external npm dependencies:** Every tool in `tools/` uses pure Node.js ESM standard library (`node >=18` and `26.x`).
- **3lectric 6lass (`3LG-UI-001` v1.0) visual alignment:** Canonical design tokens (`assets/3lectric6lass.tokens.json`), Appendix A.3 `Ψ` glyph (`assets/glyph.svg`), debossed metal plate banner (`assets/banner.svg`), and 3LG-aligned ModernZ OSC palette (`#0D1419` root plate, `#111A20` panel interior, `#26343B` edge metal, `#C7D1D5` primary text, `#15FFFF` restrained active emitter).

### Repository Layout

```text
4ndr0MPV/
├── assets/         # 3LG-UI-001 tokens, canonical Ψ glyph.svg, debossed banner.svg
├── kernel/         # Shared Lua (guard, osd, fs) & MuJS (mpv_env) modules inlined at build
├── src/
│   ├── conf/       # mpv.conf, input.conf, script-opts/*, vapoursynth/vapoursynth.vpy
│   └── scripts/    # 7 first-party hardened scripts composing kernel/ modules
├── vendor/         # 6 pinned upstream packages (ModernZ v0.3.3, thumbfast, playlistmanager,
│                   # mpv_sort_script v0.1.0, gallery-dl-view, videoclip) + UPSTREAM.json
├── tools/          # Zero-dep ESM toolchain: build, check (G1–G9), smoke, inventory, install
├── tests/          # Isolated Lua 5.4 VM, Node VM, & Gemini loopback harnesses
├── dist/           # Compiled standalone ~/.config/mpv output + MANIFEST.sha256 + getkeys/mpv
└── evidence/       # Timestamped JSON smoke receipts (evidence/smoke-latest.json)
```

## Quick Start

```bash
# 1. Build, run Gates 1–9, execute isolated Lua/JS/Gemini smoke proofs, & sync inventory
npm run verify:all

# 2. Preview deployment against ~/.config/mpv without mutating files
npm run install:dry-run

# 3. Deploy atomically (backs up existing files, prunes legacy residue, pre-heals mpv-agent.conf)
npm run install:mpv

# 4. Verify live installation against dist/MANIFEST.sha256
npm run install:check
```

Optional installer flags:

```bash
# Install the nsxiv-style getkeys reference sheet to ~/.local/share/4ndr0666/getkeys/mpv
node tools/install.mjs --apply --install-getkeys

# Roll back any deployment from its timestamped backup directory
node tools/install.mjs --rollback ~/.config/mpv/.backups/4ndr0mpv-<timestamp>
```

## Verification Gates (G1–G9)

| Gate | Scope | Enforcement |
| :---: | :--- | :--- |
| **G1** | Line-ending & encoding hygiene | Fail on any CRLF (`0x0D`) byte in `dist/` |
| **G2** | Lua syntax | `luac -p` across every `.lua` file in `dist/` |
| **G3** | JavaScript / ESM syntax | `node --check` across every `.js` / `.mjs` file in `dist/` |
| **G4** | VapourSynth filter | `python3 -m py_compile` + rejects deprecated `core.get_core()` |
| **G5** | `input.conf` integrity | Case-aware duplicate key collision check + `script-binding` target check |
| **G6** | `script-opts/*.conf` contracts | Validates required configs, `key=value` syntax, & `mpv-agent` proposer |
| **G7** | `mpv.conf` policy ownership | Enforces `ontop` exclusivity in `desktop-policy.lua` & `Ani4k` casing |
| **G8** | Cryptographic integrity | Verifies every file in `dist/` against `dist/MANIFEST.sha256` |
| **G9** | 3lectric 6lass conformance | Verifies `3LG-UI-001` tokens, Appendix A.3 `Ψ` SVG geometry, & ModernZ palette |

## Compiled Inventory

<!-- INVENTORY:START -->
| Category | Count | Files |
| :--- | :---: | :--- |
| `core-config` | 2 | `input.conf`, `mpv.conf` |
| `script-opt` | 7 | `script-opts/autoload.conf`, `script-opts/gallery-dl-view.conf`, `script-opts/modernz.conf`, `script-opts/mpv_sort_script.conf` (+3 more) |
| `mpv-agent` | 2 | `script-opts/mpv-agent/gemini-action-proposer.mjs`, `script-opts/mpv-agent/instructions.md` |
| `first-party-script` | 7 | `scripts/desktop-ipc.lua`, `scripts/desktop-policy.lua`, `scripts/easycrop.lua`, `scripts/master_reset.lua` (+3 more) |
| `vendored-upstream` | 19 | `scripts/gallery-dl-view/main.js`, `scripts/modernz.lua`, `scripts/mpv_sort_script.lua`, `scripts/playlistmanager.lua` (+15 more) |
| `vapoursynth-filter` | 1 | `vapoursynth/vapoursynth.vpy` |

_Total compiled payloads: **38** (656,423 bytes) — verified by `dist/MANIFEST.sha256`._
<!-- INVENTORY:END -->

## License

First-party configuration, kernels, scripts, and toolchain are licensed under the **MIT License** (`LICENSE`). Vendored upstream scripts under `vendor/scripts/` retain their respective upstream licenses listed in `vendor/UPSTREAM.json`.
