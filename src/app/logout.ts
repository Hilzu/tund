import { Hono } from "hono";
import {
  destroySession,
  type SessionVariables,
} from "../middleware/session-middleware.ts";

export const logoutApp = new Hono<{ Variables: SessionVariables }>();

logoutApp.get("/", (c) => {
  destroySession(c, c.get("sessionID"));
  return c.redirect("/");
});
