# AGENTS.md: create-balloon

CLI (`npm create balloon`) that scaffolds web projects by running each
framework's official generator and then applying small "layers" (UI library,
AI chat starter, agent files). Read `docs/ARCHITECTURE.md` before larger changes.

## Commands

- `pnpm install`: install (pnpm only; do not add other lockfiles)
- `pnpm check`: typecheck + ESLint + Prettier check + Vitest. Must pass before you finish.
- `pnpm build && node index.js --help`: build to `dist/` and run the CLI
- `node index.js my-app -f react -u tailwind --dry-run`: see a plan without side effects
- `pnpm e2e -- --filter react-ts-tailwind`: real scaffold + install + build (network, slow).
  Run the cases your change touches; CI runs `--subset core`, the weekly job runs everything.
- `pnpm update-versions`: refresh pinned layer dependency versions in `src/versions.ts`

## Layout

- `src/registry.ts`: frameworks, UI libraries, valid combinations, v4 template aliases. Start here when adding a framework.
- `src/options.ts`: flag validation and defaults (pure). `src/plan.ts`: options → ordered steps (pure).
- `src/execute.ts`: the only module that runs steps. `src/create.ts`: shared by CLI and MCP.
- `src/layers/*`: one transform per file; must be idempotent and only touch the generated project.
- `src/mcp.ts`: MCP server. `src/cli.ts`: entry, human vs `--json` output.
- `test/*.test.ts`: unit tests (fixtures in temp dirs, no network). `scripts/e2e.mjs`: e2e matrix.

## Rules

- Never vendor a framework starter. If a generator lacks a needed flag, patch its output in a layer.
- Layer dependencies come from `VERSIONS` (`src/versions.ts`, generated). Never hand-edit versions there; add the package to `scripts/update-versions.mjs` and run it.
- In `--json` and MCP mode stdout is reserved for the result/protocol. Child output must go to stderr (`childOutput: "stderr"`).
- Every new option needs a flag, a prompt (only if it should be asked), an MCP input field, a `list --json` entry if it is user-visible, and tests.
- Adding a framework or UI combination: add an e2e case in `scripts/e2e.mjs` and run it.
- Keep `README.md` tables and `llms.txt` in sync with `src/registry.ts`.
