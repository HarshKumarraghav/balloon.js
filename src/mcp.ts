import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { create, describeOptions, toFailure } from "./create.js";
import { PACKAGE_MANAGERS } from "./pm.js";
import { FRAMEWORKS, UI_LIBRARIES } from "./registry.js";

const frameworkIds = FRAMEWORKS.map((f) => f.id) as [string, ...string[]];
const uiIds = UI_LIBRARIES.map((u) => u.id) as [string, ...string[]];

/**
 * `create-balloon mcp`: stdio MCP server so coding agents can discover the
 * options and scaffold projects without parsing CLI help. stdout carries the
 * protocol, so all generator output is sent to stderr.
 */
export async function startMcpServer(version: string): Promise<void> {
  const server = new McpServer({ name: "create-balloon", version });

  server.registerTool(
    "list_options",
    {
      title: "List scaffold options",
      description:
        "Frameworks, languages, UI libraries and package managers create-balloon supports, with which combinations are valid.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      const info = describeOptions();
      return { content: [{ type: "text", text: JSON.stringify(info, null, 2) }] };
    },
  );

  server.registerTool(
    "scaffold_project",
    {
      title: "Scaffold a project",
      description:
        "Create a new web project with the framework's official generator, then add the UI library, an optional AI chat starter and AGENTS.md/CLAUDE.md. Use dryRun first to see the exact commands. Needs network access. Returns the project path and next steps.",
      inputSchema: {
        directory: z
          .string()
          .describe(
            "Project directory; its last segment becomes the package name (lowercase, dashes).",
          ),
        cwd: z
          .string()
          .optional()
          .describe(
            "Absolute base directory that `directory` is resolved against. Defaults to the server's working directory.",
          ),
        framework: z.enum(frameworkIds).default("next"),
        lang: z.enum(["ts", "js"]).default("ts"),
        ui: z.enum(uiIds).optional().describe("Defaults to tailwind where supported, else none."),
        aiChat: z.boolean().default(false).describe("Vercel AI SDK chat starter (next + ts only)."),
        agents: z.boolean().default(true).describe("Write AGENTS.md and CLAUDE.md."),
        pm: z.enum(PACKAGE_MANAGERS as unknown as [string, ...string[]]).default("npm"),
        install: z.boolean().default(true),
        git: z.boolean().default(true),
        overwrite: z
          .boolean()
          .default(false)
          .describe("Empty the directory first if it is not empty."),
        dryRun: z.boolean().default(false).describe("Return the plan without running it."),
      },
      annotations: { destructiveHint: true, openWorldHint: true, idempotentHint: false },
    },
    async (input) => {
      const cwd = input.cwd ? path.resolve(input.cwd) : process.cwd();
      try {
        const result = await create(
          {
            dir: input.directory,
            framework: input.framework,
            lang: input.lang,
            ui: input.ui,
            aiChat: input.aiChat,
            agents: input.agents,
            pm: input.pm,
            install: input.install,
            git: input.git,
            overwrite: input.overwrite,
            dryRun: input.dryRun,
            yes: true,
            json: true,
          },
          { cwd, hooks: { childOutput: "stderr" } },
        );
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      } catch (error) {
        return {
          isError: true,
          content: [{ type: "text", text: JSON.stringify(toFailure(error), null, 2) }],
        };
      }
    },
  );

  await server.connect(new StdioServerTransport());
}
