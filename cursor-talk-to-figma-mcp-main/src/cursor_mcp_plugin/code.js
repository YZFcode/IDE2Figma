// This is the main code file for the Cursor MCP Figma plugin
// It handles Figma API commands

// Plugin state
const state = {
  serverPort: 3055, // Default port
};

function generateCommandId() {
  return Math.random().toString(36).substr(2, 9);
}

// Helper function for progress updates
function sendProgressUpdate(
  commandId,
  commandType,
  status,
  progress,
  totalItems,
  processedItems,
  message,
  payload = null
) {
  const update = {
    type: "command_progress",
    commandId,
    commandType,
    status,
    progress,
    totalItems,
    processedItems,
    message,
    timestamp: Date.now(),
  };

  // Add optional chunk information if present
  if (payload) {
    if (
      payload.currentChunk !== undefined &&
      payload.totalChunks !== undefined
    ) {
      update.currentChunk = payload.currentChunk;
      update.totalChunks = payload.totalChunks;
      update.chunkSize = payload.chunkSize;
    }
    update.payload = payload;
  }

  // Send to UI
  figma.ui.postMessage(update);
  console.log(`Progress update: ${status} - ${progress}% - ${message}`);

  return update;
}

// Show UI
figma.showUI(__html__, { width: 350, height: 450 });

// Plugin commands from UI
figma.ui.onmessage = async (msg) => {
  // 3. Add "Vital Signs" Log
  console.log("🚀 [Figma] 收到消息，类型:", msg.type, "ID:", msg.id);
  console.log('[Figma] ui.onmessage received:', msg);
  
  // 1. Robust error handling for the entire message processing
  try {
    if (!msg || !msg.type) {
      console.warn('[Figma] Received invalid message format');
      return;
    }

    switch (msg.type) {
      case "update-settings":
        updateSettings(msg);
        break;
      case "notify":
        figma.notify(msg.message);
        break;
      case "close-plugin":
        figma.closePlugin();
        break;
      case "execute-command":
        // Execute commands received from UI (which gets them from WebSocket)
        console.log(`[Figma] Executing command: ${msg.command}, ID: ${msg.id}`);
        try {
          const result = await handleCommand(msg.command, msg.params);
          console.log(`[Figma] Command ${msg.command} success, sending result`);
          // Send result back to UI
          figma.ui.postMessage({
            type: "command-result",
            id: msg.id,
            result,
          });
        } catch (error) {
          console.error(`[Figma] Command ${msg.command} failed:`, error);
          // 2. FORCE RESPONSE on error
          figma.ui.postMessage({
            type: "command-error",
            id: msg.id,
            error: error.message || String(error) || "Error executing command",
          });
        }
        break;
      default:
        console.log(`[Figma] Unknown message type: ${msg.type}`);
    }
  } catch (globalError) {
    console.error('[Figma] Critical error in ui.onmessage:', globalError);
    // Attempt to report critical error if we have an ID
    if (msg && msg.id) {
       figma.ui.postMessage({
         type: "command-error",
         id: msg.id,
         error: `Critical Plugin Error: ${globalError.message || String(globalError)}`
       });
    }
  }
};

// Listen for plugin commands from menu
figma.on("run", ({ command }) => {
  figma.ui.postMessage({ type: "auto-connect" });
});

// Update plugin settings
function updateSettings(settings) {
  if (settings.serverPort) {
    state.serverPort = settings.serverPort;
  }

  figma.clientStorage.setAsync("settings", {
    serverPort: state.serverPort,
  });
}

