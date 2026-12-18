import { parseArgs } from "node:util";

export interface RawOptions {
  dir?: string;
  framework?: string;
  lang?: string;
  ui?: string;
  aiChat?: boolean;
  agents?: boolean;
  pm?: string;
  install?: boolean;
  git?: boolean;
  overwrite?: boolean;
  yes?: boolean;
  json?: boolean;
  dryRun?: boolean;
  verbose?: boolean;
  template?: string;
}

export type ParsedArgs =
  | { command: "help" }
  | { command: "version" }
  | { command: "list"; json: boolean }
  | { command: "mcp" }
  | { command: "create"; options: RawOptions };

export class UsageError extends Error {
  override name = "UsageError";
}

export function parseCliArgs(argv: string[]): ParsedArgs {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      allowNegative: true,
      strict: true,
      options: {
        framework: { type: "string", short: "f" },
        lang: { type: "string", short: "l" },
        ts: { type: "boolean" },
        js: { type: "boolean" },
        ui: { type: "string", short: "u" },
        "ai-chat": { type: "boolean" },
        agents: { type: "boolean" },
        pm: { type: "string" },
        install: { type: "boolean" },
        git: { type: "boolean" },
        overwrite: { type: "boolean" },
        yes: { type: "boolean", short: "y" },
        json: { type: "boolean" },
        "dry-run": { type: "boolean" },
        verbose: { type: "boolean" },
        template: { type: "string", short: "t" },
        help: { type: "boolean", short: "h" },
        version: { type: "boolean", short: "v" },
      },
    });
  } catch (error) {
    throw new UsageError((error as Error).message);
  }

  const { values, positionals } = parsed;
  if (values.help) return { command: "help" };
  if (values.version) return { command: "version" };

  const [first, ...rest] = positionals;
  if (first === "list") return { command: "list", json: Boolean(values.json) };
  if (first === "mcp") return { command: "mcp" };
  if (rest.length > 0) {
    throw new UsageError(`Unexpected extra arguments: ${rest.join(" ")}`);
  }
  if (values.ts && values.js) throw new UsageError("Pass only one of --ts / --js.");

  const lang = values.lang ?? (values.ts ? "ts" : values.js ? "js" : undefined);
  return {
    command: "create",
    options: {
      dir: first,
      framework: values.framework,
      lang,
      ui: values.ui,
      aiChat: values["ai-chat"],
      agents: values.agents,
      pm: values.pm,
      install: values.install,
      git: values.git,
      overwrite: values.overwrite,
      yes: values.yes,
      json: values.json,
      dryRun: values["dry-run"],
      verbose: values.verbose,
      template: values.template,
    },
  };
}

export const HELP = `Usage: create-balloon [dir] [options]
       create-balloon list [--json]
       create-balloon mcp

Scaffold a project with the framework's official generator, then add your UI
library and AI-agent files. Runs interactively in a terminal; with --yes,
--json, or no TTY it never prompts.

Options:
  -f, --framework <id>   next, react, vue, svelte, solid, preact, lit,
                         vanilla, sveltekit, astro, nuxt
  -l, --lang <ts|js>     Language (shorthand: --ts, --js). Default: ts
  -u, --ui <id>          none, tailwind, shadcn, mui, chakra, antd
      --ai-chat          Add a Vercel AI SDK chat starter (Next.js + TS)
      --no-agents        Skip AGENTS.md / CLAUDE.md
      --pm <name>        npm, pnpm, yarn, bun. Default: the one running this
      --no-install       Skip installing dependencies
      --no-git           Skip git init
      --overwrite        Empty the target directory if it is not empty
  -y, --yes              Use defaults for anything not given; never prompt
      --json             Print one JSON result to stdout (implies --yes);
                         generator output goes to stderr
      --dry-run          Print the plan without touching the disk
      --verbose          Stream generator output instead of a progress spinner
  -t, --template <name>  v4 template name (e.g. react-tw-ts), still accepted
  -h, --help             Show this help
  -v, --version          Show version

Commands:
  list [--json]          Show frameworks, UI libraries and compatibility
  mcp                    Run an MCP server (stdio) exposing list/scaffold tools

Examples:
  npm create balloon@latest
  npx create-balloon@latest my-app -f next -u shadcn --ai-chat --pm pnpm -y
  npx create-balloon@latest web -f react --js -u tailwind --no-install --json
`;
