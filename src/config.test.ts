import { test } from "node:test";
import { strict as assert } from "node:assert";
import { getEnv } from "./config.ts";

await test("getEnv", async (t) => {
  await t.test("should return the value of the environment variable", (_t) => {
    const env = getEnv("PATH");
    assert.equal(env, process.env.PATH);
  });

  await t.test(
    "should return the default value if the environment variable is not set",
    (_t) => {
      const env = getEnv("NON_EXISTING_ENV", "default");
      assert.equal(env, "default");
    },
  );

  await t.test(
    "should reject a missing required environment variable",
    (_t) => {
      const key = "TUND_TEST_REQUIRED_ENV";
      delete process.env.TUND_TEST_REQUIRED_ENV;
      assert.throws(() => getEnv(key), {
        message: `Environment variable ${key} is required`,
      });
    },
  );
});
