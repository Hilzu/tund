import { Hono } from "hono";
import {
  destroySession,
  type SessionVariables,
} from "../middleware/session-middleware.ts";

export const logoutApp = new Hono<{ Variables: SessionVariables }>();

// Logout changes state, so it is a POST that the CSRF middleware checks. A GET
// would let any site log users out with a link or an image.
logoutApp.post("/", (c) => {
  destroySession(c, c.get("sessionID"));
  return c.redirect("/");
});
