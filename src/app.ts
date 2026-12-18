import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import { requestLogger } from "./middleware/request-logger.ts";
import { staticFiles } from "./middleware/static-files.ts";
import { logger } from "./logger.ts";
import { webApp } from "./app/web-app.ts";
import { healthApp } from "./app/health.ts";
import {
  sessionMiddleware,
  type SessionVariables,
} from "./middleware/session-middleware.ts";

declare module "hono" {
  interface ContextVariableMap {
    requestId: string;
  }
}

export type HonoVariables = SessionVariables;

export const app = new Hono<{ Variables: HonoVariables }>();

const requestIdMiddleware = createMiddleware(async (c, next) => {
  const requestId = randomUUID();
  c.set("requestId", requestId);
  c.header("X-Request-Id", requestId);
  await next();
});

app.notFound(function notFoundHandler(c) {
  return c.text("Not Found", 404);
});

app.onError(function onErrorHandler(err, c) {
  if (err instanceof HTTPException) return err.getResponse();
  logger.error("Error handling request", err, {
    requestId: c.get("requestId"),
  });
  return c.text("Internal Server Error", 500);
});

app.use(requestIdMiddleware);
app.use(requestLogger());
app.use(bodyLimit({ maxSize: 16 * 1024 }));

app.use("/*", staticFiles("./public"));

app.route("/health", healthApp);

app.use(sessionMiddleware);

app.route("/", webApp);
