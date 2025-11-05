/**
 * Example of using the HTTP API to broadcast events to channels
 * This is useful for server-side events (e.g., from your backend)
 */

// Broadcast an event to a channel via HTTP API
async function broadcastEvent(
  channel: string,
  event: string,
  data: any,
  excludeSocket?: string
) {
  const response = await fetch("http://localhost:8080/api/broadcast", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      channel,
      event,
      data,
      excludeSocket,
    }),
  });

  if (!response.ok) {
    throw new Error(`Broadcast failed: ${response.statusText}`);
  }

  return await response.json();
}

// Example usage
async function main() {
  console.log("Broadcasting events via HTTP API...");

  // Broadcast a game state update
  await broadcastEvent("game-room-1", "server-game-state-update", {
    round: 5,
    currentPlayer: "player-2",
    turnTimeRemaining: 30,
  });
  console.log("✓ Broadcasted game state update");

  // Broadcast a combat event
  await broadcastEvent("game-room-1", "server-combat-event", {
    attacker: "Aragorn",
    defender: "Orc",
    damage: 15,
    remainingHP: 10,
  });
  console.log("✓ Broadcasted combat event");

  // Broadcast to private channel
  await broadcastEvent("private-dm-tools", "server-secret-info", {
    npcMotive: "The merchant is actually a disguised dragon",
    secretDoors: [{ x: 10, y: 20 }, { x: 15, y: 25 }],
  });
  console.log("✓ Broadcasted secret DM info");

  // Check server health
  const health = await fetch("http://localhost:8080/health");
  const healthData = await health.json();
  console.log("\nServer health:", healthData);
}

// Run if executed directly
if (import.meta.main) {
  main().catch(console.error);
}

export { broadcastEvent };
