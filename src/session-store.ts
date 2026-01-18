import { Store, type SessionData } from "express-session";
import { upsertSession, deleteSession, getSession } from "./db/session.ts";

declare module "express-session" {
  interface SessionData {
    userID: number | null;
  }
}

export class SessionStore extends Store {
  destroy(sid: string, callback: (err?: unknown) => void) {
    try {
      deleteSession(sid);
      callback();
    } catch (err) {
      callback(err);
    }
  }

  get(
    sid: string,
    callback: (err: unknown, session?: SessionData | null) => void,
  ): void {
    try {
      const session = getSession(sid);
      callback(null, session ?? null);
    } catch (err) {
      callback(err);
    }
  }

  set(
    sid: string,
    session: SessionData,
    callback: (err?: unknown) => void,
  ): void {
    try {
      upsertSession({ sessionID: sid, ...session });
      callback();
    } catch (err) {
      callback(err);
    }
  }

  touch(
    sid: string,
    session: SessionData,
    callback: (err?: unknown) => void,
  ): void {
    try {
      upsertSession({ sessionID: sid, ...session });
      callback();
    } catch (err) {
      callback(err);
    }
  }
}
