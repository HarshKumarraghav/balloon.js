import path from "node:path";
import { UsageError, type RawOptions } from "./args.js";
import {
  FRAMEWORKS,
  fromLegacyTemplate,
  getFramework,
  getUi,
  uiChoices,
  type FrameworkId,
  type Lang,
  type UiId,
} from "./registry.js";
import { PACKAGE_MANAGERS, type PackageManager } from "./pm.js";

export interface ResolvedOptions {
  /** Absolute project directory. */
  root: string;
  /** Directory name, used as the package name. */
  projectName: string;
  framework: FrameworkId;
  lang: Lang;
  ui: UiId;
  aiChat: boolean;
  agents: boolean;
  pm: PackageManager;
  install: boolean;
  git: boolean;
  overwrite: boolean;
  dryRun: boolean;
  json: boolean;
}

/** Answers that may still be missing after reading flags. */
export interface Draft {
  dir?: string;
  framework?: FrameworkId;
  lang?: Lang;
  ui?: UiId;
  aiChat?: boolean;
  agents?: boolean;
  pm?: PackageManager;
  install?: boolean;
  git?: boolean;
  overwrite?: boolean;
  dryRun: boolean;
  json: boolean;
}

const NPM_NAME = /^(?:@[a-z0-9-*~][a-z0-9-*._~]*\/)?[a-z0-9-~][a-z0-9-._~]*$/;

export function toValidPackageName(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/^[._]/, "")
      .replace(/[^a-z0-9-~]+/g, "-")
      .replace(/^-+|-+$/g, "") || "balloon-app"
  );
}

/** Turns raw flags into a typed draft, rejecting values that are unknown. */
export function draftFromRaw(raw: RawOptions, defaultPm: PackageManager): Draft {
  const draft: Draft = {
    dir: raw.dir?.trim().replace(/\/+$/, "") || undefined,
    aiChat: raw.aiChat,
    agents: raw.agents,
    install: raw.install,
    git: raw.git,
    overwrite: raw.overwrite,
    dryRun: Boolean(raw.dryRun),
    json: Boolean(raw.json),
  };

  if (raw.template) {
    const legacy = fromLegacyTemplate(raw.template);
    if (!legacy) throw new UsageError(`Unknown template "${raw.template}".`);
    draft.framework = legacy.framework;
    draft.lang = legacy.lang;
    draft.ui = legacy.ui;
  }

  if (raw.framework !== undefined) {
    const fw = getFramework(raw.framework.toLowerCase());
    if (!fw) {
      throw new UsageError(
        `Unknown framework "${raw.framework}". Choose one of: ${FRAMEWORKS.map((f) => f.id).join(", ")}.`,
      );
    }
    draft.framework = fw.id;
  }

  if (raw.lang !== undefined) {
    const lang = raw.lang.toLowerCase();
    if (lang !== "ts" && lang !== "js") throw new UsageError(`--lang must be "ts" or "js".`);
    draft.lang = lang;
  }

  if (raw.ui !== undefined) {
    const ui = getUi(raw.ui.toLowerCase());
    if (!ui) throw new UsageError(`Unknown UI library "${raw.ui}".`);
    draft.ui = ui.id;
  }

  const pm = raw.pm?.toLowerCase() ?? defaultPm;
  if (!PACKAGE_MANAGERS.includes(pm as PackageManager)) {
    throw new UsageError(`--pm must be one of: ${PACKAGE_MANAGERS.join(", ")}.`);
  }
  draft.pm = pm as PackageManager;

  return draft;
}

/**
 * Fills every missing answer with its default and checks that the combination
 * is supported. Pure: does not touch the disk.
 */
export function finalize(draft: Draft, cwd: string, fallbackDir: string): ResolvedOptions {
  const framework = getFramework(draft.framework ?? "next");
  if (!framework) throw new UsageError(`Unknown framework "${draft.framework}".`);

  const lang: Lang = draft.lang ?? (framework.languages.includes("ts") ? "ts" : "js");
  if (!framework.languages.includes(lang)) {
    throw new UsageError(
      `${framework.label} is only available in ${framework.languages.join("/")}.`,
    );
  }

  const allowedUi = uiChoices(framework, lang).map((u) => u.id);
  const ui: UiId = draft.ui ?? (allowedUi.includes("tailwind") ? "tailwind" : "none");
  if (!allowedUi.includes(ui)) {
    throw new UsageError(
      `UI "${ui}" is not available for ${framework.label} (${lang}). Choose one of: ${allowedUi.join(", ")}.`,
    );
  }

  const aiChat = Boolean(draft.aiChat);
  if (aiChat && !(framework.aiChat && lang === "ts")) {
    throw new UsageError("--ai-chat is only available for Next.js with TypeScript.");
  }

  const dir = draft.dir ?? fallbackDir;
  const root = path.resolve(cwd, dir);
  const projectName = path.basename(root);
  if (!NPM_NAME.test(projectName)) {
    throw new UsageError(
      `"${projectName}" is not a valid package name (lowercase, no spaces). Try "${toValidPackageName(projectName)}".`,
    );
  }

  return {
    root,
    projectName,
    framework: framework.id,
    lang,
    ui,
    aiChat,
    agents: draft.agents ?? true,
    pm: draft.pm ?? "npm",
    install: draft.install ?? true,
    git: draft.git ?? true,
    overwrite: Boolean(draft.overwrite),
    dryRun: draft.dryRun,
    json: draft.json,
  };
}
