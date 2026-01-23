import { Hono } from "hono";
import { destroySession } from "../middleware/session-middleware.ts";

export const logoutApp = new Hono();

logoutApp.get("/", (c) => {
  destroySession(c);
  return c.redirect("/");
});
