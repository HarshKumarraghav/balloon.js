import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { emptyDir } from "./fs-utils.js";
import { applyLayer } from "./layers/index.js";
import { describeCommand, formatCommand, GIT_COMMANDS, type Plan, type Step } from "./plan.js";

export interface StepResult {
  title: string;
  status: "ok" | "failed" | "skipped";
  command?: string;
  error?: string;
  /** Captured generator output (capture mode only), for failure reports. */
  output?: string;
  durationMs?: number;
}

export interface ExecuteHooks {
  onStepStart?: (step: Step, index: number, total: number) => void;
  onStepEnd?: (step: Step, result: StepResult) => void;
  /**
   * Where child-process output goes:
   * - "capture": buffered (shown by the CLI only when a step fails), the default UI
   * - "inherit": streamed to the terminal (`--verbose`)
   * - "stderr": streamed to stderr so stdout stays machine-readable (--json / MCP)
   */
  childOutput: "capture" | "inherit" | "stderr";
  /** Capture mode: called with every chunk of child output. */
  onOutput?: (step: Step, chunk: string) => void;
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
    const started = Date.now();
    const result = await runStep(step, plan, hooks);
    result.durationMs = Date.now() - started;
    results.push(result);
    hooks.onStepEnd?.(step, result);
    if (result.status === "failed" && !isOptional(step)) {
      throw new StepError(`${step.title} failed: ${result.error}`, results);
    }
  }
  return results;
}

export function isOptional(step: Step): boolean {
  return step.kind === "git" || (step.kind === "command" && Boolean(step.optional));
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
      case "git": {
        const command = describeCommand(step);
        let output = "";
        for (const args of GIT_COMMANDS(step.message)) {
          const res = await spawnAsync("git", args, step.cwd, hooks.childOutput, (chunk) =>
            hooks.onOutput?.(step, chunk),
          );
          output += res.output ?? "";
          if (res.code !== 0) {
            const hint =
              args[0] === "commit"
                ? "repository created, but the first commit failed (is git user.name/email set?)"
                : `git ${args[0]} failed`;
            return { title: step.title, status: "failed", command, error: hint, output };
          }
        }
        return { title: step.title, status: "ok", command };
      }
      case "command": {
        const command = formatCommand(step);
        const run = () =>
          spawnAsync(step.cmd, step.args, step.cwd, hooks.childOutput, (chunk) =>
            hooks.onOutput?.(step, chunk),
          );
        let { code, output } = await run();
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
          ({ code, output } = await run());
        }
        return code === 0
          ? { title: step.title, status: "ok", command }
          : { title: step.title, status: "failed", command, error: `exit code ${code}`, output };
      }
    }
  } catch (error) {
    return { title: step.title, status: "failed", error: (error as Error).message };
  }
}

const MAX_CAPTURE = 200_000;

function spawnAsync(
  cmd: string,
  args: string[],
  cwd: string,
  mode: ExecuteHooks["childOutput"],
  onChunk: (chunk: string) => void,
): Promise<{ code: number; output?: string }> {
  return new Promise((resolve, reject) => {
    const stdio =
      mode === "inherit"
        ? (["ignore", "inherit", "inherit"] as const)
        : mode === "stderr"
          ? (["ignore", 2, 2] as const)
          : (["ignore", "pipe", "pipe"] as const);
    const child = spawn(cmd, args, {
      cwd,
      // stdin is closed so a generator can never block on a prompt.
      stdio: [...stdio],
      shell: process.platform === "win32",
      env: mode === "inherit" ? process.env : { ...process.env, FORCE_COLOR: "0", NO_COLOR: "1" },
    });
    let output = "";
    const collect = (data: Buffer) => {
      const chunk = data.toString();
      output = (output + chunk).slice(-MAX_CAPTURE);
      onChunk(chunk);
    };
    child.stdout?.on("data", collect);
    child.stderr?.on("data", collect);
    child.on("error", reject);
    child.on("close", (code) =>
      resolve({ code: code ?? 1, output: mode === "capture" ? output : undefined }),
    );
  });
}
