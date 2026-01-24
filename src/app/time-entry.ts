import { Hono } from "hono";
import { z } from "zod";
import { renderView } from "../view-engine.ts";
import type { HonoVariables } from "../app.ts";
import {
  createTimeEntry,
  deleteUserTimeEntryByID,
  getTimeEntriesByUserID,
} from "../db/time-entry.ts";
import { getCodes } from "../db/code.ts";
import { formatDateMedium, formatHours } from "../service/format.ts";
import { dateToISODateString, isoDateStringToDate } from "../service/date.ts";
import { userRequired } from "../middleware/session-middleware.ts";

export const timeEntryApp = new Hono<{ Variables: HonoVariables }>();

const timeEntryData = (userID: number) => {
  const timeEntries = getTimeEntriesByUserID(userID).map((entry) => ({
    ...entry,
    entryDate: formatDateMedium(isoDateStringToDate(entry.entryDate)),
    hours: formatHours(entry.minutes / 60),
  }));
  const codes = getCodes();
  const today = dateToISODateString(new Date());
  return { timeEntries, codes, today };
};

timeEntryApp.get("/", userRequired, (c) => {
  const user = c.get("user");
  return renderView(c, "time-entry", timeEntryData(user.userID));
});

const CreateTimeEntry = z.object({
  entryDate: z.iso.date(),
  codeID: z.coerce.number().int(),
  hours: z.coerce
    .number()
    .min(0.1, "Vähintään 0.1 tuntia")
    .max(24, "Enintään 24 tuntia"),
  description: z
    .string()
    .max(500, "Kuvaus voi olla enintään 500 merkkiä")
    .optional(),
});

const DeleteTimeEntry = z.object({
  timeEntryID: z.coerce.number().int(),
});

timeEntryApp.post("/", userRequired, async (c) => {
  const user = c.get("user");
  const body = await c.req.parseBody();
  let extraData: Record<string, unknown> = {};
  switch (body._action) {
    case "create": {
      const result = CreateTimeEntry.safeParse(body);
      if (!result.success) {
        const error = z.treeifyError(result.error);
        c.status(400);
        extraData = {
          errors: error.errors,
          fieldErrors: error.properties,
          fieldValues: body,
        };
        break;
      }

      const data = result.data;
      const minutes = Math.round(data.hours * 60);
      createTimeEntry({
        userID: user.userID,
        entryDate: data.entryDate,
        codeID: data.codeID,
        minutes,
        description: data.description,
      });
      break;
    }
    case "delete": {
      const result = DeleteTimeEntry.safeParse(body);
      if (!result.success) {
        const error = z.treeifyError(result.error);
        c.status(400);
        extraData = {
          errors: error.errors,
          fieldErrors: error.properties,
          fieldValues: body,
        };
        break;
      }

      const data = result.data;
      deleteUserTimeEntryByID({
        userID: user.userID,
        timeEntryID: data.timeEntryID,
      });
      break;
    }
    default:
      c.status(400);
      extraData = { errors: ["Tuntematon toiminto"] };
  }

  return renderView(c, "time-entry", {
    ...timeEntryData(user.userID),
    ...extraData,
  });
});
