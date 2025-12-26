import { WebSocket } from "ws";
import { createServer } from "net";

const PORT = 3055;
const HOST = "localhost";

async function checkPort(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer();
    server.once("error", (err: any) => {
      if (err.code === "EADDRINUSE") {
        resolve(true);
      } else {
        resolve(false);
      }
    });
    server.once("listening", () => {
      server.close();
      resolve(false);
    });
    server.listen(port);
  });
}

async function checkWebSocket(): Promise<void> {
  console.log("Checking WebSocket connection...");
  const ws = new WebSocket(`ws://${HOST}:${PORT}`);

  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      console.error("❌ WebSocket connection timed out");
      ws.terminate();
      resolve();
    }, 5000);

    ws.on("open", () => {
      console.log("✅ WebSocket connected successfully");
      ws.send(JSON.stringify({ type: "join", channel: "health-check" }));
    });

    ws.on("message", (data) => {
      try {
        const message = JSON.parse(data.toString());
        if (message.type === "system") {
          console.log(`✅ Received system message: ${JSON.stringify(message)}`);
          clearTimeout(timeout);
          ws.close();
          resolve();
        }
      } catch (err) {
        console.error("❌ Error parsing message:", err);
      }
    });

    ws.on("error", (err) => {
      console.error("❌ WebSocket error:", err.message);
      clearTimeout(timeout);
      resolve();
    });
  });
}

async function main() {
  console.log("=== Global Health Check ===");
  
  const isPortInUse = await checkPort(PORT);
  if (isPortInUse) {
    console.log(`✅ Port ${PORT} is in use (Socket server likely running)`);
    await checkWebSocket();
  } else {
    console.error(`❌ Port ${PORT} is NOT in use. Is the socket server running?`);
    console.log("Run 'npm run socket' to start the socket server.");
  }
  
  console.log("\n=== Debugging Tips ===");
  console.log("1. Ensure 'npm run socket' is running in a terminal.");
  console.log("2. Ensure the Figma plugin is running and connected.");
  console.log("3. Check the Figma console (Plugins -> Development -> Open Console) for errors.");
  console.log("4. Ensure the MCP server is running (usually managed by Cursor/Trae).");
}

main();
