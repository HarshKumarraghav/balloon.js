import { describe, expect, it } from "vitest";
import { draftFromRaw, finalize } from "../src/options.js";
import { isOptional } from "../src/execute.js";
import { createPlan, describeCommand, formatCommand, type Step } from "../src/plan.js";
import { dlx, detectPackageManager } from "../src/pm.js";

const plan = (raw: Parameters<typeof draftFromRaw>[0], ua?: string) => {
  const pm = detectPackageManager(ua ?? "");
  return createPlan(finalize(draftFromRaw(raw, pm.name), "/work", "app"), pm, "/work");
};
const commands = (steps: Step[]) =>
  steps.flatMap((s) => (s.kind === "command" ? [formatCommand(s)] : []));
const layers = (steps: Step[]) => steps.flatMap((s) => (s.kind === "layer" ? [s.layer] : []));

describe("createPlan", () => {
  it("next + shadcn + ai chat with pnpm", () => {
    const p = plan(
      { dir: "web", framework: "next", ui: "shadcn", aiChat: true },
      "pnpm/10.0.0 node/v22",
    );
    const cmds = commands(p.steps);
    expect(cmds[0]).toMatch(/^pnpm dlx create-next-app@latest web --ts --tailwind .* --use-pnpm$/);
    expect(cmds[1]).toBe(
      "pnpm dlx shadcn@latest init --cwd /work/web -b radix -p nova -y --no-monorepo",
    );
    expect(cmds).toContain("pnpm install");
    expect(layers(p.steps)).toEqual(["ai-chat", "agents"]);
    const titles = p.steps.map((s) => s.title);
    expect(titles.indexOf("Add AI SDK chat starter")).toBeLessThan(
      titles.indexOf("Initialize shadcn/ui"),
    );
    expect(p.nextSteps).toEqual([
      "cd web",
      "cp .env.example .env.local  # then set AI_GATEWAY_API_KEY",
      "pnpm dev",
    ]);
  });

  it("vite frameworks use create-vite and the tailwind layer", () => {
    const p = plan({
      dir: "v",
      framework: "vue",
      lang: "js",
      ui: "tailwind",
      install: false,
      git: false,
    });
    expect(commands(p.steps)).toEqual([
      "npx -y create-vite@latest v --template vue --no-interactive --no-immediate",
    ]);
    expect(layers(p.steps)).toEqual(["tailwind", "agents"]);
    expect(p.nextSteps).toEqual(["cd v", "npm install", "npm run dev"]);
  });

  it("react + shadcn is created by shadcn itself", () => {
    const p = plan({ dir: "r", framework: "react", ui: "shadcn", git: false, agents: false });
    expect(commands(p.steps)[0]).toMatch(/^npx -y shadcn@latest init -t vite -n r /);
    expect(layers(p.steps)).toEqual([]);
  });

  it("sveltekit gets tailwind from sv, not from our layer", () => {
    const p = plan({ dir: "s", framework: "sveltekit", ui: "tailwind" });
    expect(commands(p.steps)[0]).toContain("--add tailwindcss=plugins:none");
    expect(layers(p.steps)).toEqual(["agents"]);
  });

  it("git is one optional step so a missing git identity does not fail the run", () => {
    const p = plan({ dir: "g", framework: "react" });
    const git = p.steps.filter((s) => s.kind === "git");
    expect(git).toHaveLength(1);
    expect(isOptional(git[0]!)).toBe(true);
    expect(describeCommand(git[0]!)).toBe(
      'git init -q && git add -A && git commit -q -m "Initial commit from create-balloon"',
    );
    expect(
      plan({ dir: "g", framework: "react", git: false }).steps.some((s) => s.kind === "git"),
    ).toBe(false);
  });
});

describe("dlx", () => {
  it("picks the right runner", () => {
    expect(dlx({ name: "bun" }, "x@1", ["a"])).toEqual({ cmd: "bunx", args: ["x@1", "a"] });
    expect(dlx({ name: "yarn", version: "1.22.0" }, "x", [])).toEqual({
      cmd: "npx",
      args: ["-y", "x"],
    });
    expect(dlx({ name: "yarn", version: "4.1.0" }, "x", [])).toEqual({
      cmd: "yarn",
      args: ["dlx", "x"],
    });
  });
});
