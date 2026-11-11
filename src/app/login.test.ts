import assert from "node:assert/strict";
import { IncomingMessage } from "node:http";
import { Socket } from "node:net";
import { before, it } from "node:test";
import { initializeTestDatabase } from "../test/database.ts";
import { loginApp } from "./login.ts";

before(initializeTestDatabase);

await it("uses the socket peer for throttling, ignoring spoofed forwarded headers", async () => {
  const peer = (address: string) => {
    const socket = new Socket();
    Object.defineProperty(socket, "remoteAddress", { value: address });
    return { incoming: new IncomingMessage(socket) };
  };
  const client = peer("192.0.2.1");
  const post = (attempt: number, bindings = client) =>
    loginApp.request(
      "/",
      {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          "x-forwarded-for": `198.51.100.${String(attempt)}`,
          "x-real-ip": `198.51.100.${String(attempt)}`,
          forwarded: `for=198.51.100.${String(attempt)}`,
        },
        body: new URLSearchParams({
          username: `missing-${String(attempt)}`,
          password: "wrong password",
        }),
      },
      bindings,
    );

  for (let attempt = 0; attempt < 60; attempt++) {
    assert.equal((await post(attempt)).status, 401);
  }
  const blocked = await post(60);
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("retry-after")) > 0);
  assert.equal(blocked.headers.get("set-cookie"), null);
  assert.equal((await post(61, peer("192.0.2.2"))).status, 401);
});
