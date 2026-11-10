import { Hono } from "hono";
import { excelExport } from "../service/excel-export.ts";
import { userRequired } from "../middleware/session-middleware.ts";

export const exportApp = new Hono();

exportApp.get("/", userRequired, async (c) => {
  const user = c.get("user");
  const month = c.req.query("month");
  if (!month) {
    c.status(400);
    return c.text("Month query parameter is required");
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
