import type { MiddlewareHandler } from "hono";
import { logger } from "../logger.ts";

export const requestLogger = (): MiddlewareHandler => {
  return async function requestLogger(c, next) {
    const start = Date.now();
    const { method, path } = c.req;
    logger.info(`Incoming request`, {
      requestId: c.get("requestId"),
      method,
      path,
    });

    await next();

    const { status } = c.res;
    logger.info(`Request completed`, {
      requestId: c.get("requestId"),
      status,
      durationMs: Date.now() - start,
    });
  };
};
