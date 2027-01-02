import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { forAll } from "../test/property.ts";
import { generateCalendarItems, generateMonthOptions } from "./calendar.ts";

const month = (value: string) => Temporal.PlainYearMonth.from(value);

await describe("generateCalendarItems", async () => {
  await it("lays out a month starting on a Monday as whole weeks", () => {
    const items = generateCalendarItems(month("2026-06"), []);
    assert.equal(items.length, 35);
    assert.deepEqual(items.slice(0, 2), [
      { date: 1, className: "" },
      { date: 2, className: "" },
    ]);
    assert.deepEqual(
      items.slice(-6).map(({ date }) => date),
      [30, 1, 2, 3, 4, 5],
    );
  });

  await it("shows any month as whole weeks with every day once", () => {
    forAll(
      (random) => random.month(),
      (value) => {
        const items = generateCalendarItems(value, []);
        const first = value.toPlainDate({ day: 1 });
        const leading = first.dayOfWeek - 1;

        assert.equal(items.length % 7, 0);
        assert.ok(items.length <= 42);
        assert.ok(
          items
            .slice(0, leading)
            .every(({ className }) => className === "cal-fade"),
        );
        const days = items.slice(leading, leading + value.daysInMonth);
        assert.deepEqual(
          days.map(({ date }) => date),
          Array.from({ length: value.daysInMonth }, (_, index) => index + 1),
        );
        assert.ok(days.every(({ className }) => className !== "cal-fade"));
        const trailing = items.slice(leading + value.daysInMonth);
        assert.ok(trailing.length < 7);
        assert.ok(trailing.every(({ className }) => className === "cal-fade"));
      },
    );
  });

  await it("marks each day of the month by the hours entered", () => {
    forAll(
      (random) => {
        const value = random.month();
        const first = value.toPlainDate({ day: 1 });
        // Includes days just outside the month, which must be ignored.
        const entries = Array.from({ length: random.int(0, 30) }, () => ({
          entryDate: first.add({ days: random.int(-7, value.daysInMonth + 6) }),
          minutes: random.pick([15, 30, 60, 90, 120, 450]),
        }));
        return { value, entries };
      },
      ({ value, entries }) => {
        const items = generateCalendarItems(value, entries);
        const leading = value.toPlainDate({ day: 1 }).dayOfWeek - 1;
        for (let day = 1; day <= value.daysInMonth; day++) {
          const date = value.toPlainDate({ day });
          const minutes = entries
            .filter(({ entryDate }) => entryDate.equals(date))
            .reduce((sum, entry) => sum + entry.minutes, 0);
          const expected =
            minutes === 450 ? "cal-full"
            : minutes === 0 ? ""
            : "cal-partial";
          assert.equal(
            items[leading + day - 1]?.className,
            expected,
            String(day),
          );
        }
      },
    );
  });
});

await describe("generateMonthOptions", async () => {
  await it("labels months in Finnish and selects the chosen one", () => {
    assert.deepEqual(
      generateMonthOptions(
        Temporal.PlainDate.from("2026-11-15"),
        month("2026-12"),
        month("2027-01"),
      ),
      [
        { value: "2026-11", label: "marraskuu 2026", selected: false },
        { value: "2026-12", label: "joulukuu 2026", selected: true },
        { value: "2027-01", label: "tammikuu 2027", selected: false },
      ],
    );
  });

  await it("lists every month from the start date to the last month", () => {
    forAll(
      (random) => {
        const startDate = random.date();
        const lastMonth = startDate
          .toPlainYearMonth()
          .add({ months: random.int(-2, 40) });
        const selectedMonth = startDate
          .toPlainYearMonth()
          .add({ months: random.int(-2, 42) });
        return { startDate, lastMonth, selectedMonth };
      },
      ({ startDate, lastMonth, selectedMonth }) => {
        const options = generateMonthOptions(
          startDate,
          selectedMonth,
          lastMonth,
        );
        const first = startDate.toPlainYearMonth();
        const count = Math.max(
          0,
          first.until(lastMonth, { largestUnit: "months" }).months + 1,
        );
        assert.deepEqual(
          options.map(({ value }) => value),
          Array.from({ length: count }, (_, index) =>
            first.add({ months: index }).toString(),
          ),
        );
        assert.deepEqual(
          options.filter(({ selected }) => selected).map(({ value }) => value),
          options.some(({ value }) => value === selectedMonth.toString()) ?
            [selectedMonth.toString()]
          : [],
        );
      },
    );
  });
});
