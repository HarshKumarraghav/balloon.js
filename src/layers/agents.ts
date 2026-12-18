import path from "node:path";
import { exists, readJson, readText, writeJson, writeText } from "../fs-utils.js";
import { runScript } from "../pm.js";
import type { FrameworkId, UiId } from "../registry.js";
import type { LayerContext } from "./index.js";

const BEGIN = "<!-- BEGIN:create-balloon -->";
const END = "<!-- END:create-balloon -->";

const FRAMEWORK_NOTES: Record<FrameworkId, string[]> = {
  next: [
    'App Router lives in `src/app/`; Server Components are the default. Add `"use client"` only to components that need state, effects or browser APIs.',
    "Import from `src/` with the `@/` alias (e.g. `@/components/demo`).",
    "Route handlers go in `src/app/**/route.ts`; prefer Server Actions or route handlers over client-side fetching of secrets.",
  ],
  react: [
    "Single-page app built with Vite; entry is `src/main`, root component `src/App`.",
    "Environment variables exposed to the client must be prefixed with `VITE_` and are public.",
  ],
  vue: ["Vite + Vue 3 single-file components; use the Composition API with `<script setup>`."],
  svelte: ["Vite + Svelte 5 (no router); use runes (`$state`, `$derived`, `$props`)."],
  solid: ["Vite + SolidJS; components run once, use signals (`createSignal`) for reactivity."],
  preact: ["Vite + Preact; React-compatible API, use hooks from `preact/hooks`."],
  lit: ["Vite + Lit web components; styles are scoped to each component's shadow DOM."],
  vanilla: ["Vite with no framework; entry is `src/main`."],
  sveltekit: [
    "Routes live in `src/routes/` (`+page.svelte`, `+page.server.ts`, `+server.ts`).",
    "Svelte 5: use runes (`$state`, `$derived`, `$props`).",
  ],
  astro: [
    "Pages live in `src/pages/`; ship zero JS by default and hydrate islands with `client:*` directives.",
  ],
  nuxt: [
    "Pages and components are auto-imported from `app/`; server routes live in `server/api/`.",
  ],
};

const UI_NOTES: Record<UiId, string[]> = {
  none: [],
  tailwind: [
    'Styling: Tailwind CSS v4, configured in CSS (`@import "tailwindcss"`; theme via `@theme`). There is no `tailwind.config.js`.',
  ],
  shadcn: [
    "UI: shadcn/ui on Tailwind CSS v4. Components live in `components/ui/` and are owned by this repo; add new ones with `npx shadcn@latest add <name>` instead of hand-writing them.",
    "Use the `cn()` helper from `@/lib/utils` to merge class names.",
  ],
  mui: [
    "UI: Material UI with Emotion. Style with the `sx` prop or `styled()`; theme is created with `createTheme`.",
  ],
  chakra: [
    "UI: Chakra UI v3 (`ChakraProvider value={defaultSystem}`). Use style props and semantic tokens like `fg.muted`.",
  ],
  antd: ["UI: Ant Design. Prefer antd components and `ConfigProvider` theming over custom CSS."],
};

/**
 * AGENTS.md (read by Codex, Cursor, Copilot, Gemini CLI, …) plus a CLAUDE.md
 * that imports it. If the framework generator already wrote an AGENTS.md
 * (Next.js, Astro), our section is merged in between markers.
 */
