import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as p from "@clack/prompts";
import pc from "picocolors";
import { HELP, parseCliArgs, UsageError } from "./args.js";
import { create, describeOptions, toFailure, type CreateResult } from "./create.js";
import { isOptional, StepError, type StepResult } from "./execute.js";
import { describeCommand, type Step } from "./plan.js";
import { CancelledError, promptForMissing } from "./prompts.js";
import type { FrameworkId } from "./registry.js";
import { banner, frameworkLabel, lastLine, seconds, summary } from "./ui.js";

export function packageVersion(): string {
  const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
    version: string;
  };
  return pkg.version;
}

async function main(argv: string[]): Promise<number> {
  let parsed;
  try {
    parsed = parseCliArgs(argv);
  } catch (error) {
    const wantsJson = argv.includes("--json");
    if (wantsJson) process.stdout.write(JSON.stringify(toFailure(error)) + "\n");
    else console.error(`${pc.red("error")} ${(error as Error).message}\n\n${HELP}`);
    return 2;
  }

  switch (parsed.command) {
    case "help":
      process.stdout.write(HELP);
      return 0;
    case "version":
      process.stdout.write(packageVersion() + "\n");
      return 0;
    case "list":
      printList(parsed.json);
      return 0;
    case "mcp": {
      const { startMcpServer } = await import("./mcp.js");
      await startMcpServer(packageVersion());
      return -1; // keep running
    }
    case "create":
      break;
  }

  const raw = parsed.options;
  const cwd = process.cwd();
  const machine = Boolean(raw.json);
  const tty = Boolean(process.stdout.isTTY);
  const interactive = !raw.yes && !machine && Boolean(process.stdin.isTTY) && tty;
  const out = machine ? undefined : createReporter(tty, Boolean(raw.verbose));
  const startedAt = Date.now();

  out?.intro(packageVersion());
  try {
    const result = await create(raw, {
      cwd,
      prompt: interactive ? (draft, name) => promptForMissing(draft, cwd, name) : undefined,
      onPlan: (plan) => {
        if (!out) return;
        out.note(
          summary(plan.options, cwd, path.relative),
          plan.options.dryRun ? "Your project (dry run)" : "Your project",
        );
        if (plan.options.dryRun) {
          const lines = plan.steps.map(
            (s, i) =>
              `${pc.dim(`${String(i + 1).padStart(2)}.`)} ${s.title}${describeCommand(s) ? `\n    ${pc.dim(`$ ${describeCommand(s)}`)}` : ""}`,
          );
          out.note(lines.join("\n"), "Plan: nothing will be written");
        }
      },
      hooks: {
        childOutput: machine ? "stderr" : raw.verbose ? "inherit" : "capture",
        onStepStart: (step, index, total) => out?.stepStart(step, index, total),
        onOutput: (_step, chunk) => out?.stepOutput(chunk),
        onStepEnd: (step, result) => out?.stepEnd(step, result),
      },
    });

    if (machine) process.stdout.write(JSON.stringify(result, null, 2) + "\n");
    else out?.done(result, Date.now() - startedAt);
    return 0;
  } catch (error) {
    if (machine) {
      process.stdout.write(JSON.stringify(toFailure(error), null, 2) + "\n");
    } else {
      out?.fail(error as Error);
    }
    if (error instanceof CancelledError) return 130;
    return error instanceof UsageError ? 2 : 1;
  }
}

interface Reporter {
  intro(version: string): void;
  note(body: string, title: string): void;
  stepStart(step: Step, index: number, total: number): void;
  stepOutput(chunk: string): void;
  stepEnd(step: Step, result: StepResult): void;
  done(result: CreateResult, ms: number): void;
  fail(error: Error): void;
}