// Handle commands from UI
async function handleCommand(command, params) {
  const normalizedCommand = typeof command === "string" ? command.trim() : command;
  console.log(`[Figma] handleCommand called with: ${normalizedCommand}`, params);
  switch (normalizedCommand) {
    case "get_document_info":
      return await getDocumentInfo();
    case "get_selection":
      return await getSelection();
    case "get_node_info":
      if (!params || !params.nodeId) {
        throw new Error("Missing nodeId parameter");
      }
      return await getNodeInfo(params.nodeId);
    case "get_nodes_info":
      if (!params || !params.nodeIds || !Array.isArray(params.nodeIds)) {
        throw new Error("Missing or invalid nodeIds parameter");
      }
      return await getNodesInfo(params.nodeIds);
    case "read_my_design":
      return await readMyDesign();
    case "create_rectangle":
      return await createRectangle(params);
    case "create_frame":
      return await createFrame(params);
    case "create_text":
      return await createText(params);
    case "set_fill_color":
      return await setFillColor(params);
    case "set_stroke_color":
      return await setStrokeColor(params);
    case "move_node":
      return await moveNode(params);
    case "resize_node":
      return await resizeNode(params);
    case "delete_node":
      return await deleteNode(params);
    case "delete_multiple_nodes":
      return await deleteMultipleNodes(params);
    case "get_styles":
      return await getStyles();
    case "get_local_components":
      return await getLocalComponents();
    // case "get_team_components":
    //   return await getTeamComponents();
    case "create_component_instance":
      return await createComponentInstance(params);
    case "export_node_as_image":
      return await exportNodeAsImage(params);
    case "set_corner_radius":
      return await setCornerRadius(params);
    case "set_text_content":
      return await setTextContent(params);
    case "clone_node":
      return await cloneNode(params);
    case "scan_text_nodes":
      return await scanTextNodes(params);
    case "set_multiple_text_contents":
      return await setMultipleTextContents(params);
    case "get_annotations":
      return await getAnnotations(params);
    case "set_annotation":
      return await setAnnotation(params);
    case "scan_nodes_by_types":
      return await scanNodesByTypes(params);
    case "set_multiple_annotations":
      return await setMultipleAnnotations(params);
    case "get_instance_overrides":
      // Check if instanceNode parameter is provided
      if (params && params.instanceNodeId) {
        // Get the instance node by ID
        const instanceNode = await figma.getNodeByIdAsync(params.instanceNodeId);
        if (!instanceNode) {
          throw new Error(`Instance node not found with ID: ${params.instanceNodeId}`);
        }
        return await getInstanceOverrides(instanceNode);
      }
      // Call without instance node if not provided
      return await getInstanceOverrides();

    case "set_instance_overrides":
      // Check if instanceNodeIds parameter is provided
      if (params && params.targetNodeIds) {
        // Validate that targetNodeIds is an array
        if (!Array.isArray(params.targetNodeIds)) {
          throw new Error("targetNodeIds must be an array");
        }

        // Get the instance nodes by IDs
        const targetNodes = await getValidTargetInstances(params.targetNodeIds);
        if (!targetNodes.success) {
          figma.notify(targetNodes.message);
          return { success: false, message: targetNodes.message };
        }

        if (params.sourceInstanceId) {

          // get source instance data
          let sourceInstanceData = null;
          sourceInstanceData = await getSourceInstanceData(params.sourceInstanceId);

          if (!sourceInstanceData.success) {
            figma.notify(sourceInstanceData.message);
            return { success: false, message: sourceInstanceData.message };
          }
          return await setInstanceOverrides(targetNodes.targetInstances, sourceInstanceData);
        } else {
          throw new Error("Missing sourceInstanceId parameter");
        }
      }
    case "set_layout_mode":
      return await setLayoutMode(params);
    case "set_padding":
      return await setPadding(params);
    case "set_axis_align":
      return await setAxisAlign(params);
    case "set_layout_sizing":
      return await setLayoutSizing(params);
    case "set_item_spacing":
      return await setItemSpacing(params);
    case "get_reactions":
      if (!params || !params.nodeIds || !Array.isArray(params.nodeIds)) {
        throw new Error("Missing or invalid nodeIds parameter");
      }
      return await getReactions(params.nodeIds);  
    case "set_default_connector":
      return await setDefaultConnector(params);
    case "create_connections":
      return await createConnections(params);
    case "set_focus":
      return await setFocus(params);
    case "set_selections":
      return await setSelections(params);
    case "create_nodes":
      return await handleCreateNodes(params);
    case "generate_ui_layout":
      return await handleGenerateLayout(params);
    default:
      throw new Error(`Unknown command: ${normalizedCommand}`);
  }
}

