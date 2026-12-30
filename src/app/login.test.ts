import assert from "node:assert/strict";
import { before, it } from "node:test";
import { app } from "../app.ts";
import { logger } from "../logger.ts";
import { initializeTestDatabase, insertTestUser } from "../test/database.ts";
import { hashPassword } from "../service/password.ts";
import { loginApp } from "./login.ts";

before(initializeTestDatabase);

const post = (
  username: string,
  password = "wrong password",
  headers: Record<string, string> = {},
) =>
  loginApp.request("/", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      ...headers,
    },
    body: new URLSearchParams({ username, password }),
  });

await it("does not share a client limit across unrelated accounts behind a proxy", async () => {
  for (let attempt = 0; attempt < 61; attempt++) {
    const response = await post(`missing-${String(attempt)}`);
    assert.equal(response.status, 401);
  }
});

await it("limits accounts regardless of forwarded headers and casing, then allows retries after expiry", async (t) => {
  const now = Date.now();
  t.mock.timers.enable({ apis: ["Date"], now });
  for (let attempt = 0; attempt < 10; attempt++) {
    assert.equal(
      (
        await post("absent-account", undefined, {
          "x-forwarded-for": `203.0.113.${String(attempt)}`,
        })
      ).status,
      401,
    );
  }
  const blocked = await post("ABSENT-ACCOUNT", undefined, {
    "x-forwarded-for": "203.0.113.10",
  });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get("retry-after"), "900");
  assert.match(await blocked.text(), /Liian monta kirjautumisyritystä/);

  t.mock.timers.setTime(now + 15 * 60 * 1000);
  assert.equal((await post("absent-account")).status, 401);
});

await it("resets account failures after successful authentication", async () => {
  insertTestUser({
    userID: 1,
    username: "successful-user",
    passwordHash: hashPassword("correct password"),
  });
  for (let cycle = 0; cycle < 2; cycle++) {
    for (let attempt = 0; attempt < 9; attempt++) {
      assert.equal((await post("successful-user")).status, 401);
    }
    const response = await post("SUCCESSFUL-USER", "correct password");
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/");
    assert.ok(response.headers.get("set-cookie"));
  }
});

await it("bounds account key creation with a global request limit", async (t) => {
  // Start a fresh window without waiting for the real 15-minute cooldown.
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 60 * 60 * 1000 });
  // The repeated account is limited after ten checks, keeping this test cheap
  // while requests continue to count toward the global limit.
  for (let attempt = 0; attempt < 10_000; attempt++) {
    const response = await post("global-test");
    assert.equal(response.status, attempt < 10 ? 401 : 429);
  }
  const output = t.mock.method(logger, "info");
  const response = await app.request("/login", {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      origin: "http://localhost",
    },
    body: new URLSearchParams({
      username: "new-account",
      password: "wrong password",
    }),
  });
  assert.equal(response.status, 429);
  assert.equal(response.headers.get("ratelimit-limit"), "10000");
  assert.equal(response.headers.get("retry-after"), "900");
  assert.equal(output.mock.calls[0]?.arguments[0], "HTTP request");
  const fields = output.mock.calls[0].arguments[1];
  assert.equal(fields?.failureReason, "global_rate_limit");
  assert.equal(fields.requestId, response.headers.get("X-Request-Id"));
});
