import { Hono } from "hono";
import { z } from "zod";
import { renderView } from "../view-engine.ts";
import type { HonoVariables } from "../app.ts";
import { createTimeEntry, getTimeEntriesByUserID } from "../db/time-entry.ts";
import { getCodes } from "../db/code.ts";

export const timeEntryApp = new Hono<{ Variables: HonoVariables }>();

const numberFormatter = new Intl.NumberFormat("fi-FI", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

const timeEntryData = (userID: number) => {
  const timeEntries = getTimeEntriesByUserID(userID).map((entry) => ({
    ...entry,
    hours: numberFormatter.format(entry.minutes / 60),
  }));
  const codes = getCodes();
  const today = new Date().toISOString().split("T")[0];
  return { timeEntries, codes, today };
};

timeEntryApp.get("/", (c) => {
  const user = c.get("user");
  if (!user) return c.redirect("/login");

  return renderView(c, "time-entry", timeEntryData(user.userID));
});

const NewTimeEntry = z.object({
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

timeEntryApp.post("/new", async (c) => {
  const user = c.get("user");
  if (!user) return c.redirect("/login");

  const body = await c.req.parseBody();
  const result = NewTimeEntry.safeParse(body);
  if (!result.success) {
    const error = z.treeifyError(result.error);
    c.status(400);
    return renderView(c, "time-entry", {
      ...timeEntryData(user.userID),
      errors: error.errors,
      fieldErrors: error.properties,
      fieldValues: body,
    });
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

  return c.redirect("/time-entry");
});
