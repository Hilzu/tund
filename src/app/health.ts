import { Hono } from "hono";
import packageJson from "../../package.json" with { type: "json" };
import { appRevision } from "../config.ts";
import { sql } from "../db/db.ts";
import { logger } from "../logger.ts";

export const healthApp = new Hono();

healthApp.get("/", (c) => {
  c.set("skipAccessLog", true);
  c.header("Cache-Control", "no-store");
  const version = { version: packageJson.version, revision: appRevision };

  try {
    sql.get`SELECT 1`;
  } catch (error) {
    const failureReason = "database_health_check_failed";
    c.set("failureReason", failureReason);
    logger.error("Health check database query failed", error, {
      requestId: c.get("requestId"),
      failureReason,
    });
    return c.json({ status: "error", ...version }, 503);
  }

  return c.json({ status: "ok", ...version });
});
