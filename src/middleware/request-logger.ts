import type { MiddlewareHandler } from "hono";
import { routePath } from "hono/route";
import { logger } from "../logger.ts";
import type { SessionVariables } from "./session-middleware.ts";

export type FailureReason =
  | "account_rate_limit"
  | "admin_required"
  | "billing_code_already_exists"
  | "body_too_large"
  | "csrf_rejected"
  | "database_health_check_failed"
  | "global_rate_limit"
  | "internal_error"
  | "invalid_billing_code_form"
  | "invalid_credentials"
  | "invalid_export_month"
  | "invalid_login_form"
  | "invalid_project_form"
  | "invalid_time_entry"
  | "invalid_time_entry_id"
  | "invalid_user_form"
  | "missing_export_month"
  | "password_work_saturated"
  | "project_unavailable"
  | "route_not_found"
  | "unknown_time_entry_action"
  | "username_already_exists";

export const requestLogger = (): MiddlewareHandler<{
  Variables: SessionVariables;
}> => {
  return async function requestLogger(c, next) {
    const start = Date.now();
    const requestId = c.get("requestId");
    const { method, path } = c.req;
    const route = routePath(c, -1) || "unmatched";

    logger.debug("HTTP request started", { requestId, method, path, route });
    await next();

    const { status } = c.res;
    // Routes that would flood the log mark successful responses as skippable;
    // failures are always logged.
    if (status < 400 && c.get("skipAccessLog")) return;

    const actorUserID = c.get("userID");
    logger.info("HTTP request", {
      requestId,
      method,
      path,
      route,
      status,
      durationMs: Date.now() - start,
      ...(status >= 400 && {
        failureReason: c.get("failureReason") ?? "http_error",
        ...(actorUserID !== undefined && { actorUserID }),
      }),
    });
  };
};
