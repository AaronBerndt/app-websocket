# RPG/VTT WebSocket Server

A high-performance WebSocket server built with Bun and TypeScript, designed as a Pusher alternative for real-time data synchronization in RPG apps and Virtual Tabletops (VTT).

## Features

- **Channel-based messaging** - Public, private, and presence channels
- **Event broadcasting** - Send events to all clients in a channel
- **Presence channels** - Track who's online in real-time
- **Client-to-client messaging** - Direct communication between clients
- **HTTP API** - Broadcast events from your backend
- **Authentication** - Customizable auth handlers for private channels
- **TypeScript** - Fully typed for better developer experience
- **High performance** - Built on Bun for maximum speed
- **No connection limits** - Unlike Pusher's free tier

## Installation

```bash
# Clone the repository
git clone <your-repo-url>
cd app-websocket

# Install dependencies
bun install
```

## Quick Start

### Start the server

```bash
# Development mode (auto-reload)
bun run dev

# Production mode
bun run start
```

The server will start on `ws://localhost:8080` by default.

### Test with the HTML client

Open `examples/client.html` in your browser to test the WebSocket connection.

## Usage

### Server Configuration

```typescript
import { WebSocketServer } from "./WebSocketServer";

const server = new WebSocketServer({
  port: 8080,
  host: "0.0.0.0",
  appKey: "your-app-key",
  appSecret: "your-app-secret",
  enableAuth: true,
  channels: {
    authHandler: async (clientId, channel, socketId) => {
      // Your custom authorization logic
      return true;
    },
    presenceDataHandler: async (clientId, channel) => {
      // Return user info for presence channels
      return {
        user_id: clientId,
        user_info: { name: "Player Name" }
      };
    }
  }
});

server.start();
```

### Client Connection (Browser/Bun)

```typescript
const ws = new WebSocket("ws://localhost:8080/ws");

ws.onopen = () => {
  console.log("Connected!");
};

ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  console.log("Received:", message);
};

// Subscribe to a channel
ws.send(JSON.stringify({
  event: "subscribe",
  channel: "game-room-1"
}));

// Send a client event
ws.send(JSON.stringify({
  event: "client-dice-roll",
  channel: "game-room-1",
  data: { dice: "1d20", result: 15 }
}));
```

### Using the TypeScript Client

```typescript
import { RPGWebSocketClient } from "./examples/client";

const client = new RPGWebSocketClient("ws://localhost:8080/ws");
await client.connect();

// Subscribe to channels
client.subscribe("game-room-1");
client.subscribe("private-party-chat");
client.subscribe("presence-game-room-1", {
  user_id: "player-123",
  user_info: { name: "Aragorn", level: 10 }
});

// Listen for events
client.on("client-dice-roll", (message) => {
  console.log("Dice roll:", message.data);
});

// Send events
client.trigger("game-room-1", "client-dice-roll", {
  player: "Aragorn",
  dice: "1d20",
  result: 18
});
```

## Channel Types

### Public Channels

Open to all clients, no authentication required.

```typescript
ws.send(JSON.stringify({
  event: "subscribe",
  channel: "game-room-1"
}));
```

### Private Channels

Require authentication. Channel name must start with `private-`.

```typescript
ws.send(JSON.stringify({
  event: "subscribe",
  channel: "private-party-chat",
  auth: "auth-token-from-backend"
}));
```

### Presence Channels

Track online members. Channel name must start with `presence-`.

```typescript
ws.send(JSON.stringify({
  event: "subscribe",
  channel: "presence-game-room-1",
  auth: "auth-token-from-backend",
  channel_data: JSON.stringify({
    user_id: "player-123",
    user_info: { name: "Aragorn", level: 10 }
  })
}));
```

## Event Types

### Client Events

Events starting with `client-` are broadcast to other clients in the same channel:

```typescript
ws.send(JSON.stringify({
  event: "client-dice-roll",
  channel: "game-room-1",
  data: { dice: "1d20", result: 15 }
}));
```

### System Events

- `connection:established` - Sent when client connects
- `subscription_succeeded` - Sent when subscribed to a channel
- `presence:subscription_succeeded` - Sent when subscribed to presence channel
- `presence:member_added` - Sent when someone joins a presence channel
- `presence:member_removed` - Sent when someone leaves a presence channel
- `error` - Sent when an error occurs

## HTTP API

### Broadcast Event

Send events from your backend:

```bash
curl -X POST http://localhost:8080/api/broadcast \
  -H "Content-Type: application/json" \
  -d '{
    "channel": "game-room-1",
    "event": "server-game-update",
    "data": { "round": 5, "currentPlayer": "player-2" }
  }'
```

### Health Check

```bash
curl http://localhost:8080/health
```

Response:
```json
{
  "status": "ok",
  "clients": 5,
  "channels": 3
}
```

## Use Cases for RPG/VTT

### Real-time Character Movement

```typescript
client.trigger("game-room-1", "client-character-move", {
  characterId: "char-123",
  from: { x: 10, y: 15 },
  to: { x: 12, y: 15 }
});
```

### Dice Rolls

```typescript
client.trigger("game-room-1", "client-dice-roll", {
  player: "Aragorn",
  dice: "1d20+5",
  result: 23,
  critical: true
});
```

### Combat Events

```typescript
client.trigger("game-room-1", "client-combat-action", {
  attacker: "Aragorn",
  defender: "Orc",
  action: "attack",
  damage: 15
});
```

### Player Presence

```typescript
client.subscribe("presence-game-room-1", {
  user_id: "player-123",
  user_info: {
    name: "Aragorn",
    level: 10,
    class: "Ranger",
    status: "online"
  }
});
```

### Private DM Channels

```typescript
client.subscribe("private-dm-notes");
client.trigger("private-dm-notes", "client-secret-note", {
  note: "The innkeeper is secretly working for the villain"
});
```

## Architecture

```
src/
├── index.ts              # Server entry point
├── WebSocketServer.ts    # Main server class
├── Client.ts             # Client connection handler
├── Channel.ts            # Channel management
└── types.ts              # TypeScript interfaces

examples/
├── client.html           # Browser-based test client
├── client.ts             # TypeScript/Bun client library
└── broadcast-api.ts      # HTTP API examples
```

## API Reference

### WebSocketServer Methods

- `start()` - Start the WebSocket server
- `stop()` - Stop the server
- `broadcast(channel, event, data, options)` - Broadcast to a channel
- `getChannels()` - Get list of active channels
- `getChannelInfo(channel)` - Get channel details
- `getStats()` - Get server statistics

### RPGWebSocketClient Methods

- `connect()` - Connect to the server
- `subscribe(channel, presenceData?)` - Subscribe to a channel
- `unsubscribe(channel)` - Unsubscribe from a channel
- `trigger(channel, event, data)` - Send event to channel
- `on(event, handler)` - Listen for events
- `off(event, handler)` - Remove event listener
- `disconnect()` - Close connection

## Performance

Built on Bun, this server can handle thousands of concurrent connections with minimal latency. Perfect for:

- Multiple game tables running simultaneously
- Large VTT sessions with many players
- Real-time map updates
- Synchronized combat tracking
- Live character sheet updates

## Development

```bash
# Run in development mode with auto-reload
bun run dev

# Build for production
bun run build

# Run tests (coming soon)
bun test
```

## License

MIT

## Contributing

Contributions welcome! Please open an issue or PR.
