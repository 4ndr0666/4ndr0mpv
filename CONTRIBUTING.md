# Contributing to 4ndr0MPV

## Requirements
- Node.js `>=18` (zero external npm dependencies)
- `lua` / `luac` (`5.4+`) and `mpv` (optional locally; enforced in CI)

## Workflow
1. Edit sources under `src/`, `kernel/`, `tools/`, or `vendor/` — never hand-edit generated files in `dist/`.
2. Run `npm run verify:all` before opening a PR.
3. Ensure zero uncommitted drift (`git diff --exit-code dist/ inventory.json README.md`) and sign your commits.
