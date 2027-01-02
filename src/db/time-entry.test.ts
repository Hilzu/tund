import assert from "node:assert/strict";
import { before, beforeEach, describe, it } from "node:test";
import {
  initializeTestDatabase,
  insertTestCode,
  insertTestTimeEntry,
  insertTestUser,
  resetTestDatabase,
} from "../test/database.ts";
import {
  deleteUserTimeEntryByID,
  getTimeEntries,
  insertTimeEntries,
  upsertTimeEntry,
} from "./time-entry.ts";

await describe("time-entry repository", async () => {
  before(initializeTestDatabase);

  beforeEach(() => {
    resetTestDatabase();
    insertTestUser({ userID: 1, username: "alice" });
    insertTestUser({ userID: 2, username: "bob" });
    insertTestCode({ codeID: 10, codeText: "PROJECT" });
  });

  await it("adds minutes to an existing entry with the same description", () => {
    const planningID = upsertTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: Temporal.PlainDate.from("2026-08-31"),
      minutes: 60,
      description: "Planning",
    });
    upsertTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: Temporal.PlainDate.from("2026-08-31"),
      minutes: 15,
      description: undefined,
    });
    const updatedID = upsertTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: Temporal.PlainDate.from("2026-08-31"),
      minutes: 30,
      description: "  Planning ",
    });
    upsertTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: Temporal.PlainDate.from("2026-08-31"),
      minutes: 15,
      description: " ",
    });

    assert.equal(updatedID, planningID);
    assert.deepEqual(
      getTimeEntries({
        userID: 1,
        month: Temporal.PlainYearMonth.from("2026-08"),
      }).map((entry) => [entry.description, entry.minutes]),
      [
        ["Planning", 90],
        [null, 30],
      ],
    );
  });

  await it("keeps entries with different descriptions on separate rows", () => {
    for (const description of ["Planning", "Code review"]) {
      upsertTimeEntry({
        userID: 1,
        codeID: 10,
        entryDate: Temporal.PlainDate.from("2026-08-31"),
        minutes: 60,
        description,
      });
    }

    assert.deepEqual(
      getTimeEntries({
        userID: 1,
        month: Temporal.PlainYearMonth.from("2026-08"),
      }).map((entry) => [entry.description, entry.minutes]),
      [
        ["Planning", 60],
        ["Code review", 60],
      ],
    );
  });

  await it("keeps different users' hours on the same code and day apart", () => {
    upsertTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: Temporal.PlainDate.from("2026-08-31"),
      minutes: 60,
      description: undefined,
    });
    upsertTimeEntry({
      userID: 2,
      codeID: 10,
      entryDate: Temporal.PlainDate.from("2026-08-31"),
      minutes: 120,
      description: undefined,
    });
    insertTimeEntries([
      {
        userID: 2,
        codeID: 10,
        entryDate: Temporal.PlainDate.from("2026-09-01"),
        minutes: 30,
        description: undefined,
      },
    ]);
    insertTimeEntries([
      {
        userID: 1,
        codeID: 10,
        entryDate: Temporal.PlainDate.from("2026-09-01"),
        minutes: 45,
        description: undefined,
      },
    ]);

    const minutesFor = (userID: number, month: string) =>
      getTimeEntries({
        userID,
        month: Temporal.PlainYearMonth.from(month),
      }).map((entry) => entry.minutes);
    assert.deepEqual(minutesFor(1, "2026-08"), [60]);
    assert.deepEqual(minutesFor(2, "2026-08"), [120]);
    assert.deepEqual(minutesFor(1, "2026-09"), [45]);
    assert.deepEqual(minutesFor(2, "2026-09"), [30]);
  });

  await it("filters entries by user", () => {
    upsertTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: Temporal.PlainDate.from("2026-08-31"),
      minutes: 60,
      description: "Alice's work",
    });
    upsertTimeEntry({
      userID: 2,
      codeID: 10,
      entryDate: Temporal.PlainDate.from("2026-08-30"),
      minutes: 120,
      description: "Bob's work",
    });

    assert.equal(
      getTimeEntries({
        userID: 1,
        month: Temporal.PlainYearMonth.from("2026-08"),
      })[0]?.minutes,
      60,
    );
    assert.equal(
      getTimeEntries({
        userID: 2,
        month: Temporal.PlainYearMonth.from("2026-08"),
      })[0]?.minutes,
      120,
    );
  });

  await it("inserts only missing entries in a repeated range", () => {
    insertTestTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: "2026-08-31",
      minutes: 45,
    });

    insertTimeEntries([
      {
        userID: 1,
        codeID: 10,
        entryDate: Temporal.PlainDate.from("2026-08-31"),
        minutes: 60,
        description: undefined,
      },
      {
        userID: 1,
        codeID: 10,
        entryDate: Temporal.PlainDate.from("2026-09-01"),
        minutes: 60,
        description: undefined,
      },
    ]);

    assert.equal(
      getTimeEntries({
        userID: 1,
        month: Temporal.PlainYearMonth.from("2026-08"),
      })[0]?.minutes,
      45,
    );
    assert.equal(
      getTimeEntries({
        userID: 1,
        month: Temporal.PlainYearMonth.from("2026-09"),
      })[0]?.minutes,
      60,
    );
  });

  await it("adds a repeated entry beside one with a different description", () => {
    insertTestTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: "2026-08-31",
      minutes: 45,
      description: "Planning",
    });

    insertTimeEntries([
      {
        userID: 1,
        codeID: 10,
        entryDate: Temporal.PlainDate.from("2026-08-31"),
        minutes: 60,
        description: "Code review",
      },
    ]);

    assert.deepEqual(
      getTimeEntries({
        userID: 1,
        month: Temporal.PlainYearMonth.from("2026-08"),
      }).map((entry) => [entry.description, entry.minutes]),
      [
        ["Planning", 45],
        ["Code review", 60],
      ],
    );
  });

  await it("rolls back a repeated insert when any entry is invalid", () => {
    assert.throws(() => {
      insertTimeEntries([
        {
          userID: 1,
          codeID: 10,
          entryDate: Temporal.PlainDate.from("2026-08-31"),
          minutes: 60,
          description: undefined,
        },
        {
          userID: 1,
          codeID: 999,
          entryDate: Temporal.PlainDate.from("2026-09-01"),
          minutes: 60,
          description: undefined,
        },
      ]);
    }, /FOREIGN KEY constraint failed/);

    assert.deepEqual(
      getTimeEntries({
        userID: 1,
        month: Temporal.PlainYearMonth.from("2026-08"),
      }),
      [],
    );
  });

  await it("does not delete another user's entry", () => {
    insertTestTimeEntry({
      timeEntryID: 100,
      userID: 2,
      codeID: 10,
      entryDate: "2026-08-31",
      minutes: 60,
    });

    deleteUserTimeEntryByID({ userID: 1, timeEntryID: 100 });
    assert.equal(
      getTimeEntries({
        userID: 2,
        month: Temporal.PlainYearMonth.from("2026-08"),
      }).length,
      1,
    );

    deleteUserTimeEntryByID({ userID: 2, timeEntryID: 100 });
    assert.equal(
      getTimeEntries({
        userID: 2,
        month: Temporal.PlainYearMonth.from("2026-08"),
      }).length,
      0,
    );
  });

  await it("filters by month and returns newest entries first", () => {
    insertTestTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: "2026-07-31",
      minutes: 30,
    });
    insertTestTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: "2026-08-01",
      minutes: 60,
    });
    insertTestTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: "2026-08-31",
      minutes: 90,
    });
    insertTestTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: "2026-09-01",
      minutes: 120,
    });

    const entries = getTimeEntries({
      userID: 1,
      month: Temporal.PlainYearMonth.from("2026-08"),
    });
    assert.deepEqual(
      entries.map((entry) => entry.entryDate.toString()),
      ["2026-08-31", "2026-08-01"],
    );
  });
});
