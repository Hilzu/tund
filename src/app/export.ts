import { Hono } from "hono";
import { excelExport } from "../service/excel-export.ts";
import { userRequired } from "../middleware/session-middleware.ts";

export const exportApp = new Hono();

// The month ends up in the Content-Disposition filename, so only a YYYY-MM
// month is accepted.
const monthPattern = /^\d{4}-(?:0[1-9]|1[0-2])$/;

exportApp.get("/", userRequired, async (c) => {
  const user = c.get("user");
  const month = c.req.query("month");
  if (!month) {
    c.status(400);
    return c.text("Month query parameter is required");
  }
  if (!monthPattern.test(month)) {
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
  return c.body(file);
});
