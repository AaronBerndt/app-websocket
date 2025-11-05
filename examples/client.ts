/**
 * Example TypeScript/JavaScript client for connecting to the WebSocket server
 * Works with both Node.js (with 'ws' package) and Bun
 */

// For Bun, WebSocket is built-in
// For Node.js, you would use: import WebSocket from 'ws';

class RPGWebSocketClient {
  private ws: WebSocket | null = null;
  private socketId: string | null = null;
  private subscribedChannels: Set<string> = new Set();
  private eventHandlers: Map<string, Function[]> = new Map();

  constructor(private url: string) {}

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.url);

      this.ws.onopen = () => {
        console.log("Connected to WebSocket server");
      };

      this.ws.onmessage = (event) => {
        const data = JSON.parse(event.data.toString());
        this.handleMessage(data);

        if (data.event === "connection:established") {
          this.socketId = data.data.socket_id;
          console.log(`Connection established with socket ID: ${this.socketId}`);
          resolve();
        }
      };

      this.ws.onerror = (error) => {
        console.error("WebSocket error:", error);
        reject(error);
      };

      this.ws.onclose = () => {
        console.log("Disconnected from WebSocket server");
        this.socketId = null;
        this.subscribedChannels.clear();
      };
    });
  }

  private handleMessage(message: any): void {
    console.log("Received message:", message);

    // Trigger event handlers
    const handlers = this.eventHandlers.get(message.event) || [];
    handlers.forEach((handler) => handler(message));

    // Handle subscription success
    if (
      message.event === "subscription_succeeded" ||
      message.event === "presence:subscription_succeeded"
    ) {
      this.subscribedChannels.add(message.channel);
      console.log(`Successfully subscribed to ${message.channel}`);
    }
  }

  subscribe(channel: string, presenceData?: any): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket is not connected");
    }

    const message: any = {
      event: "subscribe",
      channel: channel,
      auth: "dummy-auth-token", // In production, get this from your backend
    };

    if (channel.startsWith("presence-") && presenceData) {
      message.channel_data = JSON.stringify(presenceData);
    }

    this.send(message);
  }

  unsubscribe(channel: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket is not connected");
    }

    this.send({
      event: "unsubscribe",
      channel: channel,
    });

    this.subscribedChannels.delete(channel);
  }

  // Send a client event to a channel
  trigger(channel: string, event: string, data: any): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error("WebSocket is not connected");
    }

    if (!this.subscribedChannels.has(channel)) {
      throw new Error(`Not subscribed to channel: ${channel}`);
    }

    this.send({
      event: event,
      channel: channel,
      data: data,
    });
  }

  // Listen for specific events
  on(event: string, handler: Function): void {
    if (!this.eventHandlers.has(event)) {
      this.eventHandlers.set(event, []);
    }
    this.eventHandlers.get(event)!.push(handler);
  }

  // Remove event listener
  off(event: string, handler: Function): void {
    const handlers = this.eventHandlers.get(event);
    if (handlers) {
      const index = handlers.indexOf(handler);
      if (index > -1) {
        handlers.splice(index, 1);
      }
    }
  }

  private send(message: any): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    }
  }

  disconnect(): void {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  getSocketId(): string | null {
    return this.socketId;
  }

  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }
}

// Example usage
async function main() {
  const client = new RPGWebSocketClient("ws://localhost:8080/ws");

  // Connect to the server
  await client.connect();

  // Subscribe to a public channel
  client.subscribe("game-room-1");

  // Subscribe to a private channel
  client.subscribe("private-party-chat");

  // Subscribe to a presence channel
  client.subscribe("presence-game-room-1", {
    user_id: "player-123",
    user_info: {
      name: "Aragorn",
      level: 10,
      class: "Ranger",
    },
  });

  // Listen for custom events
  client.on("client-dice-roll", (message: any) => {
    console.log("Dice roll event:", message.data);
  });

  client.on("client-character-move", (message: any) => {
    console.log("Character moved:", message.data);
  });

  client.on("presence:member_added", (message: any) => {
    console.log("Player joined:", message.data);
  });

  client.on("presence:member_removed", (message: any) => {
    console.log("Player left:", message.data);
  });

  // Send a dice roll event
  setTimeout(() => {
    client.trigger("game-room-1", "client-dice-roll", {
      player: "Aragorn",
      dice: "1d20",
      result: 18,
      critical: false,
    });
  }, 2000);

  // Send a character movement event
  setTimeout(() => {
    client.trigger("game-room-1", "client-character-move", {
      player: "Aragorn",
      from: { x: 10, y: 15 },
      to: { x: 12, y: 15 },
      timestamp: Date.now(),
    });
  }, 4000);

  // Keep the connection alive
  setInterval(() => {
    if (client.isConnected()) {
      console.log(`Still connected with ID: ${client.getSocketId()}`);
    }
  }, 10000);

  // Handle graceful shutdown
  process.on("SIGINT", () => {
    console.log("\nDisconnecting...");
    client.disconnect();
    process.exit(0);
  });
}

// Run the example if this file is executed directly
if (import.meta.main) {
  main().catch(console.error);
}

export { RPGWebSocketClient };
