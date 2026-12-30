import { type Context, Hono } from "hono";
import { z } from "zod";
import type { BodyData } from "hono/utils/body";
import {
  TimeEntryPage,
  type TimeEntryPageProps,
} from "../views/time-entry.tsx";
import type { HonoVariables } from "../app.ts";
import {
  deleteUserTimeEntryByID,
  getTimeEntries,
  insertTimeEntries,
  type TimeEntry,
  upsertTimeEntry,
} from "../db/time-entry.ts";
import { type BillingCode, codeExists, getCodes } from "../db/code.ts";
import {
  formatDateMedium,
  formatHours,
  formatProject,
} from "../service/format.ts";
import {
  dateToISODateString,
  dateToISOMonthString,
  getWeekdaysInRange,
  isoDateStringToDate,
} from "../service/date.ts";
import {
  type UserMiddlewareVariables,
  userRequired,
} from "../middleware/session-middleware.ts";
import { formValue } from "./form.ts";
import { logOperation } from "./operation-log.ts";

export const timeEntryApp = new Hono<{ Variables: HonoVariables }>();

type FieldErrors = Record<string, { errors: string[] } | undefined> | undefined;

const QueryParams = z
  .object({
    month: z
      .string()
      .regex(/^\d{4}-(?:0[1-9]|1[0-2])$/, "Kuukausi on muodossa YYYY-MM")
      .catch(() => dateToISOMonthString(new Date())),
  })
  .default({ month: "" });

const generateCalendarItems = (
  month: string,
  hoursByDate: Map<string, TimeEntry[]>,
): { date: number; className: string }[] => {
  const calendarItems = [];
  const calendarDate = isoDateStringToDate(`${month}-01`);
  const currentMonth = calendarDate.getMonth();
  const end = new Date(calendarDate);
  end.setMonth(end.getMonth() + 1);
  calendarDate.setDate(
    calendarDate.getDate() - ((calendarDate.getDay() + 6) % 7),
  );
  // A month occupies at most six calendar weeks, including the faded days.
  while (
    calendarItems.length < 42 &&
    (calendarDate < end || calendarDate.getDay() !== 1)
  ) {
    let className = "";
    if (calendarDate.getMonth() !== currentMonth) {
      className = "cal-fade";
    } else {
      const dateKey = dateToISODateString(calendarDate);
      const entries = hoursByDate.get(dateKey) ?? [];
      const totalHours =
        entries.reduce((sum, entry) => sum + entry.minutes, 0) / 60;
      if (totalHours === 7.5) className = "cal-full";
      else if (totalHours !== 0) className = "cal-partial";
    }
    calendarItems.push({ date: calendarDate.getDate(), className });
    calendarDate.setDate(calendarDate.getDate() + 1);
  }
  return calendarItems;
};

const generateMonthOptions = (
  start: string,
  selectedMonth: string,
): { value: string; label: string; selected: boolean }[] => {
  const options = [];
  const end = new Date();
  const current = isoDateStringToDate(start);
  current.setDate(1);
  while (current <= end) {
    options.push({
      value: dateToISOMonthString(current),
      label: current.toLocaleDateString("fi-FI", {
        year: "numeric",
        month: "long",
      }),
      selected: dateToISOMonthString(current) === selectedMonth,
    });
    current.setMonth(current.getMonth() + 1);
  }
  return options;
};

const formatBillingCode = ({
  codeText,
  label,
  projectID,
  projectName,
}: BillingCode): string => {
  const project = formatProject(projectID, projectName);
  const name = label?.trim();
  return name && name !== codeText ?
      `${project}: ${codeText} (${name})`
    : `${project}: ${codeText}`;
};

