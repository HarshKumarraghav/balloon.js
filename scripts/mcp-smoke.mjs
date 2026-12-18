// Starts `create-balloon mcp` over stdio with a real MCP client and checks both
// tools respond. Uses dryRun, so it needs no network. Run after `pnpm build`.
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const cli = path.resolve(import.meta.dirname, "../index.js");
const client = new Client({ name: "smoke", version: "0.0.0" });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [cli, "mcp"] }));

const { tools } = await client.listTools();
assert.deepEqual(tools.map((t) => t.name).sort(), ["list_options", "scaffold_project"]);

const list = await client.callTool({ name: "list_options", arguments: {} });
const options = JSON.parse(list.content[0].text);
assert.ok(options.frameworks.some((f) => f.id === "next"));

const plan = await client.callTool({
  name: "scaffold_project",
  arguments: {
    directory: "smoke-app",
    cwd: os.tmpdir(),
    framework: "react",
    ui: "mui",
    dryRun: true,
  },
});
const result = JSON.parse(plan.content[0].text);
assert.equal(result.ok, true);
assert.equal(result.dryRun, true);
assert.ok(result.steps.some((s) => s.title === "Add Material UI"));

const bad = await client.callTool({
  name: "scaffold_project",
  arguments: { directory: "x", framework: "vue", ui: "shadcn", dryRun: true },
});
assert.equal(bad.isError, true);

await client.close();
console.log("MCP smoke test passed");
