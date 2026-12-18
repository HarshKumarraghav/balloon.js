import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { emptyDir } from "./fs-utils.js";
import { applyLayer } from "./layers/index.js";
import { formatCommand, type Plan, type Step } from "./plan.js";

export interface StepResult {
  title: string;
  status: "ok" | "failed" | "skipped";
  command?: string;
  error?: string;
}

export interface ExecuteHooks {
  onStepStart?: (step: Step, index: number, total: number) => void;
  onStepEnd?: (step: Step, result: StepResult) => void;
  /**
   * Where child-process output goes. "inherit" for an interactive terminal;
   * "stderr" for --json / MCP so stdout stays machine-readable.
   */
  childOutput: "inherit" | "stderr";
}

export class StepError extends Error {
  constructor(
    message: string,
    readonly results: StepResult[],
  ) {
    super(message);
    this.name = "StepError";
  }
}

export async function executePlan(plan: Plan, hooks: ExecuteHooks): Promise<StepResult[]> {
  const results: StepResult[] = [];
  const total = plan.steps.length;

  for (const [index, step] of plan.steps.entries()) {
    hooks.onStepStart?.(step, index, total);
    const result = await runStep(step, plan, hooks);
    results.push(result);
    hooks.onStepEnd?.(step, result);
    if (result.status === "failed" && !(step.kind === "command" && step.optional)) {
      throw new StepError(`${step.title} failed: ${result.error}`, results);
    }
  }
  return results;
}

async function runStep(step: Step, plan: Plan, hooks: ExecuteHooks): Promise<StepResult> {
  try {
    switch (step.kind) {
      case "prepare":
        if (step.empty) emptyDir(step.path);
        // Generators want to create the project directory themselves, so an
        // empty one is removed; only its parent has to exist.
        if (!step.keepDir && fs.existsSync(step.path) && fs.readdirSync(step.path).length === 0) {
          fs.rmdirSync(step.path);
        }
        fs.mkdirSync(path.dirname(step.path), { recursive: true });
        return { title: step.title, status: "ok" };
      case "layer":
        applyLayer(step.layer, plan.options);
        return { title: step.title, status: "ok" };
      case "command": {
        const command = formatCommand(step);
        let code = await spawnAsync(step.cmd, step.args, step.cwd, hooks.childOutput);
        if (code !== 0 && step.install) {
          // The project was generated seconds ago, so starting the install over
          // is safe; it works around package-manager bugs with incremental
          // installs (e.g. npm's "Cannot read properties of null (reading 'matches')").
          for (const file of [
            "node_modules",
            "package-lock.json",
            "pnpm-lock.yaml",
            "yarn.lock",
            "bun.lock",
            "bun.lockb",
          ]) {
            fs.rmSync(path.join(step.cwd, file), { recursive: true, force: true });
          }
          code = await spawnAsync(step.cmd, step.args, step.cwd, hooks.childOutput);
        }
        return code === 0
          ? { title: step.title, status: "ok", command }
          : { title: step.title, status: "failed", command, error: `exit code ${code}` };
      }
    }
  } catch (error) {
    return { title: step.title, status: "failed", error: (error as Error).message };
  }
}

function spawnAsync(
  cmd: string,
  args: string[],
  cwd: string,
  output: "inherit" | "stderr",
): Promise<number> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      // stdin is closed so a generator can never block on a prompt.
      stdio: output === "inherit" ? ["ignore", "inherit", "inherit"] : ["ignore", 2, 2],
      shell: process.platform === "win32",
      env: output === "inherit" ? process.env : { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" },
    });
    child.on("error", reject);
    child.on("close", (code) => resolve(code ?? 1));
  });
}