const timeEntryData = (
  c: Context<{ Variables: UserMiddlewareVariables }>,
  fieldValues?: BodyData,
  errors?: string[],
  fieldErrors?: FieldErrors,
): TimeEntryPageProps => {
  const user = c.get("user");
  const { month } = QueryParams.parse(c.req.query());
  const timeEntries = getTimeEntries({ userID: user.userID, month });

  const totalsByCode = new Map<number, { entry: TimeEntry; minutes: number }>();
  for (const entry of timeEntries) {
    const total = totalsByCode.get(entry.codeID);
    if (total) total.minutes += entry.minutes;
    else totalsByCode.set(entry.codeID, { entry, minutes: entry.minutes });
  }
  const hoursByCode = totalsByCode
    .values()
    .map(({ entry, minutes }) => ({
      codeLabel: formatBillingCode(entry),
      hours: formatHours(minutes / 60),
    }))
    .toArray();
  const totalHours =
    timeEntries.reduce((sum, entry) => sum + entry.minutes, 0) / 60;

  const hoursByDate = Map.groupBy(timeEntries, (entry) => entry.entryDate);
  const calendarItems = generateCalendarItems(month, hoursByDate);

  const timeEntriesView = timeEntries.map((entry) => ({
    ...entry,
    entryDate: formatDateMedium(isoDateStringToDate(entry.entryDate)),
    codeLabel: formatBillingCode(entry),
    hours: formatHours(entry.minutes / 60),
  }));

  const monthOptions = generateMonthOptions(user.startDate, month);

  const codes = getCodes();
  const selectedCodeID = formValue(fieldValues?.codeID);
  const today = dateToISODateString(new Date());
  return {
    timeEntries: timeEntriesView,
    errors,
    exportHref: `/export?month=${month}`,
    hoursByCode,
    totalHours: formatHours(totalHours),
    calendarItems,
    fields: {
      entryDate: {
        id: "entry-date",
        type: "date",
        name: "entryDate",
        label: "Päivämäärä",
        value: formValue(fieldValues?.entryDate) ?? today,
        errors: fieldErrors?.entryDate?.errors,
      },
      repeatUntil: {
        id: "repeat-until",
        type: "date",
        name: "repeatUntil",
        label: "Toista asti (arkipäivät)",
        value: formValue(fieldValues?.repeatUntil) ?? "",
        errors: fieldErrors?.repeatUntil?.errors,
      },
      code: {
        id: "code-id",
        name: "codeID",
        label: "Tuntikoodi",
        options: codes.map((code) => ({
          value: String(code.codeID),
          label: formatBillingCode(code),
          selected: String(code.codeID) === selectedCodeID,
        })),
        errors: fieldErrors?.codeID?.errors,
      },
      hours: {
        id: "hours",
        type: "number",
        name: "hours",
        step: "0.1",
        label: "Tunnit",
        placeholder: "Tunnit",
        value: formValue(fieldValues?.hours) ?? "",
        errors: fieldErrors?.hours?.errors,
      },
      description: {
        id: "description",
        name: "description",
        type: "text",
        label: "Kuvaus",
        placeholder: "Kuvaus (valinnainen)",
        value: formValue(fieldValues?.description) ?? "",
        errors: fieldErrors?.description?.errors,
      },
      month: {
        id: "month-select",
        name: "month",
        inputClass: "no-margin",
        label: "Kuukausi",
        labelClass: "sr-only",
        options: monthOptions,
        errors: fieldErrors?.month?.errors,
      },
    },
  };
};

timeEntryApp.get("/", userRequired, (c) => {
  return c.html(TimeEntryPage(timeEntryData(c)));
});

