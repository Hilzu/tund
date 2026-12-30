import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { defineMiddleware } from "hono/handler";
import { bodyLimit } from "hono/body-limit";
import { HTTPException } from "hono/http-exception";
import {
  requestLogger,
  type FailureReason,
} from "./middleware/request-logger.ts";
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
    failureReason?: FailureReason;
    servedStaticFile?: true;
  }
}

export type HonoVariables = SessionVariables;

export const app = new Hono<{ Variables: HonoVariables }>();

const requestIdMiddleware = defineMiddleware(async (c, next) => {
  const requestId = randomUUID();
  c.set("requestId", requestId);
  await next();
  c.header("X-Request-Id", requestId);
});

app.notFound(function notFoundHandler(c) {
  c.set("failureReason", "route_not_found");
  return c.text("Not Found", 404);
});

app.onError(function onErrorHandler(err, c) {
  if (err instanceof HTTPException) return err.getResponse();
  const failureReason = "internal_error";
  c.set("failureReason", failureReason);
  logger.error("Error handling request", err, {
    requestId: c.get("requestId"),
    failureReason,
  });
  return c.text("Internal Server Error", 500);
});

app.use(requestIdMiddleware);
app.use(requestLogger());
app.use(
  bodyLimit({
    maxSize: 16 * 1024,
    onError: (c) => {
      c.set("failureReason", "body_too_large");
      return new Response("Payload Too Large", { status: 413 });
    },
  }),
);

app.use("/*", staticFiles("./public"));

app.route("/health", healthApp);

app.use(sessionMiddleware);

app.route("/", webApp);
