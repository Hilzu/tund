import { currentMonth } from "./date.ts";

export interface CalendarItem {
  date: number;
  className: string;
}

/**
 * Lays out a month as whole weeks from Monday to Sunday. Days outside the
 * month are faded, and days of the month are marked by the hours entered.
 */
export const generateCalendarItems = (
  month: Temporal.PlainYearMonth,
  entries: readonly { entryDate: Temporal.PlainDate; minutes: number }[],
): CalendarItem[] => {
  const minutesByDate = new Map<string, number>();
  for (const { entryDate, minutes } of entries) {
    const key = entryDate.toString();
    minutesByDate.set(key, (minutesByDate.get(key) ?? 0) + minutes);
  }

  const first = month.toPlainDate({ day: 1 });
  const last = month.toPlainDate({ day: month.daysInMonth });
  const end = last.add({ days: 7 - last.dayOfWeek });
  const calendarItems = [];
  for (
    let date = first.subtract({ days: first.dayOfWeek - 1 });
    Temporal.PlainDate.compare(date, end) <= 0;
    date = date.add({ days: 1 })
  ) {
    let className = "";
    if (!date.toPlainYearMonth().equals(month)) {
      className = "cal-fade";
    } else {
      const totalHours = (minutesByDate.get(date.toString()) ?? 0) / 60;
      if (totalHours === 7.5) className = "cal-full";
      else if (totalHours !== 0) className = "cal-partial";
    }
    calendarItems.push({ date: date.day, className });
  }
  return calendarItems;
};

export interface MonthOption {
  value: string;
  label: string;
  selected: boolean;
}

/** Lists the months from the user's start date to the current month. */
export const generateMonthOptions = (
  startDate: Temporal.PlainDate,
  selectedMonth: Temporal.PlainYearMonth,
  lastMonth: Temporal.PlainYearMonth = currentMonth(),
): MonthOption[] => {
  const options = [];
  for (
    let month = startDate.toPlainYearMonth();
    Temporal.PlainYearMonth.compare(month, lastMonth) <= 0;
    month = month.add({ months: 1 })
  ) {
    options.push({
      value: month.toString(),
      label: month
        .toPlainDate({ day: 1 })
        .toLocaleString("fi-FI", { year: "numeric", month: "long" }),
      selected: month.equals(selectedMonth),
    });
  }
  return options;
};