export function agentsLayer(ctx: LayerContext): void {
  const { root } = ctx;
  const section = renderSection(ctx);

  const agentsFile = path.join(root, "AGENTS.md");
  if (exists(agentsFile)) {
    const current = readText(agentsFile);
    const start = current.indexOf(BEGIN);
    const end = current.indexOf(END);
    const next =
      start !== -1 && end > start
        ? current.slice(0, start) + section + current.slice(end + END.length)
        : `${section}\n\n${current.trimStart()}`;
    writeText(agentsFile, next.trimEnd() + "\n");
  } else {
    writeText(agentsFile, section + "\n");
  }

  const claudeFile = path.join(root, "CLAUDE.md");
  if (!exists(claudeFile)) {
    writeText(claudeFile, "@AGENTS.md\n");
  } else if (!readText(claudeFile).includes("@AGENTS.md")) {
    writeText(claudeFile, readText(claudeFile).trimEnd() + "\n\n@AGENTS.md\n");
  }

  if (ctx.options.ui === "shadcn") {
    const mcpFile = path.join(root, ".mcp.json");
    const config = exists(mcpFile)
      ? readJson<{ mcpServers?: Record<string, unknown> }>(mcpFile)
      : {};
    config.mcpServers = {
      ...config.mcpServers,
      shadcn: { command: "npx", args: ["shadcn@latest", "mcp"] },
    };
    writeJson(mcpFile, config);
  }
}

export function renderSection(ctx: LayerContext): string {
  const { options, framework, root } = ctx;
  const pm = options.pm;
  const scripts = exists(path.join(root, "package.json"))
    ? (readJson<{ scripts?: Record<string, string> }>(path.join(root, "package.json")).scripts ??
      {})
    : {};

  const stack = [
    `- Framework: ${framework.label} (${framework.hint})`,
    `- Language: ${options.lang === "ts" ? "TypeScript" : "JavaScript"}`,
    `- UI: ${uiLabel(options.ui)}`,
    `- Package manager: ${pm}`,
  ];
  if (options.aiChat) {
    stack.push(
      "- AI: Vercel AI SDK chat at `/chat` (`src/app/chat/page.tsx` → `src/app/api/chat/route.ts`), via AI Gateway (`AI_GATEWAY_API_KEY`).",
    );
  }

  const commands = [`- Install: \`${pm} install\``];
  const describe: Record<string, string> = {
    dev: `Dev server (http://localhost:${framework.devPort})`,
    build: "Production build — run before declaring a change done",
    lint: "Lint",
    check: "Type-check",
    typecheck: "Type-check",
    test: "Tests",
    format: "Format",
    preview: "Preview the production build",
  };
  for (const [script, label] of Object.entries(describe)) {
    if (scripts[script]) commands.push(`- ${label}: \`${runScript(pm, script)}\``);
  }

  const verify = ["build", "lint", "check", "typecheck", "test"]
    .filter((s) => scripts[s])
    .map((s) => `\`${runScript(pm, s)}\``);

  const lines = [
    BEGIN,
    `# ${options.projectName}`,
    "",
    "Scaffolded with [create-balloon](https://github.com/HarshKumarraghav/balloon.js). This section is for AI coding agents and new contributors.",
    "",
    "## Stack",
    ...stack,
    "",
    "## Commands",
    ...commands,
    "",
    "## Conventions",
    ...[...FRAMEWORK_NOTES[framework.id], ...UI_NOTES[options.ui]].map((n) => `- ${n}`),
    "",
    "## Working agreement",
    `- Use ${pm} only; do not add other lockfiles.`,
    verify.length > 0
      ? `- Before finishing a change, run ${verify.join(", ")} and fix what they report.`
      : "- Before finishing a change, make sure the dev server starts without errors.",
    "- Keep changes small and match the existing code style; prefer existing components and utilities.",
    "- Dependencies change fast: check the installed version in `node_modules/<pkg>` (or its docs) before using an API you are unsure about.",
    "- Never commit secrets. Local env vars go in `.env.local`" +
      (options.aiChat ? " (see `.env.example`)." : "."),
    END,
  ];
  return lines.join("\n");
}

function uiLabel(ui: UiId): string {
  return {
    none: "none (framework defaults)",
    tailwind: "Tailwind CSS v4",
    shadcn: "shadcn/ui + Tailwind CSS v4",
    mui: "Material UI",
    chakra: "Chakra UI v3",
    antd: "Ant Design",
  }[ui];
}
