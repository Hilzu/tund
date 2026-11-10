import assert from "node:assert/strict";
import { before, beforeEach, describe, it } from "node:test";
import { initializeTestDatabase, resetTestDatabase } from "../test/database.ts";
import { sql } from "../db/db.ts";
import { createUser } from "../db/user.ts";
import { parseCreateUserArgs } from "./create-user.ts";

await describe("create-user CLI", async () => {
  before(initializeTestDatabase);
  beforeEach(resetTestDatabase);

  await it("defaults the start date to today's local date", () => {
    assert.deepEqual(
      parseCreateUserArgs(
        ["-u", "alice", "-p", "secret"],
        new Date(2026, 0, 2, 23, 30),
      ),
      { username: "alice", password: "secret", startDate: "2026-01-02" },
    );
  });

  await it("accepts an explicit start date", () => {
    assert.equal(
      parseCreateUserArgs([
        "--username",
        "alice",
        "--password",
        "secret",
        "--start-date",
        "2025-12-31",
      ]).startDate,
      "2025-12-31",
    );
  });

  await it("rejects invalid start dates", () => {
    for (const startDate of [
      "2025-02-30",
      "2025-1-01",
      "2025-01-01T00:00:00Z",
    ]) {
      assert.throws(
        () =>
          parseCreateUserArgs(["-u", "alice", "-p", "secret", "-s", startDate]),
        /--start-date must be a valid date/,
      );
    }
  });

  await it("requires username and password", () => {
    assert.throws(
      () => parseCreateUserArgs(["-u", "alice"]),
      /Both --username and --password must be provided/,
    );
  });

  await it("creates a user with the parsed start date", () => {
    createUser(parseCreateUserArgs(["-u", "alice", "-p", "secret"]));

    const user = sql.get`
      SELECT username, start_date AS startDate
      FROM app_user
      WHERE username = ${"alice"}
    ` as { username: string; startDate: string } | undefined;
    assert.match(user?.startDate ?? "", /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(user?.username, "alice");
  });
});
