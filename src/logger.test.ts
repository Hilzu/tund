import assert from "node:assert/strict";
import { it } from "node:test";
import { logger } from "./logger.ts";

await it("writes log events on one line and escapes newlines", (t) => {
  const output = t.mock.method(console, "log");

  logger.info("message\ncontinued", { value: "first line\nsecond line" });

  const line = String(output.mock.calls[0]?.arguments[0]);
  assert.doesNotMatch(line, /[\r\n]/);
  assert.match(line, /\\n/);
});
