import type { MiddlewareHandler } from "hono";
import { routePath } from "hono/route";
import { logger } from "../logger.ts";

export const requestLogger = (): MiddlewareHandler => {
  return async function requestLogger(c, next) {
    const start = Date.now();
    const requestId = c.get("requestId");
    const method = c.req.method;
    const route = routePath(c, -1) || "unmatched";

    logger.debug("HTTP request started", { requestId, method, route });
    await next();

    const { status } = c.res;
    const path = c.req.path;
    if ((path === "/health" || path === "/health/") && status < 400) return;

    logger.info("HTTP request", {
      requestId,
      method,
      route,
      status,
      durationMs: Date.now() - start,
    });
  };
};