// Command implementations

async function getDocumentInfo() {
  await figma.currentPage.loadAsync();
  const page = figma.currentPage;
  return {
    name: page.name,
    id: page.id,
    type: page.type,
    children: page.children.map((node) => ({
      id: node.id,
      name: node.name,
      type: node.type,
    })),
    currentPage: {
      id: page.id,
      name: page.name,
      childCount: page.children.length,
    },
    pages: [
      {
        id: page.id,
        name: page.name,
        childCount: page.children.length,
      },
    ],
  };
}

async function getSelection() {
  return {
    selectionCount: figma.currentPage.selection.length,
    selection: figma.currentPage.selection.map((node) => ({
      id: node.id,
      name: node.name,
      type: node.type,
      visible: node.visible,
    })),
  };
}

function rgbaToHex(color) {
  try {
    if (!color) return "#000000";
    var r = Math.round((color.r || 0) * 255);
    var g = Math.round((color.g || 0) * 255);
    var b = Math.round((color.b || 0) * 255);
    var a = color.a !== undefined ? Math.round(color.a * 255) : 255;

    if (a === 255) {
      return (
        "#" +
        [r, g, b]
          .map((x) => {
            return x.toString(16).padStart(2, "0");
          })
          .join("")
      );
    }

    return (
      "#" +
      [r, g, b, a]
        .map((x) => {
          return x.toString(16).padStart(2, "0");
        })
        .join("")
    );
  } catch (e) {
    console.error('rgbaToHex failed:', e);
    return "#000000";
  }
}

function hexToRgb(hex) {
  try {
    if (!hex || typeof hex !== 'string') return { r: 0, g: 0, b: 0, a: 1 };
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})?$/i.exec(hex);
    return result ? {
      r: parseInt(result[1], 16) / 255,
      g: parseInt(result[2], 16) / 255,
      b: parseInt(result[3], 16) / 255,
      a: result[4] !== undefined ? parseInt(result[4], 16) / 255 : 1
    } : { r: 0, g: 0, b: 0, a: 1 };
  } catch (e) {
    console.error('hexToRgb failed:', e);
    return { r: 0, g: 0, b: 0, a: 1 };
  }
}

function hexToFigmaRGB(hex) {
  try {
    const rgb = hexToRgb(hex);
    return {
      r: rgb.r,
      g: rgb.g,
      b: rgb.b
    };
  } catch (e) {
    console.error('hexToFigmaRGB failed:', e);
    return { r: 0, g: 0, b: 0 };
  }
}

