import fs from "node:fs";
import path from "node:path";
import { VERSIONS, type VersionedPackage } from "./versions.js";

export function exists(file: string): boolean {
  return fs.existsSync(file);
}

export function readText(file: string): string {
  return fs.readFileSync(file, "utf8");
}

export function writeText(file: string, content: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

export function removeFile(file: string): void {
  fs.rmSync(file, { force: true });
}

export function readJson<T = Record<string, unknown>>(file: string): T {
  return JSON.parse(readText(file)) as T;
}

export function writeJson(file: string, value: unknown): void {
  writeText(file, JSON.stringify(value, null, 2) + "\n");
}

/** Returns the first candidate (relative to root) that exists. */
export function findFirst(root: string, candidates: string[]): string | undefined {
  return candidates.map((c) => path.join(root, c)).find((c) => exists(c));
}

/** Adds pinned dependencies from VERSIONS to the project's package.json. */
export function addDependencies(
  root: string,
  deps: VersionedPackage[],
  kind: "dependencies" | "devDependencies" = "dependencies",
): void {
  const file = path.join(root, "package.json");
  const pkg = readJson<Record<string, Record<string, string> | undefined>>(file);
  const section = { ...(pkg[kind] ?? {}) };
  for (const dep of deps) section[dep] = VERSIONS[dep];
  pkg[kind] = Object.fromEntries(Object.entries(section).sort(([a], [b]) => a.localeCompare(b)));
  writeJson(file, pkg);
}

export function isEmptyDir(dir: string): boolean {
  if (!exists(dir)) return true;
  const files = fs.readdirSync(dir);
  return files.length === 0 || (files.length === 1 && files[0] === ".git");
}

export function emptyDir(dir: string): void {
  if (!exists(dir)) return;
  for (const file of fs.readdirSync(dir)) {
    if (file === ".git") continue;
    fs.rmSync(path.join(dir, file), { recursive: true, force: true });
  }
}

/**
 * Inserts text into a file once. `marker` identifies whether it is already there,
 * so applying a layer twice is a no-op.
 */
export function insertOnce(
  file: string,
  marker: string,
  insert: (source: string) => string,
): boolean {
  const source = readText(file);
  if (source.includes(marker)) return false;
  const next = insert(source);
  if (next === source) throw new Error(`Could not patch ${file}: anchor not found.`);
  writeText(file, next);
  return true;
}
