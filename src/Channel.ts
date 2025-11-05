import { Client } from "./Client";
import { ChannelType, PresenceMember, Message, BroadcastOptions } from "./types";

export class Channel {
  public name: string;
  public type: ChannelType;
  private clients: Map<string, Client>;
  private presenceMembers: Map<string, PresenceMember>;

  constructor(name: string) {
    this.name = name;
    this.type = this.determineChannelType(name);
    this.clients = new Map();
    this.presenceMembers = new Map();
  }

  private determineChannelType(name: string): ChannelType {
    if (name.startsWith("presence-")) {
      return "presence";
    } else if (name.startsWith("private-")) {
      return "private";
    }
    return "public";
  }

  subscribe(client: Client, presenceData?: Record<string, any>): void {
    this.clients.set(client.id, client);
    client.subscribe(this.name);

    if (this.type === "presence" && presenceData) {
      const member: PresenceMember = {
        id: client.userId || client.id,
        info: presenceData,
      };
      this.presenceMembers.set(client.id, member);

      // Notify others about the new member
      this.broadcast(
        {
          event: "presence:member_added",
          channel: this.name,
          data: member,
        },
        { excludeSocket: client.id }
      );

      // Send current presence list to the new subscriber
      client.send({
        event: "presence:subscription_succeeded",
        channel: this.name,
        data: {
          presence: {
            count: this.presenceMembers.size,
            members: Array.from(this.presenceMembers.values()),
          },
        },
      });
    } else {
      client.send({
        event: "subscription_succeeded",
        channel: this.name,
      });
    }
  }

  unsubscribe(client: Client): void {
    this.clients.delete(client.id);
    client.unsubscribe(this.name);

    if (this.type === "presence" && this.presenceMembers.has(client.id)) {
      const member = this.presenceMembers.get(client.id);
      this.presenceMembers.delete(client.id);

      // Notify others about the member leaving
      this.broadcast({
        event: "presence:member_removed",
        channel: this.name,
        data: member,
      });
    }
  }

  broadcast(message: Message, options?: BroadcastOptions): void {
    const messageStr = JSON.stringify(message);

    for (const [clientId, client] of this.clients) {
      if (options?.excludeSocket && clientId === options.excludeSocket) {
        continue;
      }
      try {
        client.ws.send(messageStr);
      } catch (error) {
        console.error(`Failed to broadcast to client ${clientId}:`, error);
      }
    }
  }

  hasClient(clientId: string): boolean {
    return this.clients.has(clientId);
  }

  getClientCount(): number {
    return this.clients.size;
  }

  isEmpty(): boolean {
    return this.clients.size === 0;
  }

  isPrivate(): boolean {
    return this.type === "private" || this.type === "presence";
  }

  getPresenceMembers(): PresenceMember[] {
    return Array.from(this.presenceMembers.values());
  }
}
