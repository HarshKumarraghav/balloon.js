import fs from "node:fs";
import path from "node:path";
import * as p from "@clack/prompts";
import pc from "picocolors";
import { HELP, parseCliArgs, UsageError } from "./args.js";
import { create, describeOptions, toFailure, type CreateResult } from "./create.js";
import { CancelledError, promptForMissing } from "./prompts.js";
import { formatCommand } from "./plan.js";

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
  const interactive =
    !raw.yes && !raw.json && Boolean(process.stdin.isTTY) && Boolean(process.stdout.isTTY);
  const machine = Boolean(raw.json);

  if (interactive)
    p.intro(pc.bgMagenta(pc.white(" create-balloon ")) + pc.dim(` v${packageVersion()}`));

  const spinner = interactive ? p.spinner() : undefined;
  try {
    const result = await create(raw, {
      cwd,
      prompt: interactive ? (draft, name) => promptForMissing(draft, cwd, name) : undefined,
      onPlan: (plan) => {
        if (!machine && plan.options.dryRun) {
          const lines = plan.steps.map(
            (s, i) =>
              `${i + 1}. ${s.title}${s.kind === "command" ? pc.dim(`\n   $ ${formatCommand(s)}`) : ""}`,
          );
          if (interactive) p.note(lines.join("\n"), "Dry run: nothing will be written");
          else console.log(`Dry run: nothing will be written\n${lines.join("\n")}`);
        }
      },
      hooks: {
        childOutput: machine ? "stderr" : "inherit",
        onStepStart: (step, index, total) => {
          if (machine) return;
          const label = `[${index + 1}/${total}] ${step.title}`;
          // Generators print their own output; a spinner would fight with it.
          if (step.kind === "command") {
            if (interactive) p.log.step(label);
            else console.log(label);
          } else if (spinner) spinner.start(label);
          else console.log(label);
        },
        onStepEnd: (step, result) => {
          if (machine) return;
          if (step.kind !== "command" && spinner) {
            if (result.status === "ok") spinner.stop(step.title);
            else spinner.error(`${step.title}: ${result.error}`);
          } else if (result.status === "failed") {
            const msg = `${step.title} failed (${result.error})${step.kind === "command" && step.optional ? ", continuing" : ""}`;
            if (interactive) p.log.warn(msg);
            else console.error(msg);
          }
        },
      },
    });

    if (machine) process.stdout.write(JSON.stringify(result, null, 2) + "\n");
    else printDone(result, interactive);
    return 0;
  } catch (error) {
    if (machine) {
      process.stdout.write(JSON.stringify(toFailure(error), null, 2) + "\n");
    } else if (error instanceof CancelledError) {
      p.cancel(error.message);
    } else if (interactive) {
      p.cancel((error as Error).message);
    } else {
      console.error(`${pc.red("error")} ${(error as Error).message}`);
    }
    if (error instanceof CancelledError) return 130;
    return error instanceof UsageError ? 2 : 1;
  }
}

function printDone(result: CreateResult, interactive: boolean): void {
  if (result.dryRun) return;
  const rel = path.relative(process.cwd(), result.path) || ".";
  const steps = result.nextSteps.map((s) => `  ${pc.cyan(s)}`).join("\n");
  if (interactive) {
    p.note(steps, "Next steps");
    p.outro(`${pc.green("✔")} Created ${pc.bold(result.projectName)} in ${rel} 🎈`);
  } else {
    console.log(`\n✔ Created ${result.projectName} in ${rel}\n\nNext steps:\n${steps}\n`);
  }
}

function printList(json: boolean): void {
  const info = describeOptions();
  if (json) {
    process.stdout.write(JSON.stringify(info, null, 2) + "\n");
    return;
  }
  const rows = info.frameworks.map(
    (f) =>
      `  ${pc.bold(f.id.padEnd(10))} ${f.languages.join("/").padEnd(6)} ${f.ui.join(", ")}${f.aiChat ? pc.dim("  +ai-chat") : ""}`,
  );
  console.log(`Frameworks (id, languages, UI libraries):\n${rows.join("\n")}\n`);
  console.log(`UI libraries: ${info.ui.map((u) => u.id).join(", ")}`);
  console.log(`Package managers: ${info.packageManagers.join(", ")}`);
  for (const note of info.notes) console.log(pc.dim(`- ${note}`));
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
