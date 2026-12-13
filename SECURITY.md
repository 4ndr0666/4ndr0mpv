# Security Policy

## Supported Versions

Only the latest commit on `main` and the latest tagged release are supported.

## Scope

In-scope first-party components:
- `src/scripts/` (Lua and MuJS scripts) and `kernel/` modules
- `src/conf/script-opts/mpv-agent/gemini-action-proposer.mjs` (action validation, API key handling, command allowlist)
- `tools/` (`build.mjs`, `check.mjs`, `install.mjs`, `inventory.mjs`, `smoke.mjs`)
- `src/conf/` (`mpv.conf`, `input.conf`, `vapoursynth/vapoursynth.vpy`)

Out-of-scope upstream components:
- Vendored upstream scripts listed in [`vendor/UPSTREAM.json`](vendor/UPSTREAM.json) should also be reported to their respective upstream maintainers; please still notify us if a pinned version in `vendor/` requires a security bump.

## Reporting a Vulnerability

Do **not** open a public issue for security vulnerabilities.

Use GitHub's **Private Vulnerability Reporting** under the repository's **Security → Advisories → Report a vulnerability** tab. Include:
- Affected file(s) and commit SHA
- Minimal reproduction steps or proof-of-concept payload
- Expected vs. observed impact (e.g., command injection, path traversal, privilege escalation, credential leakage)

We aim to acknowledge reports within 72 hours and ship a verified fix with a regression test once confirmed.
