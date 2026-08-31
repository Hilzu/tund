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
  userID?: number;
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
  c.set("sessionID", session.sessionID);
  c.set("userID", session.userID);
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

export const destroySession = (
  c: Context,
  sessionID: string | undefined,
): void => {
  deleteCookie(c, sessionCookieName);
  if (sessionID) deleteSession(sessionID);
};

export interface UserMiddlewareVariables extends SessionVariables {
  user: User;
}

export const userRequired = createMiddleware<{
  Variables: UserMiddlewareVariables;
}>(async (c, next) => {
  const userID = c.get("userID");
  if (!userID) return c.redirect("/login");

  const user = getUserByID(userID);
  if (!user) {
    logger.warn("User not found for session", {
      requestId: c.get("requestId"),
      userID,
      sessionID: c.get("sessionID"),
    });
    destroySession(c, c.get("sessionID"));
    return c.redirect("/login");
  }

  c.set("user", user);
  return next();
});
