import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { forAll } from "../test/property.ts";
import {
  getWeekdaysInRange,
  isReasonableStartDate,
  PlainDateSchema,
  PlainYearMonthSchema,
} from "./date.ts";

const date = (value: string) => Temporal.PlainDate.from(value);

const weekdayStrings = (start: string, end: string) =>
  getWeekdaysInRange(date(start), date(end)).map(String);

await describe("getWeekdaysInRange", async () => {
  await it("includes both ends of a weekday range", () => {
    assert.deepEqual(weekdayStrings("2026-08-31", "2026-09-02"), [
      "2026-08-31",
      "2026-09-01",
      "2026-09-02",
    ]);
  });

  await it("skips weekends", () => {
    assert.deepEqual(weekdayStrings("2026-09-04", "2026-09-07"), [
      "2026-09-04",
      "2026-09-07",
    ]);
  });

  await it("returns no dates when the end is before the start", () => {
    assert.deepEqual(weekdayStrings("2026-09-02", "2026-09-01"), []);
  });

  await it("handles leap days and a year boundary", () => {
    assert.deepEqual(weekdayStrings("2024-02-28", "2024-03-01"), [
      "2024-02-28",
      "2024-02-29",
      "2024-03-01",
    ]);
    assert.deepEqual(weekdayStrings("2026-12-31", "2027-01-01"), [
      "2026-12-31",
      "2027-01-01",
    ]);
  });

  await it("returns no dates for a weekend-only range", () => {
    assert.deepEqual(weekdayStrings("2026-09-05", "2026-09-06"), []);
  });

  await it("returns every weekday in any range once and in order", () => {
    forAll(
      (random) => {
        const start = random.date();
        return { start, end: start.add({ days: random.int(-3, 400) }) };
      },
      ({ start, end }) => {
        const weekdays = getWeekdaysInRange(start, end);
        const length = start.until(end).days + 1;
        // Counted independently: five weekdays in every full week, plus the
        // weekdays among the remaining days.
        let expected = Math.max(0, Math.floor(length / 7) * 5);
        for (let day = 0; day < Math.max(0, length % 7); day++) {
          if (end.subtract({ days: day }).dayOfWeek <= 5) expected++;
        }
        assert.equal(weekdays.length, expected);

        for (const weekday of weekdays) {
          assert.ok(weekday.dayOfWeek <= 5);
          assert.ok(Temporal.PlainDate.compare(weekday, start) >= 0);
          assert.ok(Temporal.PlainDate.compare(weekday, end) <= 0);
        }
        for (const [index, weekday] of weekdays.entries()) {
          const next = weekdays[index + 1];
          if (next === undefined) continue;
          // Consecutive weekdays are a day apart, or three over a weekend.
          assert.equal(
            weekday.until(next).days,
            weekday.dayOfWeek === 5 ? 3 : 1,
          );
        }
      },
    );
  });
});

await describe("date schemas", async () => {
  await it("parses any valid date and month back to the same value", () => {
    forAll(
      (random) => random.date(),
      (value) => {
        assert.ok(PlainDateSchema.parse(value.toString()).equals(value));
        const month = value.toPlainYearMonth();
        assert.ok(PlainYearMonthSchema.parse(month.toString()).equals(month));
      },
    );
  });

  await it("rejects days past the end of any month", () => {
    forAll(
      (random) => random.month(),
      (month) => {
        const day = String(month.daysInMonth + 1);
        assert.equal(
          PlainDateSchema.safeParse(`${month.toString()}-${day}`).success,
          false,
        );
      },
    );
  });

  await it("rejects dates and months in other formats", () => {
    for (const value of ["2026-1-01", "2026-01-01T00:00:00Z", "", "20260101"]) {
      assert.equal(PlainDateSchema.safeParse(value).success, false, value);
    }
    for (const value of ["2026-1", "2026-13", "2026-00", "2026-01-01", ""]) {
      assert.equal(PlainYearMonthSchema.safeParse(value).success, false, value);
    }
  });
});

await describe("isReasonableStartDate", async () => {
  const today = date("2026-08-31");

  await it("accepts dates from 2000 to a year from today", () => {
    for (const value of ["2000-01-01", "2026-08-31", "2027-08-31"]) {
      assert.equal(isReasonableStartDate(date(value), today), true, value);
    }
  });

  await it("rejects dates before 2000 or more than a year ahead", () => {
    for (const value of ["0026-01-01", "1999-12-31", "2027-09-01"]) {
      assert.equal(isReasonableStartDate(date(value), today), false, value);
    }
  });
});
