import fs from "node:fs";
import path from "node:path";
import { UsageError, type RawOptions } from "./args.js";
import { executePlan, StepError, type ExecuteHooks, type StepResult } from "./execute.js";
import { isEmptyDir } from "./fs-utils.js";
import { randomProjectName } from "./names.js";
import { draftFromRaw, finalize, type Draft, type ResolvedOptions } from "./options.js";
import { createPlan, describeCommand, type Plan } from "./plan.js";
import { detectPackageManager, type PmInfo } from "./pm.js";
import { FRAMEWORKS, UI_LIBRARIES } from "./registry.js";

export interface CreateResult {
  ok: true;
  dryRun: boolean;
  path: string;
  projectName: string;
  options: Omit<ResolvedOptions, "root" | "projectName" | "json" | "dryRun">;
  steps: Array<{ title: string; command?: string; status?: StepResult["status"]; error?: string }>;
  nextSteps: string[];
}

export interface CreateFailure {
  ok: false;
  error: { type: string; message: string };
  steps?: StepResult[];
}

export interface CreateContext {
  cwd: string;
  pmInfo?: PmInfo;
  /** Called between flag parsing and validation to fill gaps interactively. */
  prompt?: (draft: Draft, suggestedName: string) => Promise<Draft>;
  hooks: ExecuteHooks;
  onPlan?: (plan: Plan) => void;
}

export function planSummary(plan: Plan): CreateResult["steps"] {
  return plan.steps.map((step) => ({
    title: step.title,
    ...(describeCommand(step) ? { command: describeCommand(step) } : {}),
  }));
}

export async function create(raw: RawOptions, ctx: CreateContext): Promise<CreateResult> {
  const pmInfo = ctx.pmInfo ?? detectPackageManager();
  const suggestedName = randomProjectName();
  let draft = draftFromRaw(raw, pmInfo.name);
  if (ctx.prompt) draft = await ctx.prompt(draft, suggestedName);

  const options = finalize(draft, ctx.cwd, suggestedName);

  if (!options.overwrite && !isEmptyDir(options.root)) {
    throw new UsageError(
      `Target directory ${path.relative(ctx.cwd, options.root) || "."} is not empty. Pass --overwrite to empty it first.`,
    );
  }
  if (fs.existsSync(options.root) && !fs.statSync(options.root).isDirectory()) {
    throw new UsageError(`${options.root} exists and is not a directory.`);
  }

  if (
    options.framework === "react" &&
    options.ui === "shadcn" &&
    (options.root === path.resolve(ctx.cwd) || fs.existsSync(path.join(options.root, ".git")))
  ) {
    throw new UsageError(
      "React + shadcn/ui is created by shadcn's Vite generator, which needs a new directory. Pass a directory name that does not exist yet.",
    );
  }

  const plan = createPlan(options, pmInfo, ctx.cwd);
  ctx.onPlan?.(plan);

  const { root, projectName, json: _json, dryRun, ...publicOptions } = options;
  const base = { ok: true as const, dryRun, path: root, projectName, options: publicOptions };

  if (dryRun) {
    return { ...base, steps: planSummary(plan), nextSteps: plan.nextSteps };
  }

  const results = await executePlan(plan, ctx.hooks);
  return {
    ...base,
    steps: results.map(({ title, command, status, error }) => ({ title, command, status, error })),
    nextSteps: plan.nextSteps,
  };
}

export function toFailure(error: unknown): CreateFailure {
  const err = error as Error;
  return {
    ok: false,
    error: { type: err.name || "Error", message: err.message },
    ...(error instanceof StepError ? { steps: error.results } : {}),
  };
}

export function describeOptions() {
  return {
    frameworks: FRAMEWORKS.map(({ id, label, hint, languages, ui, aiChat }) => ({
      id,
      label,
      hint,
      languages,
      ui,
      aiChat,
    })),
    ui: UI_LIBRARIES.map(({ id, label, hint, tsOnly }) => ({
      id,
      label,
      hint,
      tsOnly: Boolean(tsOnly),
    })),
    packageManagers: ["npm", "pnpm", "yarn", "bun"],
    notes: [
      "shadcn/ui requires TypeScript.",
      "aiChat is only available for next + ts.",
      "shadcn always installs dependencies (its init needs them).",
    ],
  };
}
