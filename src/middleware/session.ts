import { deleteCookie, getSignedCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { cookieSecret } from "../config.ts";
import { deleteSession, getSession } from "../db/session.ts";
import { logger } from "../logger.ts";
import { getUserByID, type User } from "../db/user.ts";

export interface SessionVariables {
  sessionID?: string;
  user?: User;
}

export const sessionMiddleware = createMiddleware<{
  Variables: SessionVariables;
}>(async (c, next) => {
  const cookies = await getSignedCookie(c, cookieSecret);
  const { tund_sid: sessionID } = cookies;
  if (!sessionID) return next();

  const session = getSession(sessionID);
  if (!session) {
    logger.warn("Invalid session ID cookie", {
      requestId: c.get("requestId"),
      sessionID,
    });
    deleteCookie(c, "tund_sid");
    return next();
  }
  c.set("sessionID", sessionID);

  if (!session.userID) return next();
  const user = getUserByID(session.userID);
  if (!user) {
    logger.warn("Session has invalid userID", {
      requestId: c.get("requestId"),
      sessionID,
      userID: session.userID,
    });
    deleteCookie(c, "tund_sid");
    deleteSession(sessionID);
    return next();
  }
  c.set("user", user);
});
