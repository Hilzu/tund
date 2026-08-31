import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  dateToISODateString,
  dateToISOMonthString,
  getWeekdaysInRange,
  isoDateStringToDate,
} from "./date.ts";

await describe("date conversions", async () => {
  await it("converts dates without shifting the local calendar day", () => {
    const date = isoDateStringToDate("2026-08-31");
    assert.equal(date.getFullYear(), 2026);
    assert.equal(date.getMonth(), 7);
    assert.equal(date.getDate(), 31);
    assert.equal(dateToISODateString(date), "2026-08-31");
  });

  await it("pads single-digit months and days", () => {
    const date = new Date(2026, 0, 2);
    assert.equal(dateToISOMonthString(date), "2026-01");
    assert.equal(dateToISODateString(date), "2026-01-02");
  });
});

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

  await it("handles leap days and a year boundary", () => {
    assert.deepEqual(getWeekdaysInRange("2024-02-28", "2024-03-01"), [
      "2024-02-28",
      "2024-02-29",
      "2024-03-01",
    ]);
    assert.deepEqual(getWeekdaysInRange("2026-12-31", "2027-01-01"), [
      "2026-12-31",
      "2027-01-01",
    ]);
  });

  await it("returns no dates for a weekend-only range", () => {
    assert.deepEqual(getWeekdaysInRange("2026-09-05", "2026-09-06"), []);
  });
});
