import { Hono } from "hono";
import { excelExport } from "../service/excel-export.ts";
import { userRequired } from "../middleware/session-middleware.ts";
import { logOperation } from "./operation-log.ts";

export const exportApp = new Hono();

// The month ends up in the Content-Disposition filename, so only a YYYY-MM
// month is accepted.
const monthPattern = /^\d{4}-(?:0[1-9]|1[0-2])$/;

exportApp.get("/", userRequired, async (c) => {
  const user = c.get("user");
  const month = c.req.query("month");
  if (!month) {
    c.set("failureReason", "missing_export_month");
    c.status(400);
    return c.text("Month query parameter is required");
  }
  if (!monthPattern.test(month)) {
    c.set("failureReason", "invalid_export_month");
    c.status(400);
    return c.text("Month query parameter must be in YYYY-MM format");
  }
  const file = await excelExport({ userID: user.userID, month });
  c.header(
    "Content-Disposition",
    `attachment; filename="tunnit-${month}.xlsx"`,
  );
  c.header(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  logOperation(c, "time_entry.export", user.userID, { month });
  return c.body(file);
});
