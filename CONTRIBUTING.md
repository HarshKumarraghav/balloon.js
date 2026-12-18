# Contributing

Thanks for helping! The short version:

1. `pnpm install`
2. Make your change. Add or update tests in `test/`.
3. `pnpm check` (typecheck, lint, format, unit tests) must pass.
4. If you touched a generator command or a layer, run the matching e2e case(s):
   `pnpm e2e -- --filter <case-name>` (see `scripts/e2e.mjs` for case names).
5. Open a PR describing what changed and how you verified it.

## Adding a framework

1. Add it to `FRAMEWORKS` in `src/registry.ts` (family, languages, UI support).
2. If it isn't a create-vite template, add its generator command in `src/plan.ts`.
   It must run with no TTY and never prompt (test it with `</dev/null`).
3. Add conventions for it to `FRAMEWORK_NOTES` in `src/layers/agents.ts`.
4. Add an e2e case, plus rows in `README.md` and `llms.txt`.

## Adding a UI library

Describe it once in `src/layers/ui-libraries.ts` (deps, provider, demo), add
its packages to `scripts/update-versions.mjs`, run `pnpm update-versions`, and
add e2e cases for each framework it supports.

## Releasing

Bump `version` in `package.json`, update `CHANGELOG.md`, merge, then push a
matching tag. The release workflow publishes to npm with provenance:

- `v5.1.0` publishes under `latest`.
- `v5.1.0-beta.0` publishes under `beta` (`-rc.1` → `rc`, `-next.0` → `next`) and is
  marked as a pre-release on GitHub. `latest` does not move.

The tag must equal `v` + `package.json` version, or the workflow stops before publishing.
