import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatDateMedium, formatDateShort, formatHours } from "./format.ts";

await describe("Finnish formatting", async () => {
  await it("formats whole and fractional hours", () => {
    assert.equal(formatHours(7), "7");
    assert.equal(formatHours(7.5), "7,5");
  });

  await it("formats medium and short dates", () => {
    const date = Temporal.PlainDate.from("2026-08-31");
    assert.equal(formatDateMedium(date), "ma 31.8.2026");
    assert.equal(formatDateShort(date), "31.08.2026");
  });
});