/** Human output: clack spinners on a TTY, plain lines otherwise (CI logs, pipes). */
function createReporter(tty: boolean, verbose: boolean): Reporter {
  const spinner = tty && !verbose ? p.spinner() : undefined;
  let label = "";
  let lastUpdate = 0;

  const log = {
    step: (m: string) => (tty ? p.log.step(m) : console.log(`- ${m}`)),
    ok: (m: string) => (tty ? p.log.success(m) : console.log(`✔ ${m}`)),
    warn: (m: string) => (tty ? p.log.warn(m) : console.error(`! ${m}`)),
    error: (m: string) => (tty ? p.log.error(m) : console.error(`✖ ${m}`)),
    message: (m: string) => (tty ? p.log.message(m) : console.error(m)),
  };

  return {
    intro(version) {
      if (tty) p.intro(banner(version));
      else console.log(`create-balloon v${version}`);
    },
    note(body, title) {
      if (tty) p.note(body, title);
      else console.log(`\n${title}\n${body}\n`);
    },
    stepStart(step, index, total) {
      if (step.kind === "prepare") return; // internal bookkeeping, not worth a line
      label = `${pc.dim(`${index}/${total - 1}`)} ${step.title}`;
      if (spinner) spinner.start(label);
      else if (verbose) log.step(label); // plain logs: one line per step, printed when it ends
    },
    stepOutput(chunk) {
      // Show the generator's latest line next to the spinner, at most ~10×/s.
      if (!spinner || Date.now() - lastUpdate < 100) return;
      const line = lastLine(
        chunk,
        Math.max(20, (process.stdout.columns ?? 80) - label.length - 12),
      );
      if (!line) return;
      lastUpdate = Date.now();
      spinner.message(`${label}  ${pc.dim(line)}`);
    },
    stepEnd(step, result) {
      if (step.kind === "prepare" && result.status === "ok") return;
      const ms = result.durationMs ?? 0;
      const time = ms >= 100 ? ` ${pc.dim(seconds(ms))}` : "";
      const optional = isOptional(step);
      if (result.status === "ok") {
        const text = `${step.title}${time}`;
        if (spinner) spinner.stop(text);
        else if (!tty || verbose) log.ok(text);
        return;
      }
      const text = `${step.title} failed (${result.error})${optional ? ", continuing" : ""}`;
      if (spinner) {
        if (optional) spinner.stop(pc.yellow(text));
        else spinner.error(text);
      } else if (optional) log.warn(text);
      else log.error(text);
      if (!optional && result.output) reportOutput(result.output, step.title, log.message);
    },
    done(result, ms) {
      if (result.dryRun) {
        if (tty) p.outro(pc.dim("Dry run complete. Run again without --dry-run to create it."));
        return;
      }
      const rel = path.relative(process.cwd(), result.path) || ".";
      const steps = result.nextSteps.map((s) => pc.cyan(s)).join("\n");
      const tips = [
        result.options.agents &&
          `${pc.magenta("◆")} AGENTS.md tells your coding agent how this project works.`,
        result.options.aiChat &&
          `${pc.magenta("◆")} Set AI_GATEWAY_API_KEY in .env.local, then open ${pc.cyan("/chat")}.`,
      ].filter(Boolean) as string[];
      if (tty) {
        p.note(steps + (tips.length ? `\n\n${tips.join("\n")}` : ""), "Next steps");
        p.outro(
          `${pc.green("✔")} Created ${pc.bold(result.projectName)}${rel === result.projectName ? "" : ` in ${pc.cyan(rel)}`} ${pc.dim(`in ${seconds(ms)}`)} 🎈`,
        );
      } else {
        console.log(
          `\n✔ Created ${result.projectName}${rel === result.projectName ? "" : ` in ${rel}`} (${seconds(ms)})\n\nNext steps:\n${result.nextSteps.map((s) => `  ${s}`).join("\n")}\n`,
        );
      }
    },
    fail(error) {
      spinner?.clear();
      if (error instanceof CancelledError) {
        if (tty) p.cancel(error.message);
        else console.error(error.message);
        return;
      }
      if (error instanceof StepError) {
        const msg = `Stopped: ${error.message}. Fix the error above, then rerun (add --verbose to see everything).`;
        if (tty) p.cancel(pc.red(msg));
        else console.error(`error: ${msg}`);
        return;
      }
      if (tty) {
        p.cancel(pc.red(error.message));
      } else {
        console.error(`error: ${error.message}`);
      }
      if (error instanceof UsageError && tty) {
        console.error(pc.dim("  Run create-balloon --help for all options.\n"));
      }
    },
  };
}

/** Prints the tail of a failed generator's output and saves the full log. */
function reportOutput(output: string, title: string, print: (m: string) => void): void {
  const clean = stripAnsi(output).trimEnd();
  const tail = clean.split(/\r?\n/).slice(-20).join("\n");
  const file = path.join(os.tmpdir(), `create-balloon-${Date.now()}.log`);
  try {
    fs.writeFileSync(file, `# ${title}\n\n${clean}\n`);
    print(`${pc.dim(tail)}\n\n${pc.dim("Full log:")} ${file}`);
  } catch {
    print(pc.dim(tail));
  }
}

function stripAnsi(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");
}

function printList(json: boolean): void {
  const info = describeOptions();
  if (json) {
    process.stdout.write(JSON.stringify(info, null, 2) + "\n");
    return;
  }
  const header = pc.dim(`${"FRAMEWORK".padEnd(12)}${"LANG".padEnd(8)}UI LIBRARIES`);
  const rows = info.frameworks.map((f) => {
    const name = frameworkLabel(f.id as FrameworkId) + " ".repeat(Math.max(1, 12 - f.label.length));
    const ui = f.ui.map((u) => (u === "none" ? pc.dim(u) : u)).join(", ");
    return `${name}${f.languages.join("/").padEnd(8)}${ui}${f.aiChat ? pc.magenta("  + ai-chat") : ""}`;
  });
  console.log(`\n${banner(packageVersion())}\n\n${header}\n${rows.join("\n")}\n`);
  console.log(`${pc.dim("Package managers:")} ${info.packageManagers.join(", ")}`);
  for (const note of info.notes) console.log(pc.dim(`· ${note}`));
  console.log(
    pc.dim(`\nUse ids with -f / -u, e.g. ${pc.cyan("create-balloon my-app -f next -u shadcn")}\n`),
  );
}

main(process.argv.slice(2)).then(
  (code) => {
    if (code >= 0) process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  },
);
