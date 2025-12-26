import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

async function main() {
  const serverScriptPath = "src/talk_to_figma_mcp/server.ts";

  const transport = new StdioClientTransport({
    command: "bun",
    args: ["run", serverScriptPath]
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
    console.log("Connecting to MCP server...");
    await client.connect(transport);

    console.log("Creating rectangle...");
    const rectResult = await client.callTool({
      name: "create_rectangle",
      arguments: {
        x: 0,
        y: 0,
        width: 100,
        height: 100,
        name: "Red Rectangle"
      },
    });
    console.log("Rectangle created:", JSON.stringify(rectResult, null, 2));

    // Parse the result to get the ID
    // The result text is like: 'Created rectangle "{"id":"123:456",...}"'
    // This parsing is tricky because the server returns a stringified JSON inside a string.
    // Let's look at server.ts: `Created rectangle "${JSON.stringify(result)}"`
    
    const content = (rectResult as any).content[0].text;
    const jsonMatch = content.match(/Created rectangle "(.*)"/);
    
    if (jsonMatch && jsonMatch[1]) {
      const rectData = JSON.parse(jsonMatch[1].replace(/\\"/g, '"'));
      const rectId = rectData.id;
      console.log(`Rectangle ID: ${rectId}`);

      console.log("Setting color to red...");
      await client.callTool({
        name: "set_fill_color",
        arguments: {
          nodeId: rectId,
          r: 1,
          g: 0,
          b: 0,
          a: 1
        },
      });
      console.log("Color set successfully!");
    } else {
      console.error("Could not parse rectangle ID from response:", content);
    }

  } catch (error) {
      console.error("Error:", error);
  } finally {
      await client.close();
  }
}

main().catch(console.error);
