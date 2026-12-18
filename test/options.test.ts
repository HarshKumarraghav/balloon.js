import path from "node:path";
import { describe, expect, it } from "vitest";
import { UsageError } from "../src/args.js";
import { draftFromRaw, finalize, toValidPackageName } from "../src/options.js";
import { fromLegacyTemplate } from "../src/registry.js";

const cwd = "/work";
const resolve = (raw: Parameters<typeof draftFromRaw>[0]) =>
  finalize(draftFromRaw(raw, "npm"), cwd, "sunny-kite");

describe("options", () => {
  it("fills sensible defaults", () => {
    const o = resolve({});
    expect(o).toMatchObject({
      root: path.resolve(cwd, "sunny-kite"),
      projectName: "sunny-kite",
      framework: "next",
      lang: "ts",
      ui: "tailwind",
      aiChat: false,
      agents: true,
      pm: "npm",
      install: true,
      git: true,
    });
  });

  it("defaults UI to none where tailwind is unavailable", () => {
    expect(resolve({ framework: "lit" }).ui).toBe("none");
    expect(resolve({ framework: "astro" }).lang).toBe("ts");
  });

  it("validates combinations", () => {
    expect(() => resolve({ framework: "next", lang: "js", ui: "shadcn" })).toThrow(/not available/);
    expect(() => resolve({ framework: "vue", ui: "mui" })).toThrow(UsageError);
    expect(() => resolve({ framework: "react", aiChat: true })).toThrow(/ai-chat/);
    expect(() => resolve({ framework: "astro", lang: "js" })).toThrow(/only available/);
    expect(() => resolve({ framework: "angular" })).toThrow(/Unknown framework/);
    expect(() => resolve({ pm: "deno" })).toThrow(/--pm/);
    expect(() => resolve({ dir: "My App" })).toThrow(/valid package name/);
  });

  it("accepts v4 template names", () => {
    expect(resolve({ template: "react-tw-ts" })).toMatchObject({
      framework: "react",
      lang: "ts",
      ui: "tailwind",
    });
    expect(fromLegacyTemplate("next-app-cui-js")).toEqual({
      framework: "next",
      lang: "js",
      ui: "chakra",
    });
    expect(fromLegacyTemplate("react-swc-mui")).toEqual({
      framework: "react",
      lang: "js",
      ui: "mui",
    });
    expect(fromLegacyTemplate("svelte-ts")).toEqual({
      framework: "svelte",
      lang: "ts",
      ui: "none",
    });
    expect(fromLegacyTemplate("custom-svelte-kit")?.framework).toBe("sveltekit");
    expect(fromLegacyTemplate("angular")).toBeUndefined();
  });

  it("makes valid package names", () => {
    expect(toValidPackageName("My Cool App")).toBe("my-cool-app");
    expect(toValidPackageName("__")).toBe("balloon-app");
  });
});
