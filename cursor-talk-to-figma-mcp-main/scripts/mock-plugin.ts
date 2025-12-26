import WebSocket from "ws";

const WS_URL = "ws://localhost:3055";
const CHANNEL = "default";

console.log(`Connecting to ${WS_URL}...`);
const ws = new WebSocket(WS_URL);

ws.on("open", () => {
  console.log("Connected to WebSocket");
  // Join channel
  ws.send(JSON.stringify({
    type: "join",
    channel: CHANNEL
  }));
});

ws.on("message", (data) => {
  const msg = JSON.parse(data.toString());
  console.log("Received:", JSON.stringify(msg, null, 2));

  if (msg.type === "system") {
    console.log("System message:", msg.message);
  } else if ((msg.type === "message" || msg.type === "broadcast") && msg.message && msg.message.command === "generate_ui_layout") {
    const commandId = msg.message.id;
    console.log(`Received command generate_ui_layout with ID ${commandId}`);

    // Send progress updates
    const sendProgress = (progress, status, message) => {
      const update = {
        id: commandId,
        type: "progress_update",
        channel: CHANNEL,
        message: {
          id: commandId,
          type: "progress_update",
          data: {
            commandId,
            commandType: "generate_ui_layout",
            status,
            progress,
            totalItems: 100,
            processedItems: progress,
            message,
            timestamp: Date.now()
          }
        }
      };
      console.log(`Sending progress: ${progress}%`);
      ws.send(JSON.stringify(update));
    };

    setTimeout(() => sendProgress(10, "started", "Mock started"), 500);
    setTimeout(() => sendProgress(50, "in_progress", "Mock processing"), 1000);
    setTimeout(() => {
      sendProgress(100, "completed", "Mock completed");
      
      // Send final result
      const result = {
        id: commandId,
        type: "message",
        channel: CHANNEL,
        message: {
          id: commandId,
          result: {
            message: "Layout generated successfully (Mock)",
            containers: [{ id: "mock-1", name: "Mock Container" }]
          }
        }
      };
      console.log("Sending final result");
      ws.send(JSON.stringify(result));
    }, 2000);
  }
});

ws.on("error", (err) => {
  console.error("WebSocket error:", err);
});
