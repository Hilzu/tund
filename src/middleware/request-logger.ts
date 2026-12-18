import type { MiddlewareHandler } from "hono";
import { routePath } from "hono/route";
import { logger } from "../logger.ts";

export const requestLogger = (): MiddlewareHandler => {
  return async function requestLogger(c, next) {
    const start = Date.now();
    await next();

    const { status } = c.res;
    const path = c.req.path;
    if ((path === "/health" || path === "/health/") && status < 400) return;

    logger.info("HTTP request", {
      requestId: c.get("requestId"),
      method: c.req.method,
      route: routePath(c, -1) || "unmatched",
      status,
      durationMs: Date.now() - start,
    });
  };
};
