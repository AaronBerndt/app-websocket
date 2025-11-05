import { ServerWebSocket } from "bun";

export type ChannelType = "public" | "private" | "presence";

export interface ClientData {
  id: string;
  userId?: string;
  userInfo?: Record<string, any>;
  subscribedChannels: Set<string>;
}

export interface WebSocketWithData extends ServerWebSocket<ClientData> {
  data: ClientData;
}

export interface Message {
  event: string;
  channel?: string;
  data?: any;
}

export interface SubscribeMessage extends Message {
  event: "subscribe";
  channel: string;
  auth?: string;
  channel_data?: string;
}

export interface UnsubscribeMessage extends Message {
  event: "unsubscribe";
  channel: string;
}

export interface ClientMessage extends Message {
  event: "client-event";
  channel: string;
  data: any;
}

export interface PresenceMember {
  id: string;
  info: Record<string, any>;
}

export interface ChannelConfig {
  authHandler?: (
    clientId: string,
    channel: string,
    socketId: string
  ) => Promise<boolean> | boolean;
  presenceDataHandler?: (
    clientId: string,
    channel: string
  ) => Promise<Record<string, any>> | Record<string, any>;
}

export interface ServerConfig {
  port?: number;
  host?: string;
  appKey?: string;
  appSecret?: string;
  enableAuth?: boolean;
  channels?: ChannelConfig;
}

export interface BroadcastOptions {
  excludeSocket?: string;
}
