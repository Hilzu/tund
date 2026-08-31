import { randomBytes } from "node:crypto";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { requestId } from "hono/request-id";
import { serveStatic } from "@hono/node-server/serve-static";
import { requestLogger } from "./middleware/request-logger.ts";
import { logger } from "./logger.ts";
import { webApp } from "./app/web-app.ts";
import {
  sessionMiddleware,
  type SessionVariables,
} from "./middleware/session-middleware.ts";

export type HonoVariables = SessionVariables;

export const app = new Hono<{ Variables: HonoVariables }>();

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

app.use("/*", serveStatic({ root: "./public" }));

const generateRequestId = () => {
  return randomBytes(6).toString("hex");
};

app.use(requestId({ generator: generateRequestId }));

app.use(sessionMiddleware);

app.use(requestLogger());

app.route("/", webApp);
