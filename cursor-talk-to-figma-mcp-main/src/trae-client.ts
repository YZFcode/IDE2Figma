import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";
import { z } from "zod";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  const toolName = process.argv[2];
  let argsJson = process.argv[3] || "{}";

  // Check if argsJson is a file path
  if (argsJson.endsWith(".json")) {
    const fs = await import("fs");
    try {
      if (fs.existsSync(argsJson)) {
        argsJson = fs.readFileSync(argsJson, "utf-8");
      }
    } catch (e) {
      // Ignore if not a file or error reading
    }
  }
  
  let args: any;
  try {
    args = JSON.parse(argsJson);
  } catch (e) {
    console.error("Error parsing JSON arguments:", e);
    process.exit(1);
  }

  // Define the path to the server script relative to the project root
  const serverScriptPath = "src/talk_to_figma_mcp/server.ts";

  const serverArgs = ["run", serverScriptPath];
  const channelArg = process.argv.find(arg => arg.startsWith('--channel='));
  if (channelArg) {
    serverArgs.push(channelArg);
  }

  const transport = new StdioClientTransport({
    command: "bun",
    args: serverArgs
  });

  const client = new Client(
    {
      name: "TraeClient",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  try {
    await client.connect(transport);

    // Use provided args or fallback to shadcn demo
    let layoutArgs;
    if (Object.keys(args).length > 0 && args.layoutTree) {
      console.log('\n--- Using provided arguments ---');
      layoutArgs = args;
    } else {
      console.log('\n--- Testing generate_ui_layout (Shadcn Demo) - LONG TIMEOUT ---');
      layoutArgs = JSON.parse(fs.readFileSync(path.join(__dirname, '../args_shadcn_demo.json'), 'utf-8'));
    }
    
    const layoutResult = await client.request(
      {
        method: "tools/call",
        params: {
          name: 'generate_ui_layout',
          arguments: {
            layoutTree: layoutArgs.layoutTree,
            device: layoutArgs.device,
            modes: layoutArgs.modes,
            orientation: layoutArgs.orientation
          }
        }
      },
      z.any(),
      { timeout: 300000 }
    );
    console.log('Result:', JSON.stringify(layoutResult, null, 2));
  } catch (error) {
      console.error("MCP Execution Error:", error);
      process.exit(1);
  } finally {
      await client.close();
  }
}

main().catch(console.error);
