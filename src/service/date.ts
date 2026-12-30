import { z } from "zod";

export const today = (): Temporal.PlainDate => Temporal.Now.plainDateISO();

export const currentMonth = (): Temporal.PlainYearMonth =>
  today().toPlainYearMonth();

/** A YYYY-MM-DD string parsed into a calendar date. */
export const PlainDateSchema = z.iso
  .date()
  .transform((value) => Temporal.PlainDate.from(value));

const monthPattern = /^\d{4}-(?:0[1-9]|1[0-2])$/;

/** A YYYY-MM string parsed into a calendar month. */
export const PlainYearMonthSchema = z
  .string()
  .regex(monthPattern, "Kuukausi on muodossa YYYY-MM")
  .transform((value) => Temporal.PlainYearMonth.from(value));

export const isWeekday = (date: Temporal.PlainDate): boolean =>
  date.dayOfWeek <= 5;

/** Returns the weekdays from `start` to `end`, both included. */
export const getWeekdaysInRange = (
  start: Temporal.PlainDate,
  end: Temporal.PlainDate,
): Temporal.PlainDate[] => {
  const dates = [];
  for (
    let current = start;
    Temporal.PlainDate.compare(current, end) <= 0;
    current = current.add({ days: 1 })
  ) {
    if (isWeekday(current)) dates.push(current);
  }
  return dates;
};

export const earliestStartDate = Temporal.PlainDate.from("2000-01-01");

// A start date far in the past makes the time-entry month menu list every
// month since then, so typos such as year 0026 are rejected. The database
// enforces the same earliest date.
export const isReasonableStartDate = (
  date: Temporal.PlainDate,
  now: Temporal.PlainDate = today(),
): boolean =>
  Temporal.PlainDate.compare(date, earliestStartDate) >= 0 &&
  Temporal.PlainDate.compare(date, now.add({ years: 1 })) <= 0;