async function handleCreateNodes(params) {
  console.log('[Figma] handleCreateNodes called with:', params);
  
  try {
    const { nodes } = params;
    if (!nodes || !Array.isArray(nodes)) {
      console.error('[Figma] Invalid nodes parameter:', nodes);
      throw new Error("Missing or invalid nodes parameter");
    }

    const newNodes = [];

    for (const nodeProps of nodes) {
      console.log('[Figma] Processing node:', nodeProps);
      let node;

      if (nodeProps.type === "RECTANGLE") {
        node = figma.createRectangle();
      } else if (nodeProps.type === "FRAME") {
        node = figma.createFrame();
        if (nodeProps.layoutMode && nodeProps.layoutMode !== "NONE") {
          node.layoutMode = nodeProps.layoutMode;
          if (nodeProps.itemSpacing) {
            node.itemSpacing = nodeProps.itemSpacing;
          }
          if (nodeProps.primaryAxisAlignItems) {
            node.primaryAxisAlignItems = nodeProps.primaryAxisAlignItems;
          }
          if (nodeProps.counterAxisAlignItems) {
            node.counterAxisAlignItems = nodeProps.counterAxisAlignItems;
          }
        }
      } else if (nodeProps.type === "ELLIPSE") {
        node = figma.createEllipse();
      } else if (nodeProps.type === "TEXT") {
        console.log('[Figma] Loading font Inter/Regular...');
        await figma.loadFontAsync({ family: "Inter", style: "Regular" });
        node = figma.createText();
        if (nodeProps.textContent) {
          node.characters = nodeProps.textContent;
        }
        if (nodeProps.fontSize) {
          node.fontSize = nodeProps.fontSize;
        }
      }

      if (node) {
        console.log(`[Figma] Created node ${node.type} with ID ${node.id}`);
        node.x = nodeProps.x;
        node.y = nodeProps.y;
        node.resize(nodeProps.width, nodeProps.height);
        node.name = nodeProps.name;

        if (nodeProps.fillColor) {
          console.log(`[Figma] Setting fill color: ${nodeProps.fillColor}`);
          const rgb = hexToFigmaRGB(nodeProps.fillColor);
          console.log(`[Figma] Converted RGB:`, rgb);
          node.fills = [{
            type: 'SOLID',
            color: rgb
          }];
        }

        if (nodeProps.cornerRadius) {
          node.cornerRadius = nodeProps.cornerRadius;
        }
        
        figma.currentPage.appendChild(node);
        newNodes.push(node);
      } else {
        console.warn(`[Figma] Failed to create node of type: ${nodeProps.type}`);
      }
    }

    if (newNodes.length > 0) {
      console.log(`[Figma] Selecting and zooming to ${newNodes.length} new nodes`);
      figma.currentPage.selection = newNodes;
      figma.viewport.scrollAndZoomIntoView(newNodes);
    }

    return {
      count: newNodes.length,
      nodeIds: newNodes.map(n => n.id)
    };
  } catch (error) {
    console.error('[Figma] Error in handleCreateNodes:', error);
    throw error;
  }
}

// Intelligent Design System Constants
const DeviceMap = {
  'iPhone 14': { width: 390, height: 844 },
  'Desktop': { width: 1440, height: 1024 },
  'Desktop Large': { width: 1920, height: 1080 },
  'MacBook Pro 14': { width: 1512, height: 982 },
  'iPad Mini': { width: 744, height: 1133 },
  'iPad Pro 11': { width: 834, height: 1194 },
  'iPad Pro 12.9': { width: 1024, height: 1366 }
};

const ThemeMap = {
  // shadcn/ui Zinc Theme
  'bg-background': { light: "#FFFFFF", dark: "#09090B" },
  'bg-surface': { light: "#FFFFFF", dark: "#09090B" }, // Card background
  'bg-card': { light: "#FFFFFF", dark: "#09090B" },
  'bg-primary': { light: "#18181B", dark: "#FAFAFA" }, // Primary Button
  'bg-secondary': { light: "#F4F4F5", dark: "#27272A" }, // Secondary Button/Background
  'bg-muted': { light: "#F4F4F5", dark: "#27272A" },
  
  'text-primary': { light: "#09090B", dark: "#FAFAFA" },
  'text-secondary': { light: "#71717A", dark: "#A1A1AA" }, // Muted text
  'text-muted': { light: "#71717A", dark: "#A1A1AA" },
  'text-inverse': { light: "#FAFAFA", dark: "#09090B" }, // Text on primary button

  'border-default': { light: "#E4E4E7", dark: "#27272A" },
  'border-input': { light: "#E4E4E7", dark: "#27272A" },
  
  'brand-color': { light: "#18181B", dark: "#FAFAFA" }, // Map brand to primary for shadcn style
};

// Helper for image loading with timeout
const loadImageWithTimeout = async (url, timeout = 10000) => {
  return Promise.race([
    figma.createImageAsync(url),
    new Promise((_, reject) => setTimeout(() => reject(new Error('Image load timeout')), timeout))
  ]);
};

// Helper for font loading with timeout
const loadFontWithTimeout = async (font, timeout = 5000) => {
  return Promise.race([
    figma.loadFontAsync(font),
    new Promise((_, reject) => setTimeout(() => reject(new Error(`Font load timeout: ${font.family} ${font.style}`)), timeout))
  ]);
};

