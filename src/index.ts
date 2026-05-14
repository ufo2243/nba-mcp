#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { pathToFileURL } from "node:url";
import { registerNbaTools } from "./tools.js";

export function createServer(): McpServer {
  const server = new McpServer(
    {
      name: "nba-mcp",
      version: "0.1.0",
    },
    {
      instructions:
        "Use these tools to fetch NBA live data and stats from NBA.com. Prefer live tools for current games. Stats tools may fail from cloud/datacenter networks because stats.nba.com applies bot and IP protection.",
    },
  );

  registerNbaTools(server);
  return server;
}

async function main(): Promise<void> {
  const server = createServer();
  const transport = new StdioServerTransport();

  process.on("SIGINT", async () => {
    await server.close();
    process.exit(0);
  });

  await server.connect(transport);
}

if (isMainModule()) {
  main().catch((error) => {
    console.error("nba-mcp failed to start", error);
    process.exit(1);
  });
}

function isMainModule(): boolean {
  return process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
}
