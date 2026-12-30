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
  currentMonth,
  getWeekdaysInRange,
  PlainDateSchema,
  PlainYearMonthSchema,
  today,
} from "../service/date.ts";
import {
  generateCalendarItems,
  generateMonthOptions,
} from "../service/calendar.ts";
import {
  type UserMiddlewareVariables,
  userRequired,
} from "../middleware/session-middleware.ts";
import { formValue } from "./form.ts";
import { logOperation } from "./operation-log.ts";

export const timeEntryApp = new Hono<{ Variables: HonoVariables }>();

type FieldErrors = Record<string, { errors: string[] } | undefined> | undefined;

const QueryParams = z.object({
  month: PlainYearMonthSchema.catch(() => currentMonth()),
});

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

  const calendarItems = generateCalendarItems(month, timeEntries);

  const timeEntriesView = timeEntries.map((entry) => ({
    ...entry,
    entryDate: formatDateMedium(entry.entryDate),
    codeLabel: formatBillingCode(entry),
    hours: formatHours(entry.minutes / 60),
  }));

  const monthOptions = generateMonthOptions(user.startDate, month);

  const codes = getCodes();
  const selectedCodeID = formValue(fieldValues?.codeID);
  return {
    timeEntries: timeEntriesView,
    errors,
    exportHref: `/export?month=${month.toString()}`,
    hoursByCode,
    totalHours: formatHours(totalHours),
    calendarItems,
    fields: {
      entryDate: {
        id: "entry-date",
        type: "date",
        name: "entryDate",
        label: "Päivämäärä",
        value: formValue(fieldValues?.entryDate) ?? today().toString(),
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
    entryDate: PlainDateSchema,
    repeatUntil: z.preprocess(
      (value) => (value === "" ? undefined : value),
      PlainDateSchema.optional(),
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

    if (Temporal.PlainDate.compare(data.repeatUntil, data.entryDate) < 0) {
      context.addIssue({
        code: "custom",
        path: ["repeatUntil"],
        message: "Päättymispäivä ei voi olla aloituspäivää aikaisempi",
      });
      return;
    }

    const maximumEndDate = data.entryDate.add({ days: 366 });
    if (Temporal.PlainDate.compare(data.repeatUntil, maximumEndDate) > 0) {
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
            entryDate: data.entryDate.toString(),
            repeatUntil: data.repeatUntil.toString(),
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