const CreateTimeEntry = z
  .object({
    entryDate: z.iso.date(),
    repeatUntil: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z.iso.date().optional(),
    ),
    codeID: z
      .string({ error: "Valitse tuntikoodi" })
      .regex(/^-?\d+$/, "Valitse tuntikoodi")
      .transform(Number)
      .pipe(z.int({ error: "Valitse tuntikoodi" }))
      .refine(codeExists, "Valitse tuntikoodi"),
    hours: z.coerce
      .number()
      .min(0.1, "Vähintään 0.1 tuntia")
      .max(24, "Enintään 24 tuntia"),
    description: z
      .string()
      .max(500, "Kuvaus voi olla enintään 500 merkkiä")
      .optional(),
  })
  .superRefine((data, context) => {
    if (!data.repeatUntil) return;

    if (data.repeatUntil < data.entryDate) {
      context.addIssue({
        code: "custom",
        path: ["repeatUntil"],
        message: "Päättymispäivä ei voi olla aloituspäivää aikaisempi",
      });
      return;
    }

    const maximumEndDate = isoDateStringToDate(data.entryDate);
    maximumEndDate.setDate(maximumEndDate.getDate() + 366);
    if (data.repeatUntil > dateToISODateString(maximumEndDate)) {
      context.addIssue({
        code: "custom",
        path: ["repeatUntil"],
        message: "Aikaväli voi olla enintään 366 päivää",
      });
      return;
    }

    if (getWeekdaysInRange(data.entryDate, data.repeatUntil).length === 0) {
      context.addIssue({
        code: "custom",
        path: ["repeatUntil"],
        message: "Aikavälillä ei ole arkipäiviä",
      });
    }
  });

const DeleteTimeEntry = z.object({
  timeEntryID: z.coerce.number().int(),
});

timeEntryApp.post("/", userRequired, async (c) => {
  const user = c.get("user");
  const body = await c.req.parseBody({ dot: false, all: false });
  let errors: string[] = [];
  let fieldErrors: FieldErrors = undefined;
  let hasErrors = false;
  switch (body._action) {
    case "create": {
      const result = CreateTimeEntry.safeParse(body);
      if (!result.success) {
        c.set("failureReason", "invalid_time_entry");
        const error = z.treeifyError(result.error);
        c.status(400);
        hasErrors = true;
        errors = error.errors;
        fieldErrors = error.properties;
        break;
      }

      const data = result.data;
      const minutes = Math.round(data.hours * 60);
      if (data.repeatUntil) {
        const entryDates = getWeekdaysInRange(data.entryDate, data.repeatUntil);
        const insertedCount = insertTimeEntries(
          entryDates.map((entryDate) => ({
            userID: user.userID,
            entryDate,
            codeID: data.codeID,
            minutes,
            description: data.description,
          })),
        );
        if (insertedCount > 0) {
          logOperation(c, "time_entry.repeat", user.userID, {
            entryDate: data.entryDate,
            repeatUntil: data.repeatUntil,
            codeID: data.codeID,
            insertedCount,
          });
        }
      } else {
        const timeEntryID = upsertTimeEntry({
          userID: user.userID,
          entryDate: data.entryDate,
          codeID: data.codeID,
          minutes,
          description: data.description,
        });
        logOperation(c, "time_entry.add", user.userID, { timeEntryID });
      }
      break;
    }
    case "delete": {
      const result = DeleteTimeEntry.safeParse(body);
      if (!result.success) {
        c.set("failureReason", "invalid_time_entry_id");
        const error = z.treeifyError(result.error);
        c.status(400);
        hasErrors = true;
        errors = error.errors;
        fieldErrors = error.properties;
        break;
      }

      const data = result.data;
      const deleted = deleteUserTimeEntryByID({
        userID: user.userID,
        timeEntryID: data.timeEntryID,
      });
      if (deleted) {
        logOperation(c, "time_entry.delete", user.userID, {
          timeEntryID: data.timeEntryID,
        });
      }
      break;
    }
    default:
      c.set("failureReason", "unknown_time_entry_action");
      c.status(400);
      hasErrors = true;
      errors = ["Tuntematon toiminto"];
  }

  if (!hasErrors) {
    const searchParams = new URLSearchParams();
    searchParams.set("month", c.req.query("month") ?? "");
    return c.redirect(`/time-entry?${searchParams.toString()}`);
  }

  return c.html(TimeEntryPage(timeEntryData(c, body, errors, fieldErrors)));
});
