import WebSocket from "ws";
import fs from "fs";
import path from "path";

const PORT = 3055;
const CHANNEL = "default"; // Plugin joins 'default' by default

// Read the arguments
const argsPath = path.join(process.cwd(), "args_login_mobile.json");
const argsContent = JSON.parse(fs.readFileSync(argsPath, "utf-8"));

console.log("🚀 Connecting to WebSocket server...");
const ws = new WebSocket(`ws://localhost:${PORT}`);

ws.on("open", () => {
  console.log(`✅ Connected. Joining channel '${CHANNEL}'...`);
  
  // 1. Join Channel
  ws.send(JSON.stringify({
    type: "join",
    channel: CHANNEL
  }));
});

ws.on("message", (data) => {
  const msg = JSON.parse(data.toString());
  
  // Wait for join confirmation
  if (msg.type === "system" && msg.message?.result?.includes("Connected to channel")) {
    console.log("✅ Joined channel. Sending generate_ui_layout command...");
    
    // 2. Send Command
    const commandId = Math.random().toString(36).substring(7);
    ws.send(JSON.stringify({
      type: "message",
      channel: CHANNEL,
      message: {
        command: "generate_ui_layout",
        id: commandId,
        params: argsContent
      }
    }));
    
    console.log(`📨 Command sent (ID: ${commandId}). Check Figma for updates.`);
    
    // We can close after a short delay to ensure message is sent
    setTimeout(() => {
      console.log("👋 Closing connection.");
      ws.close();
      process.exit(0);
    }, 2000);
  }
  
  // Log any errors
  if (msg.type === "error") {
    console.error("❌ Error:", msg.message);
    if (msg.code === "NO_PEERS") {
      console.error("\n⚠️  TROUBLESHOOTING:");
      console.error("1. Open Figma and launch the 'Cursor Talk To Figma' plugin.");
      console.error("2. Ensure the plugin shows 'Connected'.");
      console.error("3. If it is connected, try clicking 'Disconnect' then 'Connect' again.");
    }
    process.exit(1);
  }
});

ws.on("error", (err) => {
  console.error("❌ WebSocket error:", err.message);
  process.exit(1);
});