async function handleGenerateLayout(params) {
  console.log('[Figma] handleGenerateLayout called with:', params);
  const commandId = params.commandId || generateCommandId(); // Ensure we have a commandId
  try {
    sendProgressUpdate(commandId, "generate_ui_layout", "started", 0, 100, 0, "Starting layout generation...");

    const { layoutTree, device, modes, orientation } = params;
    
    // Validation
    if (!modes || !Array.isArray(modes) || modes.length === 0) {
      throw new Error("Invalid 'modes' parameter. Expected non-empty array.");
    }
    
    sendProgressUpdate(commandId, "generate_ui_layout", "in_progress", 10, 100, 10, "Resolving device settings...");

    // 1. Resolve Device
    const deviceConfig = DeviceMap[device] || DeviceMap['iPhone 14'];
    let width = deviceConfig.width;
    let height = deviceConfig.height;

    // Handle Orientation Logic
    if (orientation === 'landscape') {
      if (height > width) {
        [width, height] = [height, width]; // Swap
      }
    } else {
      const isDesktop = device.toLowerCase().includes('desktop') || device.toLowerCase().includes('macbook');
      if (!isDesktop && width > height) {
        [width, height] = [height, width]; // Swap
      }
    }

    // Pre-load common fonts to avoid repeated await calls in loop
    sendProgressUpdate(commandId, "generate_ui_layout", "in_progress", 20, 100, 20, "Pre-loading fonts...");
    console.log('[Figma] Pre-loading fonts...');
    try {
        await loadFontWithTimeout({ family: "Inter", style: "Regular" });
    } catch (e) {
        console.warn(`[Figma] Font pre-load failed:`, e);
        // Don't fail here, try to continue
    }

    console.log(`[Figma] Using device: ${device} (${width}x${height}) - ${orientation || 'default'}`);

    const createdContainers = [];
    let xOffset = 0;
    const GAP = width + 100;

    // 2. Loop through modes
    for (const [index, mode] of modes.entries()) {
      const progress = 30 + Math.floor(((index + 1) / modes.length) * 60);
      sendProgressUpdate(commandId, "generate_ui_layout", "in_progress", progress, 100, progress, `Generating mode: ${mode}`);
      console.log(`[Figma] Generating mode: ${mode}`);
      
      // Create main container for this mode
      const container = figma.createFrame();
      container.name = `${mode.charAt(0).toUpperCase() + mode.slice(1)} - ${device} (${orientation === 'landscape' ? 'Landscape' : 'Portrait'})`;
      container.resize(width, height);
      container.x = xOffset;
      container.y = 0;
      
      // Set background color based on mode (default to bg-surface)
      const bgColor = ThemeMap['bg-surface'][mode];
      if (bgColor) {
        container.fills = [{
          type: 'SOLID',
          color: hexToFigmaRGB(bgColor)
        }];
      }

      // Render recursive tree
      if (layoutTree) {
        await renderNode(layoutTree, container, mode, commandId);
      }

      figma.currentPage.appendChild(container);
      createdContainers.push(container);
      
      // Update offset for next mode
      xOffset += deviceConfig.width + GAP;
    }

    if (createdContainers.length > 0) {
      figma.currentPage.selection = createdContainers;
      figma.viewport.scrollAndZoomIntoView(createdContainers);
    }

    sendProgressUpdate(commandId, "generate_ui_layout", "completed", 100, 100, 100, "Layout generated successfully");

    return {
      message: "Layout generated successfully",
      containers: createdContainers.map(c => ({ id: c.id, name: c.name }))
    };
  } catch (error) {
    console.error('[Figma] Error in handleGenerateLayout:', error);
    sendProgressUpdate(commandId, "generate_ui_layout", "error", 0, 0, 0, `Error: ${error.message}`);
    throw error;
  }
}

