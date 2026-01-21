import { randomUUID } from "node:crypto";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import type { Context } from "hono";
import { cookieSecret, origin } from "../config.ts";
import { deleteSession, getSession, upsertSession } from "../db/session.ts";
import { logger } from "../logger.ts";
import { getUserByID, type User } from "../db/user.ts";

const sessionCookieName = "tund_sid";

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
    deleteCookie(c, sessionCookieName);
    return next();
  }
  c.set("sessionID", sessionID);

  const user = getUserByID(session.userID);
  if (!user) {
    logger.warn("Session has invalid userID", {
      requestId: c.get("requestId"),
      sessionID,
      userID: session.userID,
    });
    deleteCookie(c, sessionCookieName);
    deleteSession(sessionID);
    return next();
  }
  c.set("user", user);
  return next();
});

export const createSession = async (
  c: Context,
  userID: number,
): Promise<void> => {
  const sessionID = randomUUID();
  upsertSession({ sessionID, userID });
  await setSignedCookie(c, sessionCookieName, sessionID, cookieSecret, {
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 7,
    sameSite: "lax",
    secure: origin.protocol === "https",
    domain: origin.hostname,
    path: "/",
  });
};

export const destroySession = (c: Context): void => {
  const sessionID = deleteCookie(c, sessionCookieName);
  if (sessionID) deleteSession(sessionID);
};
