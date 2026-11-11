import assert from "node:assert/strict";
import { before, beforeEach, describe, it } from "node:test";
import {
  initializeTestDatabase,
  insertTestUser,
  resetTestDatabase,
} from "../test/database.ts";
import { sql } from "./db.ts";
import {
  deleteOldSessions,
  deleteSession,
  getSession,
  upsertSession,
} from "./session.ts";

await describe("session repository", async () => {
  before(initializeTestDatabase);

  beforeEach(() => {
    resetTestDatabase();
    insertTestUser({ userID: 1, username: "alice" });
    insertTestUser({ userID: 2, username: "bob" });
  });

  await it("creates, reads, and updates a session", () => {
    upsertSession({ sessionID: "session-1", userID: 1 });
    assert.deepEqual(
      { ...getSession("session-1") },
      {
        sessionID: "session-1",
        userID: 1,
      },
    );

    upsertSession({ sessionID: "session-1", userID: 2 });
    assert.deepEqual(
      { ...getSession("session-1") },
      {
        sessionID: "session-1",
        userID: 2,
      },
    );
  });

  await it("deletes a session", () => {
    upsertSession({ sessionID: "session-1", userID: 1 });
    deleteSession("session-1");
    assert.equal(getSession("session-1"), undefined);
  });

  await it("rejects expired sessions without relying on cleanup", () => {
    sql.run`
      INSERT INTO session (session_id, user_id, created_at)
      VALUES
        ('expired', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-8 days')),
        ('boundary', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-7 days')),
        ('valid', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-6 days'))
    `;

    assert.equal(getSession("expired"), undefined);
    assert.equal(getSession("boundary"), undefined);
    assert.equal(getSession("valid")?.userID, 1);
    assert.equal(sql.get`SELECT count(*) AS count FROM session`?.count, 3);
    assert.equal(deleteOldSessions().changes, 2);
  });

  await it("deletes sessions older than seven days", () => {
    sql.run`
      INSERT INTO session (session_id, user_id, created_at)
      VALUES (${"old-session"}, ${1}, ${"2020-01-01T00:00:00.000Z"})
    `;
    upsertSession({ sessionID: "new-session", userID: 1 });

    const result = deleteOldSessions();

    assert.equal(result.changes, 1);
    assert.equal(getSession("old-session"), undefined);
    assert.deepEqual(
      { ...getSession("new-session") },
      {
        sessionID: "new-session",
        userID: 1,
      },
    );
  });
});
