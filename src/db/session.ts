import { loadQueryFromString } from "./db.ts";

const upsertQuery = loadQueryFromString(`
INSERT INTO session (session_id, user_id)
VALUES (:sessionID, :userID)
ON CONFLICT(session_id) DO UPDATE SET
  user_id = excluded.user_id,
  updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
`);

interface Session {
  sessionID: string;
  userID: number | null;
}

export const upsertSession = ({ sessionID, userID }: Session): void => {
  upsertQuery.run({
    sessionID,
    userID: userID ?? null,
  });
};

const getQuery = loadQueryFromString<Session>(`
SELECT
 session_id AS sessionId, user_id AS userID
FROM session
WHERE session_id = :sessionId
`);

export const getSession = (sessionId: string): Session | null => {
  const row = getQuery.all({ sessionId })[0];
  return row ?? null;
};

const deleteQuery = loadQueryFromString(
  `DELETE FROM session WHERE session_id = :sessionId`,
);

export const deleteSession = (sessionId: string): void => {
  deleteQuery.run({ sessionId });
};