async function renderNode(nodeData, parent, mode, commandId) {
  console.log(`[Figma] Rendering node: ${nodeData.type} in ${mode} mode`);
  
  if (commandId) {
      // Send a heartbeat progress update (without changing percentage drastically) to keep connection alive
      // Use a special status or just log
  }

  let node;

  try {
    if (nodeData.type === "FRAME") {
      node = figma.createFrame();
      // AutoLayout settings
      if (nodeData.layout === "flex-col") {
        node.layoutMode = "VERTICAL";
      } else if (nodeData.layout === "flex-row") {
        node.layoutMode = "HORIZONTAL";
      } else {
        node.layoutMode = "NONE";
      }

      if (nodeData.primaryAxisAlignItems) node.primaryAxisAlignItems = nodeData.primaryAxisAlignItems;
      if (nodeData.counterAxisAlignItems) node.counterAxisAlignItems = nodeData.counterAxisAlignItems;
      if (nodeData.itemSpacing) node.itemSpacing = nodeData.itemSpacing;
      if (nodeData.padding) {
        node.paddingLeft = node.paddingRight = node.paddingTop = node.paddingBottom = nodeData.padding;
      }
      
      // Size (if fixed or fill) - for now simplified
      if (nodeData.width) node.resize(nodeData.width, nodeData.height || 100);
      else if (node.layoutMode !== "NONE") {
        // Default to hug contents or fill container if needed
        node.layoutSizingHorizontal = "HUG";
        node.layoutSizingVertical = "HUG";
      }

      // Handle Image URL
      if (nodeData.imageUrl) {
        try {
          console.log(`[Figma] Loading image from URL: ${nodeData.imageUrl}`);
          if (commandId) {
             sendProgressUpdate(commandId, "generate_ui_layout", "in_progress", 0, 0, 0, `Loading image: ${nodeData.imageUrl.substring(0, 30)}...`);
          }
          const image = await loadImageWithTimeout(nodeData.imageUrl);
          node.fills = [{
            type: 'IMAGE',
            scaleMode: 'FILL',
            imageHash: image.hash
          }];
          console.log(`[Figma] Image loaded successfully for ${nodeData.imageUrl}`);
        } catch (e) {
          console.warn(`[Figma] Failed to load image from URL: ${nodeData.imageUrl}`, e);
          if (commandId) {
             sendProgressUpdate(commandId, "generate_ui_layout", "in_progress", 0, 0, 0, `Failed to load image (using placeholder): ${nodeData.imageUrl.substring(0, 30)}...`);
          }
          // Fallback to placeholder color
          node.fills = [{ type: 'SOLID', color: { r: 0.9, g: 0.9, b: 0.9 } }];
        }
      } 
    } else if (nodeData.type === "TEXT") {
      // Determine font style based on fontWeight
      let fontStyle = "Regular";
      if (nodeData.fontWeight === "Bold") fontStyle = "Bold";
      else if (nodeData.fontWeight === "Medium") fontStyle = "Medium";
      else if (nodeData.fontWeight === "SemiBold") fontStyle = "Semi Bold"; // Figma often uses "Semi Bold"

      try {
        await loadFontWithTimeout({ family: "Inter", style: fontStyle });
        node = figma.createText();
        node.fontName = { family: "Inter", style: fontStyle };
      } catch (e) {
        // Fallback to Regular if specific weight fails
        console.warn(`[Figma] Failed to load font Inter-${fontStyle}, falling back to Regular`, e);
        try {
            await loadFontWithTimeout({ family: "Inter", style: "Regular" });
            node = figma.createText();
            node.fontName = { family: "Inter", style: "Regular" };
        } catch (e2) {
             console.error(`[Figma] Critical font error:`, e2);
             if (commandId) sendProgressUpdate(commandId, "generate_ui_layout", "error", 0, 0, 0, `Font load failed: ${e2.message}`);
             // Create placeholder
             node = figma.createRectangle();
             node.resize(100, 20);
             node.fills = [{ type: 'SOLID', color: { r: 1, g: 0, b: 0 } }];
        }
      }

      if (node && node.type === "TEXT") {
          node.characters = nodeData.text || "Text";
          if (nodeData.fontSize) node.fontSize = nodeData.fontSize;
          if (nodeData.textAlign) node.textAlignHorizontal = nodeData.textAlign.toUpperCase();
      }

    } else if (nodeData.type === "RECTANGLE") {
      node = figma.createRectangle();
      if (nodeData.width && nodeData.height) node.resize(nodeData.width, nodeData.height);
      
      // Handle Image URL for Rectangle
      if (nodeData.imageUrl) {
        try {
          console.log(`[Figma] Loading image from URL: ${nodeData.imageUrl}`);
          if (commandId) {
             sendProgressUpdate(commandId, "generate_ui_layout", "in_progress", 0, 0, 0, `Loading image: ${nodeData.imageUrl.substring(0, 30)}...`);
          }
          const image = await loadImageWithTimeout(nodeData.imageUrl);
          node.fills = [{
            type: 'IMAGE',
            scaleMode: 'FILL',
            imageHash: image.hash
          }];
          console.log(`[Figma] Image loaded successfully for ${nodeData.imageUrl}`);
        } catch (e) {
          console.warn(`[Figma] Failed to load image from URL: ${nodeData.imageUrl}`, e);
          if (commandId) {
             sendProgressUpdate(commandId, "generate_ui_layout", "in_progress", 0, 0, 0, `Failed to load image (using placeholder): ${nodeData.imageUrl.substring(0, 30)}...`);
          }
          node.fills = [{ type: 'SOLID', color: { r: 0.9, g: 0.9, b: 0.9 } }];
        }
      }

    } else if (nodeData.type === "ELLIPSE") {
      node = figma.createEllipse();
      if (nodeData.width && nodeData.height) node.resize(nodeData.width, nodeData.height);
      
      // Handle Image URL for Ellipse (Avatar)
      if (nodeData.imageUrl) {
        try {
          console.log(`[Figma] Loading image from URL: ${nodeData.imageUrl}`);
          if (commandId) {
             sendProgressUpdate(commandId, "generate_ui_layout", "in_progress", 0, 0, 0, `Loading image: ${nodeData.imageUrl.substring(0, 30)}...`);
          }
          const image = await loadImageWithTimeout(nodeData.imageUrl);
          node.fills = [{
            type: 'IMAGE',
            scaleMode: 'FILL',
            imageHash: image.hash
          }];
          console.log(`[Figma] Image loaded successfully for ${nodeData.imageUrl}`);
        } catch (e) {
          console.warn(`[Figma] Failed to load image from URL: ${nodeData.imageUrl}`, e);
          if (commandId) {
             sendProgressUpdate(commandId, "generate_ui_layout", "in_progress", 0, 0, 0, `Failed to load image (using placeholder): ${nodeData.imageUrl.substring(0, 30)}...`);
          }
          node.fills = [{ type: 'SOLID', color: { r: 0.9, g: 0.9, b: 0.9 } }];
        }
      }
    }

    if (node) {
      node.name = nodeData.name || nodeData.type;

      // Apply Colors from Token
      // Only apply solid color if NO image is present (to avoid overwriting image)
      if (nodeData.colorToken && ThemeMap[nodeData.colorToken] && !nodeData.imageUrl) {
        const hex = ThemeMap[nodeData.colorToken][mode];
        if (hex) {
          const rgb = hexToRgb(hex);
          node.fills = [{ 
            type: 'SOLID', 
            color: { r: rgb.r, g: rgb.g, b: rgb.b },
            opacity: rgb.a 
          }];
        }
      }
      
      // Apply Border Color from Token
      if (nodeData.strokeColorToken && ThemeMap[nodeData.strokeColorToken]) {
        const hex = ThemeMap[nodeData.strokeColorToken][mode];
        if (hex) {
          const rgb = hexToRgb(hex);
          node.strokes = [{ 
            type: 'SOLID', 
            color: { r: rgb.r, g: rgb.g, b: rgb.b },
            opacity: rgb.a 
          }];
        }
      }

      if (nodeData.strokeWeight) {
        node.strokeWeight = nodeData.strokeWeight;
      }

      if (nodeData.cornerRadius) {
        node.cornerRadius = nodeData.cornerRadius;
      } else if (nodeData.type === "FRAME" && (nodeData.colorToken === 'bg-card' || nodeData.colorToken === 'bg-surface' || nodeData.colorToken === 'bg-primary')) {
         // Default radius for cards/buttons if not specified
         node.cornerRadius = 8;
      }
      
      // Apply Shadows (shadcn style)
      if (nodeData.shadow) {
         if (mode === 'light') {
             node.effects = [{
                 type: "DROP_SHADOW",
                 color: { r: 0, g: 0, b: 0, a: 0.1 },
                 offset: { x: 0, y: 1 },
                 radius: 2,
                 visible: true,
                 blendMode: "NORMAL"
             }];
         }
      }

      parent.appendChild(node);

      // Recursion
      if (nodeData.children && nodeData.children.length > 0 && (nodeData.type === "FRAME")) {
        for (const child of nodeData.children) {
          await renderNode(child, node, mode, commandId);
        }
      }
    }
  } catch (renderError) {
    console.error(`[Figma] Error rendering node ${nodeData.name || nodeData.type}:`, renderError);
    // Don't throw here to allow partial rendering? Or throw to fail fast?
    // Let's log and continue to try to render siblings if possible, but for now throwing is safer to detect issues.
    throw renderError;
  }
}

