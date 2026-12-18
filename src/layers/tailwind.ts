import path from "node:path";
import {
  addDependencies,
  exists,
  findFirst,
  insertOnce,
  readText,
  removeFile,
  writeText,
} from "../fs-utils.js";
import type { LayerContext } from "./index.js";

const IMPORT = `@import "tailwindcss";`;

/**
 * Tailwind CSS v4 for Vite projects: the @tailwindcss/vite plugin plus one
 * `@import "tailwindcss"` in the global stylesheet. (Next.js and SvelteKit get
 * Tailwind from their own generators.)
 */
export function tailwindLayer(ctx: LayerContext): void {
  const { root, isTs } = ctx;
  addDependencies(root, ["tailwindcss", "@tailwindcss/vite"], "devDependencies");
  patchViteConfig(root, isTs);

  if (ctx.framework.id === "react") {
    writeReactDemo(ctx);
    return;
  }

  const css = findFirst(root, ["src/index.css", "src/style.css", "src/app.css"]);
  if (!css) throw new Error("Tailwind: could not find the global stylesheet in src/.");
  insertOnce(css, IMPORT, (source) => `${IMPORT}\n\n${source}`);
}

export function patchViteConfig(root: string, isTs: boolean): void {
  const config = findFirst(root, ["vite.config.ts", "vite.config.js", "vite.config.mjs"]);
  if (!config) {
    writeText(
      path.join(root, isTs ? "vite.config.ts" : "vite.config.js"),
      `import tailwindcss from '@tailwindcss/vite'\nimport { defineConfig } from 'vite'\n\n` +
        `// https://vite.dev/config/\nexport default defineConfig({\n  plugins: [tailwindcss()],\n})\n`,
    );
    return;
  }
  insertOnce(config, "@tailwindcss/vite", (source) => {
    const withPlugin = source.replace(/plugins:\s*\[/, (m) => `${m}tailwindcss(), `);
    if (withPlugin === source) return source;
    return `import tailwindcss from '@tailwindcss/vite'\n${withPlugin}`;
  });
}

function writeReactDemo({ root, componentExt }: LayerContext): void {
  writeText(path.join(root, "src/index.css"), `${IMPORT}\n`);
  removeFile(path.join(root, "src/App.css"));
  const app = path.join(root, `src/App.${componentExt}`);
  if (exists(app) && !readText(app).includes("App.css")) return;
  writeText(
    app,
    `import { useState } from 'react'

export default function App() {
  const [count, setCount] = useState(0)

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-zinc-50 p-8 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <h1 className="text-4xl font-semibold tracking-tight">React + Tailwind CSS</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        Edit <code className="font-mono">src/App.${componentExt}</code> and save to reload.
      </p>
      <button
        type="button"
        onClick={() => setCount((c) => c + 1)}
        className="rounded-lg bg-zinc-900 px-4 py-2 text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900"
      >
        Count is {count}
      </button>
    </main>
  )
}
`,
  );
}
