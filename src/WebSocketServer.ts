import { Server, ServerWebSocket } from "bun";
import { Client } from "./Client";
import { Channel } from "./Channel";
import {
  ClientData,
  ServerConfig,
  Message,
  SubscribeMessage,
  UnsubscribeMessage,
  ClientMessage,
  BroadcastOptions,
} from "./types";

export class WebSocketServer {
  private server?: Server;
  private clients: Map<string, Client>;
  private channels: Map<string, Channel>;
  private config: ServerConfig;

  constructor(config: ServerConfig = {}) {
    this.clients = new Map();
    this.channels = new Map();
    this.config = {
      port: config.port || 8080,
      host: config.host || "0.0.0.0",
      appKey: config.appKey || "default-app-key",
      appSecret: config.appSecret || "default-app-secret",
      enableAuth: config.enableAuth !== false,
      channels: config.channels || {},
    };
  }

  start(): void {
    this.server = Bun.serve({
      port: this.config.port,
      hostname: this.config.host,
      fetch: this.handleFetch.bind(this),
      websocket: {
        open: this.handleOpen.bind(this),
        message: this.handleMessage.bind(this),
        close: this.handleClose.bind(this),
        drain: this.handleDrain.bind(this),
      },
    });

    console.log(`WebSocket server listening on ${this.config.host}:${this.config.port}`);
  }

  private handleFetch(req: Request, server: Server) {
    const url = new URL(req.url);

    // WebSocket upgrade
    if (url.pathname === "/ws" || url.pathname === "/") {
      const clientId = crypto.randomUUID();
      const upgraded = server.upgrade(req, {
        data: {
          id: clientId,
          subscribedChannels: new Set<string>(),
        } as ClientData,
      });

      if (upgraded) {
        return undefined;
      }
    }

    // Health check endpoint
    if (url.pathname === "/health") {
      return new Response(
        JSON.stringify({
          status: "ok",
          clients: this.clients.size,
          channels: this.channels.size,
        }),
        {
          headers: { "Content-Type": "application/json" },
        }
      );
    }

    // HTTP API for broadcasting events
    if (url.pathname === "/api/broadcast" && req.method === "POST") {
      return this.handleHttpBroadcast(req);
    }

    return new Response("Not Found", { status: 404 });
  }

