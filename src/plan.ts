import path from "node:path";
import type { ResolvedOptions } from "./options.js";
import { dlx, installCommand, runScript, type PmInfo } from "./pm.js";
import { getFramework, type FrameworkDef } from "./registry.js";
import type { LayerId } from "./layers/index.js";

export type Step =
  | {
      kind: "prepare";
      title: string;
      path: string;
      /** Empty the directory first (keeps .git). */
      empty: boolean;
      /** Leave the (empty) directory in place, e.g. when it is the cwd. */
      keepDir: boolean;
    }
  | {
      kind: "command";
      title: string;
      cmd: string;
      args: string[];
      cwd: string;
      /** A failing optional step is reported but does not abort the run. */
      optional?: boolean;
      /** Dependency install: retried once from a clean node_modules on failure. */
      install?: boolean;
    }
  | { kind: "layer"; title: string; layer: LayerId }
  /** git init + add + first commit; optional, a missing git or identity only warns. */
  | { kind: "git"; title: string; cwd: string; message: string };

export interface Plan {
  options: ResolvedOptions;
  steps: Step[];
  nextSteps: string[];
}

/** Pure: decides every command and layer that will run, in order. */
export function createPlan(options: ResolvedOptions, pmInfo: PmInfo, cwd: string): Plan {
  const framework = getFramework(options.framework) as FrameworkDef;
  const parent = path.dirname(options.root);
  const name = options.projectName;
  const pm: PmInfo = pmInfo.name === options.pm ? pmInfo : { name: options.pm };
  const steps: Step[] = [];
  /** Generator steps that must run after our dependency-adding layers. */
  const deferred: Step[] = [];

  steps.push({
    kind: "prepare",
    title: options.overwrite ? `Empty ${name}/` : `Prepare ${name}/`,
    path: options.root,
    empty: options.overwrite,
    keepDir: options.root === path.resolve(cwd),
  });

  const generator = (title: string, pkg: string, args: string[], at = parent): Step => ({
    kind: "command",
    title,
    ...dlx(pm, pkg, args),
    cwd: at,
  });

  switch (framework.family) {
    case "next": {
      const tailwind = options.ui === "tailwind" || options.ui === "shadcn";
      steps.push(
        generator("Create Next.js app", "create-next-app@latest", [
          name,
          options.lang === "ts" ? "--ts" : "--js",
          tailwind ? "--tailwind" : "--no-tailwind",
          "--eslint",
          "--app",
          "--src-dir",
          "--import-alias",
          "@/*",
          "--skip-install",
          "--disable-git",
          "--no-agent-feedback",
          "--yes",
          `--use-${options.pm}`,
        ]),
      );
      if (options.ui === "shadcn") {
        // shadcn installs dependencies itself, so it runs after our layers have
        // added theirs: one install instead of an incremental second one.
        deferred.push(
          generator(
            "Initialize shadcn/ui",
            "shadcn@latest",
            ["init", "--cwd", options.root, "-b", "radix", "-p", "nova", "-y", "--no-monorepo"],
            options.root,
          ),
        );
      }
      break;
    }
    case "vite": {
      if (options.ui === "shadcn") {
        steps.push(
          generator("Create Vite + React app with shadcn/ui", "shadcn@latest", [
            "init",
            "-t",
            "vite",
            "-n",
            name,
            "-b",
            "radix",
            "-p",
            "nova",
            "-y",
            "--no-monorepo",
          ]),
        );
      } else {
        const template = `${framework.viteTemplate}${options.lang === "ts" ? "-ts" : ""}`;
        steps.push(
          generator(`Create ${framework.label} app (Vite)`, "create-vite@latest", [
            name,
            "--template",
            template,
            "--no-interactive",
            "--no-immediate",
          ]),
        );
      }
      break;
    }
    case "sveltekit":
      steps.push(
        generator("Create SvelteKit app", "sv@latest", [
          "create",
          name,
          "--template",
          "minimal",
          "--types",
          options.lang === "ts" ? "ts" : "jsdoc",
          "--no-dir-check",
          ...(options.ui === "tailwind" ? ["--add", "tailwindcss=plugins:none"] : ["--no-add-ons"]),
          "--no-install",
        ]),
      );
      break;
    case "astro":
      steps.push(
        generator("Create Astro app", "create-astro@latest", [
          name,
          "--template",
          "minimal",
          "--no-install",
          "--no-git",
          "--yes",
          "--skip-houston",
        ]),
      );
      break;
    case "nuxt":
      steps.push(
        generator("Create Nuxt app", "create-nuxt@latest", [
          name,
          "-t",
          "minimal",
          "--no-install",
          "--no-gitInit",
          // The directory is empty or was emptied with the user's consent.
          "--force",
          "--packageManager",
          options.pm,
        ]),
      );
      break;
  }

  if (options.ui === "tailwind" && framework.family === "vite") {
    steps.push({ kind: "layer", title: "Add Tailwind CSS", layer: "tailwind" });
  }
  if (options.ui === "mui" || options.ui === "chakra" || options.ui === "antd") {
    const label = { mui: "Material UI", chakra: "Chakra UI", antd: "Ant Design" }[options.ui];
    steps.push({ kind: "layer", title: `Add ${label}`, layer: options.ui });
  }
  if (options.aiChat) {
    steps.push({ kind: "layer", title: "Add AI SDK chat starter", layer: "ai-chat" });
  }
  steps.push(...deferred);
  if (options.agents) {
    steps.push({ kind: "layer", title: "Write AGENTS.md / CLAUDE.md", layer: "agents" });
  }

  if (options.install) {
    steps.push({
      kind: "command",
      title: `Install dependencies (${options.pm})`,
      ...installCommand(options.pm),
      cwd: options.root,
      install: true,
    });
  }

  if (options.git) {
    steps.push({
      kind: "git",
      title: "Initialize git repository",
      cwd: options.root,
      message: "Initial commit from create-balloon",
    });
  }

  const nextSteps: string[] = [];
  const rel = path.relative(cwd, options.root);
  if (rel) nextSteps.push(`cd ${rel.includes(" ") ? JSON.stringify(rel) : rel}`);
  if (!options.install) nextSteps.push(`${options.pm} install`);
  if (options.aiChat) nextSteps.push("cp .env.example .env.local  # then set AI_GATEWAY_API_KEY");
  nextSteps.push(runScript(options.pm, "dev"));

  return { options, steps, nextSteps };
}

const quote = (a: string) => (/[\s"'*$]/.test(a) ? JSON.stringify(a) : a);

export function formatCommand(step: Extract<Step, { kind: "command" }>): string {
  return [step.cmd, ...step.args].map(quote).join(" ");
}

export const GIT_COMMANDS = (message: string): string[][] => [
  ["init", "-q"],
  ["add", "-A"],
  ["commit", "-q", "-m", message],
];

/** Shell-like rendering of any step that runs commands (for --dry-run / JSON). */
export function describeCommand(step: Step): string | undefined {
  if (step.kind === "command") return formatCommand(step);
  if (step.kind === "git") {
    return GIT_COMMANDS(step.message)
      .map((args) => ["git", ...args].map(quote).join(" "))
      .join(" && ");
  }
  return undefined;
}
