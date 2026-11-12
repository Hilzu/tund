import assert from "node:assert/strict";
import { IncomingMessage } from "node:http";
import { Socket } from "node:net";
import { before, it } from "node:test";
import { initializeTestDatabase, insertTestUser } from "../test/database.ts";
import { hashPassword } from "../service/password.ts";
import { loginApp } from "./login.ts";

before(initializeTestDatabase);

const post = (
  username: string,
  address: string,
  password = "wrong password",
  headers: Record<string, string> = {},
) => {
  const socket = new Socket();
  Object.defineProperty(socket, "remoteAddress", { value: address });
  return loginApp.request(
    "/",
    {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        ...headers,
      },
      body: new URLSearchParams({ username, password }),
    },
    { incoming: new IncomingMessage(socket) },
  );
};

await it("uses the socket peer for throttling, ignoring spoofed forwarded headers", async () => {
  for (let attempt = 0; attempt < 60; attempt++) {
    const response = await post(
      `missing-${String(attempt)}`,
      "192.0.2.1",
      undefined,
      {
        "x-forwarded-for": `198.51.100.${String(attempt)}`,
        "x-real-ip": `198.51.100.${String(attempt)}`,
        forwarded: `for=198.51.100.${String(attempt)}`,
      },
    );
    assert.equal(response.status, 401);
  }
  const blocked = await post("missing-60", "192.0.2.1");
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("retry-after")) > 0);
  assert.equal(blocked.headers.get("set-cookie"), null);
  assert.equal((await post("missing-61", "192.0.2.2")).status, 401);
});

await it("limits accounts across clients and casing, then allows retries after expiry", async (t) => {
  const now = Date.now();
  t.mock.timers.enable({ apis: ["Date"], now });
  for (let attempt = 0; attempt < 10; attempt++) {
    assert.equal(
      (await post("absent-account", `203.0.113.${String(attempt)}`)).status,
      401,
    );
  }
  const blocked = await post("ABSENT-ACCOUNT", "203.0.113.10");
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("retry-after"), "900");
  assert.match(await blocked.text(), /Liian monta kirjautumisyritystä/);

  t.mock.timers.setTime(now + 15 * 60 * 1000);
  assert.equal((await post("absent-account", "203.0.113.10")).status, 401);
});

await it("resets account failures after successful authentication", async () => {
  insertTestUser({
    userID: 1,
    username: "successful-user",
    passwordHash: hashPassword("correct password"),
  });
  for (let cycle = 0; cycle < 2; cycle++) {
    for (let attempt = 0; attempt < 9; attempt++) {
      assert.equal((await post("successful-user", "192.0.2.3")).status, 401);
    }
    const response = await post(
      "SUCCESSFUL-USER",
      "192.0.2.3",
      "correct password",
    );
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/");
    assert.ok(response.headers.get("set-cookie"));
  }
});

await it("bounds client key creation with a global request limit", async (t) => {
  // Start a fresh window without waiting for the real 15-minute cooldown.
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 60 * 60 * 1000 });
  // The repeated account is limited after ten checks, keeping this test cheap
  // while requests continue to exercise new client keys before that limiter.
  for (let attempt = 0; attempt < 10_000; attempt++) {
    const response = await post("global-test", `client-${String(attempt)}`);
    assert.equal(response.status, attempt < 10 ? 401 : 429);
  }
  const response = await post("new-account", "new-client");
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("ratelimit-limit"), "10000");
  assert.equal(response.headers.get("retry-after"), "900");
});
