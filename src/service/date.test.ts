import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getWeekdaysInRange } from "./date.ts";

await describe("getWeekdaysInRange", async () => {
  await it("includes both ends of a weekday range", () => {
    assert.deepEqual(getWeekdaysInRange("2026-08-31", "2026-09-02"), [
      "2026-08-31",
      "2026-09-01",
      "2026-09-02",
    ]);
  });

  await it("skips weekends", () => {
    assert.deepEqual(getWeekdaysInRange("2026-09-04", "2026-09-07"), [
      "2026-09-04",
      "2026-09-07",
    ]);
  });

  await it("returns no dates when the end is before the start", () => {
    assert.deepEqual(getWeekdaysInRange("2026-09-02", "2026-09-01"), []);
  });
});
