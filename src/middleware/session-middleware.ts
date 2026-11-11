import { randomUUID } from "node:crypto";
import { deleteCookie, getSignedCookie, setSignedCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import type { Context } from "hono";
import type { CookieOptions } from "hono/utils/cookie";
import { cookieSecret, origin } from "../config.ts";
import {
  deleteSession,
  getSession,
  sessionMaxAgeSeconds,
  upsertSession,
} from "../db/session.ts";
import { logger } from "../logger.ts";
import { getUserByID, type User } from "../db/user.ts";

const sessionCookieName = "tund_sid";

// Deleting a cookie only works when Domain and Path match the cookie that was
// set, so setting and deleting the session cookie share these attributes.
// Leaving Domain out makes the cookie host-only, so it is not sent to
// subdomains of the origin.
export const getSessionCookieOptions = (origin: URL): CookieOptions => ({
  httpOnly: true,
  sameSite: "lax",
  secure: origin.protocol === "https:",
  path: "/",
});

// Session cookies used to be set with Domain=<origin hostname>. Browsers keep
// that cookie apart from the host-only one and send the older cookie first,
// which is the one the app reads, so a stale one would keep the user logged
// out. Clear it wherever the session cookie is set or cleared. This can be
// removed once the old cookies have expired, seven days after deployment.
const getLegacySessionCookieOptions = (origin: URL): CookieOptions => ({
  ...getSessionCookieOptions(origin),
  domain: origin.hostname,
});

const clearSessionCookies = (c: Context): void => {
  deleteCookie(c, sessionCookieName, getSessionCookieOptions(origin));
  deleteCookie(c, sessionCookieName, getLegacySessionCookieOptions(origin));
};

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
    clearSessionCookies(c);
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
  deleteCookie(c, sessionCookieName, getLegacySessionCookieOptions(origin));
  await setSignedCookie(c, sessionCookieName, sessionID, cookieSecret, {
    ...getSessionCookieOptions(origin),
    maxAge: sessionMaxAgeSeconds,
  });
};

export const destroySession = (
  c: Context,
  sessionID: string | undefined,
): void => {
  clearSessionCookies(c);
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
