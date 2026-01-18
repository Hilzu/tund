import type { Cookie } from "express-session";
import { loadQueryFromString } from "./db.ts";

const upsertQuery = loadQueryFromString(`
INSERT INTO session (session_id, user_id, cookie)
VALUES (:sessionID, :userID, :cookie)
ON CONFLICT(session_id) DO UPDATE SET
  user_id = excluded.user_id,
  cookie = excluded.cookie,
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
`);

interface Session {
  sessionID: string;
  userID: number | null;
  cookie: Cookie;
}

interface DBSession {
  sessionID: string;
  userID: number | null;
  cookie: string;
}

export const upsertSession = ({ sessionID, userID, cookie }: Session): void => {
  upsertQuery.run({
    sessionID,
    userID: userID ?? null,
    cookie: JSON.stringify(cookie),
  });
};

const getQuery = loadQueryFromString<DBSession>(`
SELECT
 session_id AS sessionId, user_id AS userID, cookie
FROM session
WHERE session_id = :sessionId
`);

export const getSession = (sessionId: string): Session | null => {
  const row = getQuery.all({ sessionId })[0];
  if (!row) return null;
  return { ...row, cookie: JSON.parse(row.cookie) as Cookie };
};

const deleteQuery = loadQueryFromString(
  `DELETE FROM session WHERE session_id = :sessionId`,
);

export const deleteSession = (sessionId: string): void => {
  deleteQuery.run({ sessionId });
};
