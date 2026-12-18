import { describe, expect, it } from "vitest";
import { parseCliArgs, UsageError } from "../src/args.js";

describe("parseCliArgs", () => {
  it("parses a full non-interactive invocation", () => {
    const parsed = parseCliArgs([
      "my-app",
      "-f",
      "next",
      "--ts",
      "-u",
      "shadcn",
      "--ai-chat",
      "--pm",
      "pnpm",
      "--no-install",
      "--no-git",
      "--no-agents",
      "-y",
      "--json",
    ]);
    expect(parsed).toEqual({
      command: "create",
      options: expect.objectContaining({
        dir: "my-app",
        framework: "next",
        lang: "ts",
        ui: "shadcn",
        aiChat: true,
        pm: "pnpm",
        install: false,
        git: false,
        agents: false,
        yes: true,
        json: true,
      }),
    });
  });

  it("leaves unspecified booleans undefined so prompts can ask", () => {
    const parsed = parseCliArgs([]);
    expect(parsed.command).toBe("create");
    if (parsed.command === "create") {
      expect(parsed.options.install).toBeUndefined();
      expect(parsed.options.dir).toBeUndefined();
    }
  });

  it("recognises subcommands", () => {
    expect(parseCliArgs(["list", "--json"])).toEqual({ command: "list", json: true });
    expect(parseCliArgs(["mcp"])).toEqual({ command: "mcp" });
    expect(parseCliArgs(["-h"])).toEqual({ command: "help" });
    expect(parseCliArgs(["--version"])).toEqual({ command: "version" });
  });

  it("rejects bad input", () => {
    expect(() => parseCliArgs(["--ts", "--js"])).toThrow(UsageError);
    expect(() => parseCliArgs(["--nope"])).toThrow(UsageError);
    expect(() => parseCliArgs(["a", "b"])).toThrow(UsageError);
  });
});
