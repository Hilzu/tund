import assert from "node:assert/strict";
import { before, beforeEach, describe, it } from "node:test";
import { initializeTestDatabase, resetTestDatabase } from "../test/database.ts";
import { sql } from "../db/db.ts";
import { createUser, getUserByID } from "../db/user.ts";
import { parseCreateUserArgs } from "./create-user.ts";

await describe("create-user CLI", async () => {
  before(initializeTestDatabase);
  beforeEach(resetTestDatabase);

  await it("defaults the start date to today", () => {
    const args = parseCreateUserArgs(
      ["-u", "alice", "-p", "secret"],
      Temporal.PlainDate.from("2026-01-02"),
    );
    assert.deepEqual(
      { ...args, startDate: args.startDate.toString() },
      {
        username: "alice",
        password: "secret",
        startDate: "2026-01-02",
        isAdmin: false,
      },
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
      ]).startDate.toString(),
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

  await it("rejects start dates before 2000 or over a year ahead", () => {
    for (const startDate of ["1999-12-31", "2027-01-03"]) {
      assert.throws(
        () =>
          parseCreateUserArgs(
            ["-u", "alice", "-p", "secret", "-s", startDate],
            Temporal.PlainDate.from("2026-01-02"),
          ),
        /--start-date must be on or after 2000-01-01/,
      );
    }
  });

  await it("requires username and password", () => {
    assert.throws(
      () => parseCreateUserArgs(["-u", "alice"]),
      /Both --username and --password must be provided/,
    );
  });

  await it("creates a user with the parsed start date", async () => {
    assert.ok(
      await createUser(parseCreateUserArgs(["-u", "alice", "-p", "secret"])),
    );

    const user = sql.get`
      SELECT username, start_date AS startDate
      FROM app_user
      WHERE username = ${"alice"}
    ` as { username: string; startDate: string } | undefined;
    assert.match(user?.startDate ?? "", /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(user?.username, "alice");
  });

  await it("creates an administrator only when requested", async () => {
    assert.ok(
      await createUser(parseCreateUserArgs(["-u", "alice", "-p", "secret"])),
    );
    assert.ok(
      await createUser(
        parseCreateUserArgs(["-u", "admin", "-p", "secret", "--admin"]),
      ),
    );
    assert.equal(getUserByID(1)?.isAdmin, false);
    assert.equal(getUserByID(2)?.isAdmin, true);
  });
});
