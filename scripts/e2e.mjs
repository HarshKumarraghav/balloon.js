// End-to-end check: scaffold real projects with the built CLI, install them and
// run their production build. This is what keeps templates from rotting.
//
//   node scripts/e2e.mjs                 # full matrix
//   node scripts/e2e.mjs --subset core   # fast PR subset
//   node scripts/e2e.mjs --filter next   # only cases whose name contains "next"
//   node scripts/e2e.mjs --pm pnpm --concurrency 2
import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: {
    subset: { type: "string", default: "full" },
    filter: { type: "string" },
    pm: { type: "string", default: "npm" },
    concurrency: { type: "string", default: "3" },
    keep: { type: "boolean", default: false },
  },
});

/** [name, cli args, core?] */
const CASES = [
  ["next-ts-tailwind", ["-f", "next", "--ts", "-u", "tailwind"], true],
  ["next-js-none", ["-f", "next", "--js", "-u", "none"], false],
  ["next-ts-shadcn-ai", ["-f", "next", "--ts", "-u", "shadcn", "--ai-chat"], true],
  ["next-ts-mui", ["-f", "next", "--ts", "-u", "mui"], true],
  ["next-ts-chakra", ["-f", "next", "--ts", "-u", "chakra"], false],
  ["next-js-chakra", ["-f", "next", "--js", "-u", "chakra"], false],
  ["next-ts-antd", ["-f", "next", "--ts", "-u", "antd"], false],
  ["next-js-antd", ["-f", "next", "--js", "-u", "antd"], false],
  ["next-js-mui", ["-f", "next", "--js", "-u", "mui"], false],
  ["react-ts-tailwind", ["-f", "react", "--ts", "-u", "tailwind"], true],
  ["react-js-tailwind", ["-f", "react", "--js", "-u", "tailwind"], false],
  ["react-ts-shadcn", ["-f", "react", "--ts", "-u", "shadcn"], true],
  ["react-ts-mui", ["-f", "react", "--ts", "-u", "mui"], false],
  ["react-ts-chakra", ["-f", "react", "--ts", "-u", "chakra"], true],
  ["react-js-antd", ["-f", "react", "--js", "-u", "antd"], false],
  ["react-ts-antd", ["-f", "react", "--ts", "-u", "antd"], false],
  ["vue-ts-tailwind", ["-f", "vue", "--ts", "-u", "tailwind"], true],
  ["svelte-ts-tailwind", ["-f", "svelte", "--ts", "-u", "tailwind"], false],
  ["solid-js-tailwind", ["-f", "solid", "--js", "-u", "tailwind"], false],
  ["preact-ts-tailwind", ["-f", "preact", "--ts", "-u", "tailwind"], false],
  ["lit-ts", ["-f", "lit", "--ts"], false],
  ["vanilla-js-tailwind", ["-f", "vanilla", "--js", "-u", "tailwind"], false],
  ["vanilla-ts-tailwind", ["-f", "vanilla", "--ts", "-u", "tailwind"], false],
  ["sveltekit-ts-tailwind", ["-f", "sveltekit", "--ts", "-u", "tailwind"], true],
  ["astro-ts", ["-f", "astro"], false],
  ["nuxt-ts", ["-f", "nuxt"], false],
];

const repo = path.resolve(import.meta.dirname, "..");
const work = path.join(repo, ".e2e");
const cli = path.join(repo, "index.js");

const selected = CASES.filter(
  ([name, , core]) =>
    (values.subset !== "core" || core) &&
    (!values.filter || values.filter.split(",").some((f) => name.includes(f))),
);

function run(cmd, args, cwd, log) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
      shell: process.platform === "win32",
    });
    let out = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", async (code) => {
      await writeFile(log, out, { flag: "a" });
      resolve({ code: code ?? 1, out });
    });
  });
}

async function runCase([name, args]) {
  const started = Date.now();
  const log = path.join(work, `${name}.log`);
  await rm(path.join(work, name), { recursive: true, force: true });
  const scaffold = await run(
    "node",
    [cli, name, ...args, "--pm", values.pm, "--no-git", "--json"],
    work,
    log,
  );
  if (scaffold.code !== 0) return { name, ok: false, stage: "scaffold", started };
  const build = await run(values.pm, ["run", "build"], path.join(work, name), log);
  if (build.code !== 0) return { name, ok: false, stage: "build", started };
  if (!values.keep) await rm(path.join(work, name), { recursive: true, force: true });
  return { name, ok: true, started };
}

await mkdir(work, { recursive: true });
console.log(`Running ${selected.length} case(s) with ${values.pm}, logs in ${work}/`);

const results = [];
const queue = [...selected];
await Promise.all(
  Array.from({ length: Number(values.concurrency) }, async () => {
    while (queue.length) {
      const result = await runCase(queue.shift());
      const secs = ((Date.now() - result.started) / 1000).toFixed(0);
      console.log(
        `${result.ok ? "✔" : "✖"} ${result.name} (${secs}s)${result.ok ? "" : ` failed at ${result.stage}, see .e2e/${result.name}.log`}`,
      );
      results.push(result);
    }
  }),
);

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exitCode = failed.length ? 1 : 0;
