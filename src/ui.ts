import pc from "picocolors";
import type { ResolvedOptions } from "./options.js";
import { getFramework, getUi, type FrameworkId } from "./registry.js";

/** Truecolor gradient when the terminal supports it, a plain accent otherwise. */
const truecolor =
  pc.isColorSupported &&
  (process.env.COLORTERM === "truecolor" || process.env.COLORTERM === "24bit");

const GRADIENT: Array<[number, number, number]> = [
  [255, 94, 158],
  [255, 138, 101],
  [255, 196, 87],
];

export function gradient(text: string): string {
  if (!pc.isColorSupported) return text;
  if (!truecolor) return pc.magenta(text);
  const chars = [...text];
  const stops = GRADIENT.length - 1;
  return chars
    .map((ch, i) => {
      const t = chars.length <= 1 ? 0 : (i / (chars.length - 1)) * stops;
      const lo = Math.min(Math.floor(t), stops - 1);
      const f = t - lo;
      const [a, b] = [GRADIENT[lo]!, GRADIENT[lo + 1]!];
      const [r, g, bl] = a.map((v, k) => Math.round(v + (b[k]! - v) * f));
      return `\x1b[38;2;${r};${g};${bl}m${ch}`;
    })
    .join("")
    .concat("\x1b[39m");
}

export function banner(version: string): string {
  return `${pc.bold(gradient("🎈 create-balloon"))} ${pc.dim(`v${version}`)}`;
}

const FRAMEWORK_COLORS: Record<FrameworkId, (s: string) => string> = {
  next: pc.white,
  react: pc.cyan,
  vue: pc.green,
  svelte: pc.red,
  solid: pc.blue,
  preact: pc.magenta,
  lit: pc.blue,
  vanilla: pc.yellow,
  sveltekit: pc.red,
  astro: pc.magenta,
  nuxt: pc.green,
};

export function frameworkLabel(id: FrameworkId): string {
  const fw = getFramework(id);
  return FRAMEWORK_COLORS[id](fw?.label ?? id);
}

/** Choices shown before anything is written. */
export function summary(
  o: ResolvedOptions,
  cwd: string,
  relative: (from: string, to: string) => string,
): string {
  const extras = [
    o.aiChat && "AI chat (Vercel AI SDK)",
    o.agents && "AGENTS.md + CLAUDE.md",
  ].filter(Boolean) as string[];
  const rows: Array<[string, string]> = [
    ["Directory", relative(cwd, o.root) || "."],
    [
      "Framework",
      `${frameworkLabel(o.framework)} ${pc.dim("·")} ${o.lang === "ts" ? "TypeScript" : "JavaScript"}`,
    ],
    ["UI", getUi(o.ui)?.label ?? o.ui],
    ["Extras", extras.length ? extras.join(", ") : pc.dim("none")],
    ["Packages", `${o.pm}${o.install ? "" : pc.dim(" (install skipped)")}`],
    ["Git", o.git ? "init + first commit" : pc.dim("skipped")],
  ];
  return rows.map(([k, v]) => `${pc.dim(k.padEnd(10))}${v}`).join("\n");
}

export function seconds(ms: number): string {
  return ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;
}

/** Last non-empty line of generator output, cleaned for a one-line spinner. */
export function lastLine(chunk: string, width = 60): string | undefined {
  const line = chunk
    // eslint-disable-next-line no-control-regex
    .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "")
    .split(/\r?\n|\r/)
    .map((l) => l.replace(/[│┌└◇◆●■▲├╮╯─]+/g, "").trim())
    .filter(Boolean)
    .at(-1);
  if (!line) return undefined;
  return line.length > width ? `${line.slice(0, width - 1)}…` : line;
}