function filterFigmaNode(node) {
  try {
    if (node.type === "VECTOR") {
      return null;
    }

    var filtered = {
      id: node.id,
      name: node.name,
      type: node.type,
    };

    if (node.fills && node.fills.length > 0) {
      filtered.fills = node.fills.map((fill) => {
        try {
          var processedFill = Object.assign({}, fill);
          delete processedFill.boundVariables;
          delete processedFill.imageRef;

          if (processedFill.gradientStops) {
            processedFill.gradientStops = processedFill.gradientStops.map(
              (stop) => {
                var processedStop = Object.assign({}, stop);
                if (processedStop.color) {
                  processedStop.color = rgbaToHex(processedStop.color);
                }
                delete processedStop.boundVariables;
                return processedStop;
              }
            );
          }

          if (processedFill.color) {
            processedFill.color = rgbaToHex(processedFill.color);
          }

          return processedFill;
        } catch (e) {
          console.warn('Error processing fill:', e);
          return fill;
        }
      });
    }

    if (node.strokes && node.strokes.length > 0) {
      filtered.strokes = node.strokes.map((stroke) => {
        try {
          var processedStroke = Object.assign({}, stroke);
          delete processedStroke.boundVariables;
          if (processedStroke.color) {
            processedStroke.color = rgbaToHex(processedStroke.color);
          }
          return processedStroke;
        } catch (e) {
           return stroke;
        }
      });
    }

    if (node.cornerRadius !== undefined) {
      filtered.cornerRadius = node.cornerRadius;
    }

    if (node.absoluteBoundingBox) {
      filtered.absoluteBoundingBox = node.absoluteBoundingBox;
    }

    if (node.characters) {
      filtered.characters = node.characters;
    }

    if (node.style) {
      filtered.style = {
        fontFamily: node.style.fontFamily,
        fontStyle: node.style.fontStyle,
        fontWeight: node.style.fontWeight,
        fontSize: node.style.fontSize,
        textAlignHorizontal: node.style.textAlignHorizontal,
        letterSpacing: node.style.letterSpacing,
        lineHeightPx: node.style.lineHeightPx,
      };
    }

    if (node.children) {
      filtered.children = node.children
        .map((child) => filterFigmaNode(child))
        .filter((child) => child !== null);
    }

    return filtered;
  } catch (error) {
    console.error('filterFigmaNode failed:', error);
    return { id: node.id, type: 'ERROR', error: String(error) };
  }
}
