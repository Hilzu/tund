import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { after, describe, it } from "node:test";
import { databaseFile, nodeEnv } from "../config.ts";
import { all, exec, sql } from "./db.ts";
import { migrate } from "./migrate.ts";
import { getTimeEntries, upsertTimeEntry } from "./time-entry.ts";

const migrationsDirectory = new URL("./migrations/", import.meta.url);

const schemaVersion = (): unknown => sql.get`PRAGMA user_version`?.user_version;

const tableExists = (name: string): boolean =>
  sql.get`SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = ${name}` !==
  undefined;

// Copies the real migrations plus extra files into a temporary directory.
const temporaryMigrations = async (
  extraFiles: Record<string, string>,
): Promise<URL> => {
  const directory = await mkdtemp(join(tmpdir(), "tund-migrations-"));
  temporaryDirectories.push(directory);
  await cp(migrationsDirectory, directory, { recursive: true });
  for (const [name, contents] of Object.entries(extraFiles)) {
    await writeFile(join(directory, name), contents);
  }
  return pathToFileURL(`${directory}/`);
};

const temporaryDirectories: string[] = [];

// The tests share one in-memory database and run in order: it starts out the
// way production was before migrations existed and is upgraded step by step.
await describe("database migrations", async () => {
  assert.equal(nodeEnv, "test");
  assert.equal(databaseFile, ":memory:");

  after(async () => {
    await Promise.all(
      temporaryDirectories.map((directory) =>
        rm(directory, { recursive: true, force: true }),
      ),
    );
  });

  await it("upgrades a database created before migrations existed", async () => {
    // Before migrations, the schema was applied by hand from schema.sql,
    // which is now migration 1, and user_version stayed at 0.
    exec(
      await readFile(
        new URL("0001_initial_schema.sql", migrationsDirectory),
        "utf8",
      ),
    );
    sql.run`
      INSERT INTO app_user (user_id, username, password_hash)
      VALUES (1, 'alice', 'x'), (2, 'bob', 'x')
    `;
    sql.run`INSERT INTO customer (customer_id, created_by, name) VALUES (1, 1, 'C')`;
    sql.run`
      INSERT INTO code (code_id, created_by, customer_id, code_text)
      VALUES (10, 1, 1, 'PROJECT')
    `;
    sql.run`
      INSERT INTO time_entry
        (time_entry_id, created_by, code_id, entry_date, minutes, description)
      VALUES
        (100, 1, 10, '2026-08-31', 90, 'Planning'),
        (101, 1, 10, '2026-01-15', 390, '')
    `;
    assert.equal(schemaVersion(), 0);

    await migrate();

    assert.equal(schemaVersion(), 4);
    assert.deepEqual(
      sql.all`SELECT is_admin FROM app_user ORDER BY user_id`.map(
        (row) => row.is_admin,
      ),
      [1, 1],
    );
    assert.deepEqual(
      getTimeEntries({
        userID: 1,
        month: Temporal.PlainYearMonth.from("2026-08"),
      }).map((entry) => ({
        ...entry,
        entryDate: entry.entryDate.toString(),
      })),
      [
        {
          timeEntryID: 100,
          entryDate: "2026-08-31",
          codeID: 10,
          codeText: "PROJECT",
          label: null,
          projectID: 1,
          projectName: "C",
          minutes: 90,
          description: "Planning",
        },
      ],
    );
    assert.deepEqual(
      getTimeEntries({
        userID: 1,
        month: Temporal.PlainYearMonth.from("2026-01"),
      }).map(({ timeEntryID, minutes, description }) => ({
        timeEntryID,
        minutes,
        description,
      })),
      [{ timeEntryID: 101, minutes: 390, description: null }],
    );
    assert.deepEqual(all("PRAGMA foreign_key_check"), []);
    assert.equal(sql.get`PRAGMA foreign_keys`?.foreign_keys, 1);

    upsertTimeEntry({
      userID: 2,
      codeID: 10,
      entryDate: Temporal.PlainDate.from("2026-08-31"),
      minutes: 60,
      description: "Planning",
    });
    assert.equal(
      getTimeEntries({
        userID: 1,
        month: Temporal.PlainYearMonth.from("2026-08"),
      })[0]?.minutes,
      90,
    );
    assert.equal(
      getTimeEntries({
        userID: 2,
        month: Temporal.PlainYearMonth.from("2026-08"),
      })[0]?.minutes,
      60,
    );
  });

  await it("does nothing when the database is up to date", async () => {
    sql.run`
      INSERT INTO app_user (username, password_hash) VALUES ('charlie', 'x')
    `;
    await migrate();
    assert.equal(schemaVersion(), 4);
    assert.equal(
      getTimeEntries({
        userID: 1,
        month: Temporal.PlainYearMonth.from("2026-08"),
      }).length,
      1,
    );
    assert.equal(
      sql.get`SELECT is_admin FROM app_user WHERE username = 'charlie'`
        ?.is_admin,
      0,
    );
  });

  await it("rejects values the app would not accept", () => {
    const rejected = [
      () =>
        sql.run`INSERT INTO app_user (username, password_hash) VALUES (' ', 'x')`,
      () =>
        sql.run`
          INSERT INTO app_user (username, password_hash)
          VALUES (${"a".repeat(257)}, 'x')
        `,
      () =>
        sql.run`
          INSERT INTO app_user (username, password_hash, start_date)
          VALUES ('dave', 'x', '1999-12-31')
        `,
      () =>
        sql.run`
          INSERT INTO app_user (username, password_hash, start_date)
          VALUES ('dave', 'x', '2026-08-99')
        `,
      () =>
        sql.run`
          INSERT INTO time_entry (user_id, code_id, entry_date, minutes)
          VALUES (1, 10, '2026-08-99', 60)
        `,
      () =>
        sql.run`
          INSERT INTO time_entry (user_id, code_id, entry_date, minutes)
          VALUES (1, 10, 'not a date', 60)
        `,
      () =>
        sql.run`INSERT INTO customer (created_by, name) VALUES (1, char(9, 10))`,
      () =>
        sql.run`
          INSERT INTO code (created_by, customer_id, code_text)
          VALUES (1, 1, '')
        `,
      () =>
        sql.run`
          INSERT INTO code (created_by, customer_id, code_text, label)
          VALUES (1, 1, 'LONG', ${"a".repeat(257)})
        `,
      () =>
        sql.run`
          INSERT INTO time_entry (user_id, code_id, entry_date, minutes)
          VALUES (1, 10, '2026-08-30', 0)
        `,
      () =>
        sql.run`
          INSERT INTO time_entry (user_id, code_id, entry_date, minutes, description)
          VALUES (1, 10, '2026-08-30', 60, ' ')
        `,
      () =>
        sql.run`
          INSERT INTO time_entry (user_id, code_id, entry_date, minutes, description)
          VALUES (1, 10, '2026-08-30', 60, ${"a".repeat(501)})
        `,
    ];
    for (const insert of rejected) {
      assert.throws(insert, /CHECK constraint failed/);
    }

    sql.run`
      INSERT INTO time_entry (user_id, code_id, entry_date, minutes, description)
      VALUES (1, 10, '2026-08-30', 1, ${"a".repeat(500)})
    `;
    sql.run`DELETE FROM time_entry WHERE entry_date = '2026-08-30'`;
  });

  await it("rolls back a migration that leaves foreign key violations", async () => {
    const directory = await temporaryMigrations({
      "0005_broken.sql": `
        CREATE TABLE broken (broken_id INTEGER PRIMARY KEY) STRICT;
        INSERT INTO time_entry (user_id, code_id, entry_date, minutes)
        VALUES (999, 10, '2026-08-31', 60);
      `,
    });

    await assert.rejects(migrate(directory), /foreign key violations/);

    assert.equal(schemaVersion(), 4);
    assert.equal(tableExists("broken"), false);
    assert.equal(sql.get`PRAGMA foreign_keys`?.foreign_keys, 1);
  });

  await it("rolls back a migration that fails partway", async () => {
    const directory = await temporaryMigrations({
      "0005_partial.sql": `
        CREATE TABLE partial (partial_id INTEGER PRIMARY KEY) STRICT;
        SELECT * FROM missing_table;
      `,
    });

    await assert.rejects(migrate(directory), /no such table: missing_table/);

    assert.equal(schemaVersion(), 4);
    assert.equal(tableExists("partial"), false);
  });

  await it("rejects migration numbers with gaps", async () => {
    const directory = await temporaryMigrations({ "0006_gap.sql": "" });
    await assert.rejects(migrate(directory), /without gaps or duplicates/);
  });

  await it("refuses a database newer than the latest migration", async () => {
    const directory = await mkdtemp(join(tmpdir(), "tund-migrations-"));
    temporaryDirectories.push(directory);
    await cp(
      new URL("0001_initial_schema.sql", migrationsDirectory),
      join(directory, "0001_initial_schema.sql"),
    );

    await assert.rejects(
      migrate(pathToFileURL(`${directory}/`)),
      /schema version 4 is newer than the latest migration 1/,
    );
  });
});
