import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createLoginGuard } from "./login-guard.ts";

await describe("login guard", async () => {
  await it("limits accounts across clients and ASCII username casing", async () => {
    let now = 0;
    const guard = createLoginGuard({ now: () => now, accountLimit: 2 });
    let calls = 0;
    const verify = () => {
      calls++;
      return Promise.resolve(undefined);
    };
    assert.equal((await guard.run("alice", "client-1", verify)).limited, false);
    assert.equal((await guard.run("ALICE", "client-2", verify)).limited, false);
    assert.deepEqual(await guard.run("Alice", "client-3", verify), {
      limited: true,
      retryAfter: 900,
    });
    assert.equal(calls, 2);

    now = 15 * 60 * 1000;
    assert.equal((await guard.run("alice", "client-1", verify)).limited, false);
    assert.equal(calls, 3);
  });

  await it("limits a client even when it changes accounts", async () => {
    const guard = createLoginGuard({ clientLimit: 2 });
    const verify = () => Promise.resolve(undefined);
    await guard.run("alice", "client-1", verify);
    await guard.run("bob", "client-1", verify);
    assert.equal((await guard.run("carol", "client-1", verify)).limited, true);
    assert.equal((await guard.run("carol", "client-2", verify)).limited, false);
  });

  await it("resets account failures after success but retains the client limit", async () => {
    const guard = createLoginGuard({ accountLimit: 2, clientLimit: 4 });
    const fail = () => Promise.resolve(undefined);
    const succeed = () => Promise.resolve({ userID: 1 });
    await guard.run("alice", "client", fail);
    assert.deepEqual(await guard.run("alice", "client", succeed), {
      limited: false,
      value: { userID: 1 },
    });
    assert.equal((await guard.run("alice", "client", fail)).limited, false);
    assert.equal((await guard.run("alice", "client", succeed)).limited, false);
    assert.equal((await guard.run("alice", "client", succeed)).limited, true);
  });

  await it("bounds memory without evicting live account limits", async () => {
    let now = 0;
    const guard = createLoginGuard({
      now: () => now,
      maxKeys: 2,
      accountLimit: 1,
    });
    const verify = () => Promise.resolve(undefined);
    await guard.run("alice", "client", verify);
    await guard.run("bob", "client", verify);
    assert.equal((await guard.run("carol", "client", verify)).limited, true);
    assert.equal((await guard.run("alice", "client", verify)).limited, true);

    now = 15 * 60 * 1000;
    assert.equal((await guard.run("carol", "client", verify)).limited, false);
  });

  await it("bounds client counters as well as account counters", async () => {
    const guard = createLoginGuard({ maxKeys: 2 });
    const verify = () => Promise.resolve({ userID: 1 });
    await guard.run("alice", "client-1", verify);
    await guard.run("alice", "client-2", verify);
    assert.equal((await guard.run("alice", "client-3", verify)).limited, true);
  });

  await it("bounds active work and the queue, then releases waiting work", async () => {
    const guard = createLoginGuard({ concurrency: 1, queueSize: 1 });
    const first = Promise.withResolvers<number>();
    let calls = 0;
    const running = guard.run("alice", "client", () => {
      calls++;
      return first.promise;
    });
    const waiting = guard.run("bob", "client", () => {
      calls++;
      return Promise.resolve(2);
    });
    const rejected = await guard.run("carol", "client", () => {
      assert.fail("Queue overflow must not start verification");
    });
    assert.deepEqual(rejected, { limited: true, retryAfter: 1 });
    assert.equal(calls, 1);
    first.resolve(1);
    assert.deepEqual(await running, { limited: false, value: 1 });
    assert.deepEqual(await waiting, { limited: false, value: 2 });
    assert.equal(calls, 2);
    assert.equal(
      (await guard.run("carol", "client", () => Promise.resolve(3))).limited,
      false,
    );
  });

  await it("releases capacity when password verification throws", async () => {
    const guard = createLoginGuard({ concurrency: 1, queueSize: 1 });
    const first = Promise.withResolvers<number>();
    const running = guard.run("alice", "client", () => first.promise);
    const waiting = guard.run("bob", "client", () => Promise.resolve(2));
    const failure = assert.rejects(running, /verification failed/);
    first.reject(new Error("verification failed"));
    await failure;
    assert.deepEqual(await waiting, { limited: false, value: 2 });
  });
});
