import { Hono } from "hono";
import {
  destroySession,
  type SessionVariables,
} from "../middleware/session-middleware.ts";
import { logOperation } from "./operation-log.ts";

export const logoutApp = new Hono<{ Variables: SessionVariables }>();

// Logout changes state, so it is a POST that the CSRF middleware checks. A GET
// would let any site log users out with a link or an image.
logoutApp.post("/", (c) => {
  const userID = c.get("userID");
  if (destroySession(c, c.get("sessionID")) && userID !== undefined) {
    logOperation(c, "auth.logout", userID);
  }
  return c.redirect("/");
});
