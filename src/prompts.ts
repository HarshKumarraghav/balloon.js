import path from "node:path";
import * as p from "@clack/prompts";
import { isEmptyDir } from "./fs-utils.js";
import type { Draft } from "./options.js";
import { toValidPackageName } from "./options.js";
import { PACKAGE_MANAGERS, type PackageManager } from "./pm.js";
import { frameworkLabel } from "./ui.js";
import { FRAMEWORKS, getFramework, uiChoices, type FrameworkDef, type Lang } from "./registry.js";

export class CancelledError extends Error {
  constructor() {
    super("Operation cancelled.");
    this.name = "CancelledError";
  }
}

function check<T>(value: T | symbol): Exclude<T, symbol> {
  if (p.isCancel(value)) throw new CancelledError();
  return value as Exclude<T, symbol>;
}

/** Asks only for what the flags did not answer. Mutates and returns the draft. */
export async function promptForMissing(
  draft: Draft,
  cwd: string,
  suggestedName: string,
): Promise<Draft> {
  if (!draft.dir) {
    draft.dir = check(
      await p.text({
        message: "Project name",
        placeholder: suggestedName,
        defaultValue: suggestedName,
        validate: (value) => {
          const name = path.basename(path.resolve(cwd, value || suggestedName));
          return name === toValidPackageName(name)
            ? undefined
            : `Use lowercase letters, digits and dashes (e.g. ${toValidPackageName(name)})`;
        },
      }),
    ).trim();
  }

  const root = path.resolve(cwd, draft.dir || suggestedName);
  if (draft.overwrite === undefined && !isEmptyDir(root)) {
    const overwrite = check(
      await p.confirm({
        message: `${path.relative(cwd, root) || "Current directory"} is not empty. Remove its files and continue?`,
        initialValue: false,
      }),
    );
    if (!overwrite) throw new CancelledError();
    draft.overwrite = true;
  }

  if (!draft.framework) {
    draft.framework = check(
      await p.select({
        message: "Framework",
        options: FRAMEWORKS.map((f) => ({
          value: f.id,
          label: frameworkLabel(f.id),
          hint: f.hint,
        })),
        initialValue: "next" as const,
      }),
    );
  }
  const framework = getFramework(draft.framework ?? "next") as FrameworkDef;

  if (!draft.lang) {
    draft.lang =
      framework.languages.length === 1
        ? framework.languages[0]
        : check(
            await p.select<Lang>({
              message: "Language",
              options: [
                { value: "ts", label: "TypeScript" },
                { value: "js", label: "JavaScript" },
              ],
              initialValue: "ts",
            }),
          );
  }

  if (!draft.ui) {
    const choices = uiChoices(framework, draft.lang ?? "ts");
    draft.ui =
      choices.length === 1
        ? choices[0]?.id
        : check(
            await p.select({
              message: "UI library",
              options: choices.map((u) => ({ value: u.id, label: u.label, hint: u.hint })),
              initialValue: choices.some((u) => u.id === "tailwind") ? "tailwind" : "none",
            }),
          );
  }

  if (draft.aiChat === undefined && framework.aiChat && draft.lang === "ts") {
    draft.aiChat = check(
      await p.confirm({
        message: "Add an AI chat starter (Vercel AI SDK)?",
        initialValue: false,
      }),
    );
  }

  if (draft.agents === undefined) {
    draft.agents = check(
      await p.confirm({
        message: "Add AGENTS.md / CLAUDE.md for AI coding agents?",
        initialValue: true,
      }),
    );
  }

  if (draft.install === undefined) {
    const install = check(
      await p.select<PackageManager | "skip">({
        message: "Install dependencies with",
        options: [
          ...PACKAGE_MANAGERS.map((pm) => ({ value: pm, label: pm })),
          { value: "skip" as const, label: "Skip for now" },
        ],
        initialValue: draft.pm ?? "npm",
      }),
    );
    draft.install = install !== "skip";
    if (install !== "skip") draft.pm = install;
  }

  return draft;
}
