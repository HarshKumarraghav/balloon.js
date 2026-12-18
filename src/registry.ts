/**
 * Single source of truth for what create-balloon can scaffold.
 * Everything user-facing (prompts, `list --json`, MCP tool schema, validation)
 * is derived from this file.
 */

export type Lang = "ts" | "js";
export type UiId = "none" | "tailwind" | "shadcn" | "mui" | "chakra" | "antd";
export type FrameworkId =
  | "next"
  | "react"
  | "vue"
  | "svelte"
  | "solid"
  | "preact"
  | "lit"
  | "vanilla"
  | "sveltekit"
  | "astro"
  | "nuxt";

export type Family = "next" | "vite" | "sveltekit" | "astro" | "nuxt";

export interface FrameworkDef {
  id: FrameworkId;
  label: string;
  hint: string;
  family: Family;
  /** create-vite template name (without `-ts`). */
  viteTemplate?: string;
  languages: Lang[];
  ui: UiId[];
  /** Whether `--ai-chat` (Vercel AI SDK chat starter) is available. */
  aiChat: boolean;
  /** Dev server port, used in the generated AGENTS.md. */
  devPort: number;
}

export interface UiDef {
  id: UiId;
  label: string;
  hint: string;
  /** UI libraries that only ship TypeScript sources. */
  tsOnly?: boolean;
}

export const UI_LIBRARIES: readonly UiDef[] = [
  { id: "none", label: "None", hint: "framework defaults only" },
  { id: "tailwind", label: "Tailwind CSS", hint: "v4, CSS-first config" },
  {
    id: "shadcn",
    label: "shadcn/ui",
    hint: "Tailwind + shadcn/ui components (TypeScript)",
    tsOnly: true,
  },
  { id: "mui", label: "Material UI", hint: "@mui/material + Emotion" },
  { id: "chakra", label: "Chakra UI", hint: "v3" },
  { id: "antd", label: "Ant Design", hint: "antd" },
];

const ALL_UI: UiId[] = ["none", "tailwind", "shadcn", "mui", "chakra", "antd"];

export const FRAMEWORKS: readonly FrameworkDef[] = [
  {
    id: "next",
    label: "Next.js",
    hint: "App Router, src/ dir, ESLint",
    family: "next",
    languages: ["ts", "js"],
    ui: ALL_UI,
    aiChat: true,
    devPort: 3000,
  },
  {
    id: "react",
    label: "React",
    hint: "Vite SPA",
    family: "vite",
    viteTemplate: "react",
    languages: ["ts", "js"],
    ui: ALL_UI,
    aiChat: false,
    devPort: 5173,
  },
  {
    id: "vue",
    label: "Vue",
    hint: "Vite SPA",
    family: "vite",
    viteTemplate: "vue",
    languages: ["ts", "js"],
    ui: ["none", "tailwind"],
    aiChat: false,
    devPort: 5173,
  },
  {
    id: "svelte",
    label: "Svelte",
    hint: "Vite SPA (use sveltekit for a full app)",
    family: "vite",
    viteTemplate: "svelte",
    languages: ["ts", "js"],
    ui: ["none", "tailwind"],
    aiChat: false,
    devPort: 5173,
  },
  {
    id: "solid",
    label: "Solid",
    hint: "Vite SPA",
    family: "vite",
    viteTemplate: "solid",
    languages: ["ts", "js"],
    ui: ["none", "tailwind"],
    aiChat: false,
    devPort: 5173,
  },
  {
    id: "preact",
    label: "Preact",
    hint: "Vite SPA",
    family: "vite",
    viteTemplate: "preact",
    languages: ["ts", "js"],
    ui: ["none", "tailwind"],
    aiChat: false,
    devPort: 5173,
  },
  {
    id: "lit",
    label: "Lit",
    hint: "Web components, Vite",
    family: "vite",
    viteTemplate: "lit",
    languages: ["ts", "js"],
    ui: ["none"],
    aiChat: false,
    devPort: 5173,
  },
  {
    id: "vanilla",
    label: "Vanilla",
    hint: "Vite, no framework",
    family: "vite",
    viteTemplate: "vanilla",
    languages: ["ts", "js"],
    ui: ["none", "tailwind"],
    aiChat: false,
    devPort: 5173,
  },
  {
    id: "sveltekit",
    label: "SvelteKit",
    hint: "via sv create",
    family: "sveltekit",
    languages: ["ts", "js"],
    ui: ["none", "tailwind"],
    aiChat: false,
    devPort: 5173,
  },
  {
    id: "astro",
    label: "Astro",
    hint: "via create-astro (minimal template)",
    family: "astro",
    languages: ["ts"],
    ui: ["none"],
    aiChat: false,
    devPort: 4321,
  },
  {
    id: "nuxt",
    label: "Nuxt",
    hint: "via create-nuxt (minimal template)",
    family: "nuxt",
    languages: ["ts"],
    ui: ["none"],
    aiChat: false,
    devPort: 3000,
  },
];

export function getFramework(id: string): FrameworkDef | undefined {
  return FRAMEWORKS.find((f) => f.id === id);
}

export function getUi(id: string): UiDef | undefined {
  return UI_LIBRARIES.find((u) => u.id === id);
}

/** UI libraries valid for a framework + language combination. */
export function uiChoices(framework: FrameworkDef, lang: Lang): UiDef[] {
  return UI_LIBRARIES.filter((u) => framework.ui.includes(u.id) && !(u.tsOnly && lang === "js"));
}

/**
 * v4 `--template` names, mapped onto v5 options so old scripts keep working.
 * Covers the documented shapes: `<fw>[-swc][-<ui>][-ts]`, `next-app-*`, `next-default-*`.
 */
export function fromLegacyTemplate(
  template: string,
): { framework: FrameworkId; lang: Lang; ui: UiId } | undefined {
  const t = template.trim().toLowerCase();
  const lang: Lang = t.endsWith("-ts") ? "ts" : "js";
  const uiMap: Record<string, UiId> = {
    tw: "tailwind",
    cui: "chakra",
    mui: "mui",
    antd: "antd",
  };
  let ui: UiId = "none";
  for (const [key, value] of Object.entries(uiMap)) {
    if (t.split("-").includes(key)) ui = value;
  }
  if (t.startsWith("next")) return { framework: "next", lang, ui };
  if (t.startsWith("react")) return { framework: "react", lang, ui };
  if (t === "custom-svelte-kit") return { framework: "sveltekit", lang: "ts", ui: "none" };
  if (t === "custom-nuxt") return { framework: "nuxt", lang: "ts", ui: "none" };
  const base = t.replace(/-ts$/, "");
  const fw = getFramework(base);
  if (fw && fw.family === "vite") return { framework: fw.id, lang, ui: "none" };
  return undefined;
}
