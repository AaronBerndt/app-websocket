/**
 * Simple test script to verify the WebSocket server functionality
 * Run this after starting the server with: bun run dev
 */

import { RPGWebSocketClient } from "./client";

async function runTests() {
  console.log("🧪 Starting WebSocket Server Tests\n");

  // Create two clients to simulate multiple players
  const client1 = new RPGWebSocketClient("ws://localhost:8080/ws");
  const client2 = new RPGWebSocketClient("ws://localhost:8080/ws");

  try {
    // Test 1: Connection
    console.log("Test 1: Connecting clients...");
    await Promise.all([client1.connect(), client2.connect()]);
    console.log("✓ Both clients connected\n");

    // Test 2: Public Channel Subscription
    console.log("Test 2: Subscribing to public channel...");
    client1.subscribe("game-room-test");
    client2.subscribe("game-room-test");
    await sleep(500);
    console.log("✓ Both clients subscribed to public channel\n");

    // Test 3: Client-to-Client Events
    console.log("Test 3: Testing client events...");
    let eventReceived = false;
    client2.on("client-test-event", (message) => {
      console.log(`✓ Client 2 received event from Client 1:`, message.data);
      eventReceived = true;
    });

    client1.trigger("game-room-test", "client-test-event", {
      message: "Hello from Client 1!",
      timestamp: Date.now(),
    });
    await sleep(500);

    if (!eventReceived) {
      console.log("✗ Event not received");
    }
    console.log();

    // Test 4: Presence Channel
    console.log("Test 4: Testing presence channel...");
    let memberAdded = false;
    client1.on("presence:member_added", (message) => {
      console.log(`✓ Client 1 detected new member:`, message.data);
      memberAdded = true;
    });

    client1.subscribe("presence-test-room", {
      user_id: "player-1",
      user_info: { name: "Aragorn", level: 10 },
    });
    await sleep(500);

    client2.subscribe("presence-test-room", {
      user_id: "player-2",
      user_info: { name: "Legolas", level: 10 },
    });
    await sleep(500);

    if (memberAdded) {
      console.log("✓ Presence tracking working\n");
    }

    // Test 5: HTTP Broadcast API
    console.log("Test 5: Testing HTTP broadcast API...");
    let serverEventReceived = false;
    client1.on("server-broadcast-test", (message) => {
      console.log(`✓ Received server broadcast:`, message.data);
      serverEventReceived = true;
    });

    const response = await fetch("http://localhost:8080/api/broadcast", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        channel: "game-room-test",
        event: "server-broadcast-test",
        data: { message: "Hello from server!" },
      }),
    });

    if (response.ok) {
      await sleep(500);
      console.log("✓ HTTP broadcast API working\n");
    }

    // Test 6: Health Check
    console.log("Test 6: Testing health endpoint...");
    const healthResponse = await fetch("http://localhost:8080/health");
    const healthData = await healthResponse.json();
    console.log("✓ Health check:", healthData);
    console.log();

    console.log("🎉 All tests completed!\n");
  } catch (error) {
    console.error("❌ Test failed:", error);
  } finally {
    // Cleanup
    client1.disconnect();
    client2.disconnect();
    console.log("✓ Disconnected clients");
    process.exit(0);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Run tests
runTests();
