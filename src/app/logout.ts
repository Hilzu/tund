import { Hono } from "hono";
import { deleteCookie } from "hono/cookie";
import { deleteSession } from "../db/session.ts";

export const logoutApp = new Hono();

logoutApp.get("/", (c) => {
  const sessionID = deleteCookie(c, "tund_sid");
  if (sessionID) deleteSession(sessionID);
  return c.redirect("/");
});
