import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createLoginGuard } from "./login-guard.ts";

await describe("login concurrency guard", async () => {
  await it("allows two checks and rejects excess work without queuing it", async () => {
    const guard = createLoginGuard();
    const first = Promise.withResolvers<number>();
    const second = Promise.withResolvers<number>();
    const runningFirst = guard.run(() => first.promise);
    const runningSecond = guard.run(() => second.promise);
    let rejectedCalls = 0;
    const rejected = await guard.run(() => {
      rejectedCalls++;
      return Promise.resolve(3);
    });
    assert.deepEqual(rejected, { limited: true, retryAfter: 1 });
    assert.equal(rejectedCalls, 0);

    first.resolve(1);
    assert.deepEqual(await runningFirst, { limited: false, value: 1 });
    assert.deepEqual(await guard.run(() => Promise.resolve(4)), {
      limited: false,
      value: 4,
    });
    second.resolve(2);
    assert.deepEqual(await runningSecond, { limited: false, value: 2 });
    assert.equal(rejectedCalls, 0);
  });

  await it("releases capacity when verification throws or rejects", async () => {
    const guard = createLoginGuard();
    const first = Promise.withResolvers<number>();
    const running = guard.run(() => first.promise);
    await assert.rejects(
      guard.run(() => {
        throw new Error("synchronous failure");
      }),
      /synchronous failure/,
    );
    await assert.rejects(
      guard.run(() => Promise.reject(new Error("asynchronous failure"))),
      /asynchronous failure/,
    );
    assert.deepEqual(await guard.run(() => Promise.resolve(undefined)), {
      limited: false,
      value: undefined,
    });
    first.resolve(1);
    await running;
  });
});