  private async handleHttpBroadcast(req: Request): Promise<Response> {
    try {
      const body = await req.json();
      const { channel, event, data, excludeSocket } = body;

      if (!channel || !event) {
        return new Response(
          JSON.stringify({ error: "channel and event are required" }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }

      this.broadcast(channel, event, data, { excludeSocket });

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { "Content-Type": "application/json" } }
      );
    } catch (error) {
      return new Response(
        JSON.stringify({ error: "Invalid request" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }
  }

  private handleOpen(ws: ServerWebSocket<ClientData>): void {
    const client = new Client(ws);
    this.clients.set(client.id, client);

    console.log(`Client connected: ${client.id} (Total: ${this.clients.size})`);

    client.send({
      event: "connection:established",
      data: {
        socket_id: client.id,
        activity_timeout: 120,
      },
    });
  }

  private handleMessage(
    ws: ServerWebSocket<ClientData>,
    message: string | Buffer
  ): void {
    const client = this.clients.get(ws.data.id);
    if (!client) return;

    try {
      const msg: Message = JSON.parse(message.toString());

      switch (msg.event) {
        case "subscribe":
          this.handleSubscribe(client, msg as SubscribeMessage);
          break;
        case "unsubscribe":
          this.handleUnsubscribe(client, msg as UnsubscribeMessage);
          break;
        case "ping":
          client.send({ event: "pong" });
          break;
        default:
          // Handle client events (must start with "client-")
          if (msg.event.startsWith("client-") && msg.channel) {
            this.handleClientEvent(client, msg as ClientMessage);
          } else {
            console.warn(`Unknown event: ${msg.event}`);
          }
      }
    } catch (error) {
      console.error("Error handling message:", error);
      client.sendError("Invalid message format");
    }
  }

  private async handleSubscribe(
    client: Client,
    msg: SubscribeMessage
  ): Promise<void> {
    const channelName = msg.channel;

    if (!channelName) {
      client.sendError("Channel name is required");
      return;
    }

    // Get or create channel
    let channel = this.channels.get(channelName);
    if (!channel) {
      channel = new Channel(channelName);
      this.channels.set(channelName, channel);
    }

    // Handle authentication for private/presence channels
    if (channel.isPrivate() && this.config.enableAuth) {
      const isAuthorized = await this.authorizeChannel(
        client,
        channelName,
        msg.auth
      );

      if (!isAuthorized) {
        client.sendError(`Unauthorized to subscribe to ${channelName}`, 403);
        return;
      }
    }

    // Extract presence data for presence channels
    let presenceData: Record<string, any> | undefined;
    if (channel.type === "presence" && msg.channel_data) {
      try {
        presenceData = JSON.parse(msg.channel_data);
      } catch (error) {
        console.error("Invalid presence data:", error);
      }
    }

    // Subscribe client to channel
    channel.subscribe(client, presenceData);

    console.log(`Client ${client.id} subscribed to ${channelName}`);
  }

  private handleUnsubscribe(client: Client, msg: UnsubscribeMessage): void {
    const channelName = msg.channel;

    if (!channelName) {
      client.sendError("Channel name is required");
      return;
    }

    const channel = this.channels.get(channelName);
    if (channel) {
      channel.unsubscribe(client);

      // Clean up empty channels
      if (channel.isEmpty()) {
        this.channels.delete(channelName);
      }

      console.log(`Client ${client.id} unsubscribed from ${channelName}`);
    }
  }

  private handleClientEvent(client: Client, msg: ClientMessage): void {
    const channel = this.channels.get(msg.channel);

    if (!channel) {
      client.sendError(`Channel ${msg.channel} not found`);
      return;
    }

    if (!channel.hasClient(client.id)) {
      client.sendError(`Not subscribed to channel ${msg.channel}`);
      return;
    }

    // Broadcast the event to other clients in the channel
    channel.broadcast(
      {
        event: msg.event,
        channel: msg.channel,
        data: msg.data,
      },
      { excludeSocket: client.id }
    );
  }

  private handleClose(ws: ServerWebSocket<ClientData>): void {
    const client = this.clients.get(ws.data.id);
    if (!client) return;

    // Unsubscribe from all channels
    for (const channelName of client.subscribedChannels) {
      const channel = this.channels.get(channelName);
      if (channel) {
        channel.unsubscribe(client);

        // Clean up empty channels
        if (channel.isEmpty()) {
          this.channels.delete(channelName);
        }
      }
    }

    this.clients.delete(client.id);
    console.log(`Client disconnected: ${client.id} (Total: ${this.clients.size})`);
  }

  private handleDrain(ws: ServerWebSocket<ClientData>): void {
    // Handle backpressure if needed
    console.log(`Drain event for client: ${ws.data.id}`);
  }

  private async authorizeChannel(
    client: Client,
    channel: string,
    auth?: string
  ): Promise<boolean> {
    // If custom auth handler is provided, use it
    if (this.config.channels?.authHandler) {
      return await this.config.channels.authHandler(
        client.id,
        channel,
        client.id
      );
    }

    // Default: accept all if auth string is provided
    return !!auth;
  }

  // Public API methods for broadcasting

  broadcast(
    channel: string,
    event: string,
    data?: any,
    options?: BroadcastOptions
  ): void {
    const channelObj = this.channels.get(channel);
    if (!channelObj) {
      console.warn(`Cannot broadcast to non-existent channel: ${channel}`);
      return;
    }

    channelObj.broadcast(
      {
        event,
        channel,
        data,
      },
      options
    );
  }

  getChannels(): string[] {
    return Array.from(this.channels.keys());
  }

  getChannelInfo(channelName: string) {
    const channel = this.channels.get(channelName);
    if (!channel) return null;

    return {
      name: channel.name,
      type: channel.type,
      clientCount: channel.getClientCount(),
      presenceMembers:
        channel.type === "presence" ? channel.getPresenceMembers() : undefined,
    };
  }

  getStats() {
    return {
      clients: this.clients.size,
      channels: this.channels.size,
      channelList: this.getChannels(),
    };
  }

  stop(): void {
    if (this.server) {
      this.server.stop();
      console.log("WebSocket server stopped");
    }
  }
}
