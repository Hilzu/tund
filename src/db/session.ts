import { loadQueryFromString } from "./db.ts";

interface Session {
  sessionID: string;
  userID: number;
}

const upsertQuery = loadQueryFromString(`
INSERT INTO session (session_id, user_id)
VALUES (:sessionID, :userID)
ON CONFLICT(session_id) DO UPDATE SET
  user_id = excluded.user_id,
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
`);

export const upsertSession = ({ sessionID, userID }: Session): void => {
  upsertQuery.run({ sessionID, userID });
};

const getQuery = loadQueryFromString<Session>(`
SELECT
 session_id AS sessionId, user_id AS userID
FROM session
WHERE session_id = :sessionId
`);

export const getSession = (sessionId: string): Session | undefined => {
  return getQuery.get({ sessionId });
};

const deleteQuery = loadQueryFromString(
  `DELETE FROM session WHERE session_id = :sessionId`,
);

export const deleteSession = (sessionId: string): void => {
  deleteQuery.run({ sessionId });
};
