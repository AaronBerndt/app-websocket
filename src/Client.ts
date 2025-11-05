import { ServerWebSocket } from "bun";
import { ClientData, WebSocketWithData, Message } from "./types";

export class Client {
  public id: string;
  public userId?: string;
  public userInfo?: Record<string, any>;
  public subscribedChannels: Set<string>;
  public ws: WebSocketWithData;

  constructor(ws: ServerWebSocket<ClientData>) {
    this.ws = ws as WebSocketWithData;
    this.id = ws.data.id;
    this.userId = ws.data.userId;
    this.userInfo = ws.data.userInfo;
    this.subscribedChannels = ws.data.subscribedChannels;
  }

  send(message: Message): void {
    try {
      this.ws.send(JSON.stringify(message));
    } catch (error) {
      console.error(`Failed to send message to client ${this.id}:`, error);
    }
  }

  subscribe(channel: string): void {
    this.subscribedChannels.add(channel);
  }

  unsubscribe(channel: string): void {
    this.subscribedChannels.delete(channel);
  }

  isSubscribed(channel: string): boolean {
    return this.subscribedChannels.has(channel);
  }

  sendError(message: string, code?: number): void {
    this.send({
      event: "error",
      data: {
        message,
        code: code || 500,
      },
    });
  }

  sendSuccess(event: string, data?: any): void {
    this.send({
      event,
      data,
    });
  }
}
