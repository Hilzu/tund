import { sql } from "./db.ts";

interface Session {
  sessionID: string;
  userID: number;
}

export const upsertSession = ({ sessionID, userID }: Session): void => {
  sql.run`
    INSERT INTO session (session_id, user_id)
    VALUES (${sessionID}, ${userID})
    ON CONFLICT(session_id) DO UPDATE SET
      user_id = excluded.user_id,
      updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  `;
};

export const getSession = (sessionId: string): Session | undefined => {
  return sql.get`
    SELECT
      session_id AS sessionId,
      user_id AS userID
    FROM session
    WHERE session_id = ${sessionId}
  ` as Session | undefined;
};

export const deleteSession = (sessionId: string): void => {
  sql.run`DELETE FROM session WHERE session_id = ${sessionId}`;
};

export const deleteOldSessions = () => {
  return sql.run`
    DELETE FROM session
    WHERE created_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-7 days')
  `;
};
