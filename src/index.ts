import { WebSocketServer } from "./WebSocketServer";

// Example configuration with custom auth handler
const server = new WebSocketServer({
  port: 8080,
  host: "0.0.0.0",
  appKey: "rpg-app-key",
  appSecret: "rpg-app-secret",
  enableAuth: true,
  channels: {
    // Custom authorization handler for private/presence channels
    authHandler: async (clientId: string, channel: string, socketId: string) => {
      // Here you would validate the auth token
      // For demo purposes, we'll allow all connections
      console.log(`Authorizing ${clientId} for channel ${channel}`);
      return true;
    },
    // Custom presence data handler
    presenceDataHandler: async (clientId: string, channel: string) => {
      // Return user info for presence channels
      return {
        user_id: clientId,
        user_info: {
          name: `User ${clientId.slice(0, 8)}`,
        },
      };
    },
  },
});

// Start the server
server.start();

// Log stats every 30 seconds
setInterval(() => {
  const stats = server.getStats();
  console.log("Server Stats:", stats);
}, 30000);

// Graceful shutdown
process.on("SIGINT", () => {
  console.log("\nShutting down gracefully...");
  server.stop();
  process.exit(0);
});

process.on("SIGTERM", () => {
  console.log("\nShutting down gracefully...");
  server.stop();
  process.exit(0);
});

export { WebSocketServer } from "./WebSocketServer";
export * from "./types";
