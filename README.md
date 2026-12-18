# create-balloon 🎈

One CLI to start a modern web project: pick a framework, a UI library and
whether you want an AI chat starter. create-balloon runs the framework's
**official generator** (so you always get the current version), adds your UI
library on top, and writes `AGENTS.md` / `CLAUDE.md` so AI coding agents
understand the project from the first prompt.

```bash
npm create balloon@latest
# or: pnpm create balloon / yarn create balloon / bun create balloon
```

![create-balloon](https://github.com/HarshKumarraghav/balloon.js/assets/72187191/cc79fc02-beff-4639-984e-b657465f2d9f)

## What you can create

| Framework (`-f`)                          | Base generator                       | Lang   | UI (`-u`)                                                   |
| ----------------------------------------- | ------------------------------------ | ------ | ----------------------------------------------------------- |
| `next`                                    | create-next-app (App Router, `src/`) | ts, js | none, tailwind, shadcn\*, mui, chakra, antd · `--ai-chat`\* |
| `react`                                   | create-vite                          | ts, js | none, tailwind, shadcn\*, mui, chakra, antd                 |
| `vue` `svelte` `solid` `preact` `vanilla` | create-vite                          | ts, js | none, tailwind                                              |
| `lit`                                     | create-vite                          | ts, js | none                                                        |
| `sveltekit`                               | sv create                            | ts, js | none, tailwind                                              |
| `astro`                                   | create-astro                         | ts     | none                                                        |
| `nuxt`                                    | create-nuxt                          | ts     | none                                                        |

\* TypeScript only. Run `npx create-balloon@latest list` for the live matrix.

**Extras**

- `--ai-chat`: a streaming chat page (`/chat`) and route handler built on the
  [Vercel AI SDK](https://ai-sdk.dev) through AI Gateway. Set
  `AI_GATEWAY_API_KEY` in `.env.local` and run.
- **Agent files** (on by default): `AGENTS.md` with the stack, the real scripts
  and conventions for your framework + UI library, `CLAUDE.md` importing it,
  and `.mcp.json` with the shadcn MCP server for shadcn projects. If the
  framework already writes an `AGENTS.md` (Next.js, Astro), ours is merged in.

## Usage

```bash
npx create-balloon@latest [dir] [options]
```

| Option                                |                                                                                       |
| ------------------------------------- | ------------------------------------------------------------------------------------- |
| `-f, --framework <id>`                | See the table above                                                                   |
| `-l, --lang <ts\|js>`, `--ts`, `--js` | Default `ts`                                                                          |
| `-u, --ui <id>`                       | `none` `tailwind` `shadcn` `mui` `chakra` `antd` (default `tailwind` where supported) |
| `--ai-chat`                           | AI SDK chat starter (Next.js + TS)                                                    |
| `--no-agents`                         | Skip `AGENTS.md` / `CLAUDE.md`                                                        |
| `--pm <npm\|pnpm\|yarn\|bun>`         | Default: the package manager you ran it with                                          |
| `--no-install`, `--no-git`            | Skip install / `git init` + first commit                                              |
| `--overwrite`                         | Empty a non-empty target directory first                                              |
| `-y, --yes`                           | Never prompt; use defaults for anything not given                                     |
| `--json`                              | Print one JSON result on stdout (implies `--yes`)                                     |
| `--verbose`                           | Stream generator output instead of the progress spinner                               |
| `--dry-run`                           | Print the exact commands without running anything                                     |
| `-t, --template <name>`               | v4 template names (`react-tw-ts`, `next-app-cui-js`, …) still work                    |

Examples:

```bash
# Next.js + shadcn/ui + AI chat, with pnpm
npx create-balloon@latest my-app -f next -u shadcn --ai-chat --pm pnpm -y

# React (JS) + Material UI, don't install yet
npx create-balloon@latest web -f react --js -u mui --no-install -y

# See what would happen
npx create-balloon@latest my-app -f sveltekit -u tailwind --dry-run
```

## For AI agents and scripts

create-balloon is built to be driven by coding agents and CI:

- **Never blocks.** With `--yes`, `--json`, or no TTY it doesn't prompt. Missing
  or invalid input fails fast with a clear message and exit code `2`.
- **Machine-readable.** `--json` writes exactly one JSON document to stdout
  (`{ ok, path, options, steps, nextSteps }` or `{ ok: false, error }`); all
  generator output goes to stderr.
- **Discoverable.** `create-balloon list --json` describes every framework,
  UI library and valid combination.
- **Plannable.** `--dry-run` returns the exact commands that would run.
- **MCP server.** `create-balloon mcp` exposes `list_options` and
  `scaffold_project` over stdio:

  ```json
  {
    "mcpServers": {
      "create-balloon": { "command": "npx", "args": ["-y", "create-balloon@latest", "mcp"] }
    }
  }
  ```

  Claude Code: `claude mcp add create-balloon -- npx -y create-balloon@latest mcp`

Exit codes: `0` success, `1` a step failed, `2` invalid usage, `130` cancelled.

## Requirements

Node.js 20.19+ (some generators, such as Astro and Nuxt, need a newer Node 22 or 24).
Network access is needed: generators are downloaded at `@latest`.

## How it stays up to date

v4 shipped 44 copied templates that went stale. v5 never copies a framework
starter. Base projects come from the official generators, and create-balloon
only applies small layers on top. Layer dependency versions live in
`src/versions.ts`. A weekly CI job refreshes them and scaffolds, installs and
builds every combination. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Contributing

```bash
git clone https://github.com/HarshKumarraghav/balloon.js.git && cd balloon.js
pnpm install
pnpm check                         # typecheck, lint, format, unit tests
pnpm build && node index.js --help
pnpm e2e -- --filter react         # real scaffold + install + build
```

See [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md). Please
follow the [code of conduct](CODE_OF_CONDUCT.md).

## License

MIT
