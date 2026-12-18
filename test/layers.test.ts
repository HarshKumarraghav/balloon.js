import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { applyLayer } from "../src/layers/index.js";
import { draftFromRaw, finalize } from "../src/options.js";
import { VERSIONS } from "../src/versions.js";

let dir: string;
const write = (rel: string, content: string) => {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), content);
};
const read = (rel: string) => fs.readFileSync(path.join(dir, rel), "utf8");
const options = (raw: Parameters<typeof draftFromRaw>[0]) =>
  finalize(draftFromRaw({ ...raw, dir }, "pnpm"), "/", "x");

beforeEach(() => {
  dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "balloon-")), "app");
  fs.mkdirSync(dir);
  write(
    "package.json",
    JSON.stringify({ name: "x", scripts: { dev: "vite", build: "vite build" } }),
  );
});
afterEach(() => fs.rmSync(path.dirname(dir), { recursive: true, force: true }));

describe("tailwind layer", () => {
  it("patches vite.config and the global stylesheet, idempotently", () => {
    write(
      "vite.config.ts",
      "import vue from '@vitejs/plugin-vue'\nexport default defineConfig({\n  plugins: [vue()],\n})\n",
    );
    write("src/style.css", "body { color: red }\n");
    const o = options({ framework: "vue", ui: "tailwind" });
    applyLayer("tailwind", o);
    applyLayer("tailwind", o);
    const config = read("vite.config.ts");
    expect(config.match(/import tailwindcss/g)).toHaveLength(1);
    expect(config).toContain("plugins: [tailwindcss(), vue()]");
    expect(read("src/style.css")).toBe('@import "tailwindcss";\n\nbody { color: red }\n');
    expect(JSON.parse(read("package.json")).devDependencies).toEqual({
      "@tailwindcss/vite": VERSIONS["@tailwindcss/vite"],
      tailwindcss: VERSIONS.tailwindcss,
    });
  });

  it("creates a vite.config when the template has none (vanilla)", () => {
    write("src/style.css", "");
    applyLayer("tailwind", options({ framework: "vanilla", lang: "js", ui: "tailwind" }));
    expect(read("vite.config.js")).toContain("plugins: [tailwindcss()]");
  });
});

describe("ui library layers", () => {
  it("rewrites a Next.js app with providers in the layout", () => {
    write("package.json", JSON.stringify({ name: "x", dependencies: { next: "16.5.3" } }));
    write("src/app/layout.tsx", "old");
    write("src/app/page.tsx", "old");
    write("src/app/page.module.css", "old");
    applyLayer("mui", options({ framework: "next", ui: "mui" }));
    const layout = read("src/app/layout.tsx");
    expect(layout).toContain('from "@mui/material-nextjs/v16-appRouter"');
    expect(layout).toContain(
      "<AppRouterCacheProvider><Providers>{children}</Providers></AppRouterCacheProvider>",
    );
    expect(read("src/components/providers.tsx")).toMatch(/^"use client";/);
    expect(read("src/components/demo.tsx")).toContain("Next.js + Material UI");
    expect(fs.existsSync(path.join(dir, "src/app/page.module.css"))).toBe(false);
  });

  it("writes JS files without type annotations", () => {
    write("src/app/layout.js", "old");
    applyLayer("chakra", options({ framework: "next", lang: "js", ui: "chakra" }));
    const layout = read("src/app/layout.js");
    expect(layout).not.toMatch(/ReactNode|Metadata/);
    expect(layout).toContain("suppressHydrationWarning");
    expect(read("src/components/providers.js")).not.toContain("ReactNode");
  });

  it("wraps a Vite React app", () => {
    write("src/App.jsx", "old");
    write("src/App.css", "old");
    applyLayer("antd", options({ framework: "react", lang: "js", ui: "antd" }));
    expect(read("src/App.jsx")).toContain("<Demo />");
    expect(read("src/Demo.jsx")).toContain('from "antd"');
    expect(fs.existsSync(path.join(dir, "src/App.css"))).toBe(false);
  });
});

describe("agents layer", () => {
  it("merges into an existing AGENTS.md and is idempotent", () => {
    write(
      "AGENTS.md",
      "<!-- BEGIN:nextjs-agent-rules -->\nnext stuff\n<!-- END:nextjs-agent-rules -->\n",
    );
    const o = options({ framework: "next", ui: "shadcn" });
    applyLayer("agents", o);
    applyLayer("agents", o);
    const agents = read("AGENTS.md");
    expect(agents.match(/BEGIN:create-balloon/g)).toHaveLength(1);
    expect(agents).toContain("next stuff");
    expect(agents).toContain("`pnpm build`");
    expect(agents).toContain("npx shadcn@latest add");
    expect(read("CLAUDE.md")).toBe("@AGENTS.md\n");
    expect(JSON.parse(read(".mcp.json")).mcpServers.shadcn.args).toEqual(["shadcn@latest", "mcp"]);
  });

  it("only lists scripts that exist", () => {
    applyLayer("agents", options({ framework: "react", ui: "none" }));
    const agents = read("AGENTS.md");
    expect(agents).toContain("`pnpm dev`");
    expect(agents).not.toContain("pnpm lint");
  });
});

describe("ai-chat layer", () => {
  it("adds route, page, env example and keeps it out of .env* ignore", () => {
    write(".gitignore", "node_modules\n.env*\n");
    applyLayer("ai-chat", options({ framework: "next", aiChat: true }));
    expect(read("src/app/api/chat/route.ts")).toContain("streamText");
    expect(read("src/app/chat/page.tsx")).toContain("useChat");
    expect(read(".env.example")).toContain("AI_GATEWAY_API_KEY=");
    expect(read(".gitignore")).toContain(".env*\n!.env.example");
    expect(Object.keys(JSON.parse(read("package.json")).dependencies)).toEqual([
      "@ai-sdk/react",
      "ai",
      "zod",
    ]);
  });
});
