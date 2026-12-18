export type PackageManager = "npm" | "pnpm" | "yarn" | "bun";
export const PACKAGE_MANAGERS: readonly PackageManager[] = ["npm", "pnpm", "yarn", "bun"];

export interface PmInfo {
  name: PackageManager;
  version?: string;
}

/** Detects the package manager that invoked us from `npm_config_user_agent`. */
export function detectPackageManager(
  userAgent: string | undefined = process.env.npm_config_user_agent,
): PmInfo {
  if (!userAgent) return { name: "npm" };
  const [spec] = userAgent.split(" ");
  const [name, version] = (spec ?? "").split("/");
  if (name === "pnpm" || name === "yarn" || name === "bun" || name === "npm") {
    return { name, version };
  }
  return { name: "npm" };
}

export function isYarnClassic(pm: PmInfo): boolean {
  return pm.name === "yarn" && (pm.version ?? "1").startsWith("1.");
}

/**
 * Command that downloads and runs a package binary once
 * (`npx -y`, `pnpm dlx`, `yarn dlx`, `bunx`).
 */
export function dlx(pm: PmInfo, pkg: string, args: string[]): { cmd: string; args: string[] } {
  switch (pm.name) {
    case "pnpm":
      return { cmd: "pnpm", args: ["dlx", pkg, ...args] };
    case "bun":
      return { cmd: "bunx", args: [pkg, ...args] };
    case "yarn":
      if (!isYarnClassic(pm)) return { cmd: "yarn", args: ["dlx", pkg, ...args] };
      return { cmd: "npx", args: ["-y", pkg, ...args] };
    default:
      return { cmd: "npx", args: ["-y", pkg, ...args] };
  }
}

export function installCommand(pm: PackageManager): { cmd: string; args: string[] } {
  return { cmd: pm, args: ["install"] };
}

/** Human-readable `run <script>` for next-steps output and AGENTS.md. */
export function runScript(pm: PackageManager, script: string): string {
  if (pm === "npm") return `npm run ${script}`;
  return `${pm} ${script}`;
}
