import { Hono } from "hono";
import { excelExport } from "../service/excel-export.ts";
import { PlainYearMonthSchema } from "../service/date.ts";
import { userRequired } from "../middleware/session-middleware.ts";
import { logOperation } from "./operation-log.ts";

export const exportApp = new Hono();

exportApp.get("/", userRequired, async (c) => {
  const user = c.get("user");
  const monthParam = c.req.query("month");
  if (!monthParam) {
    c.set("failureReason", "missing_export_month");
    c.status(400);
    return c.text("Month query parameter is required");
  }
  // The month ends up in the Content-Disposition filename, so only a YYYY-MM
  // month is accepted.
  const parsed = PlainYearMonthSchema.safeParse(monthParam);
  if (!parsed.success) {
    c.set("failureReason", "invalid_export_month");
    c.status(400);
    return c.text("Month query parameter must be in YYYY-MM format");
  }
  const month = parsed.data;
  const file = await excelExport({ userID: user.userID, month });
  c.header(
    "Content-Disposition",
    `attachment; filename="tunnit-${month.toString()}.xlsx"`,
  );
  c.header(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  logOperation(c, "time_entry.export", user.userID, {
    month: month.toString(),
  });
  return c.body(file);
});
