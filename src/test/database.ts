import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { databaseFile, nodeEnv } from "../config.ts";
import { exec, sql } from "../db/db.ts";

export const initializeTestDatabase = async (): Promise<void> => {
  assert.equal(nodeEnv, "test", "Test database helpers require NODE_ENV=test");
  assert.equal(
    databaseFile,
    ":memory:",
    "Tests must use an isolated in-memory database",
  );
  const schema = await readFile(
    new URL("../db/schema.sql", import.meta.url),
    "utf8",
  );
  exec(schema);
};

export const resetTestDatabase = (): void => {
  exec(`
    DELETE FROM time_entry;
    DELETE FROM session;
    DELETE FROM code;
    DELETE FROM customer;
    DELETE FROM app_user;
  `);
};

interface TestUser {
  userID: number;
  username: string;
  passwordHash?: string;
  startDate?: string;
}

export const insertTestUser = ({
  userID,
  username,
  passwordHash = "unused-in-test",
  startDate = "2026-01-01",
}: TestUser): void => {
  sql.run`
    INSERT INTO app_user (user_id, username, password_hash, start_date)
    VALUES (${userID}, ${username}, ${passwordHash}, ${startDate})
  `;
};

interface TestCode {
  codeID: number;
  codeText: string;
  label?: string;
  userID?: number;
  customerID?: number;
}

export const insertTestCode = ({
  codeID,
  codeText,
  label = codeText,
  userID = 1,
  customerID = codeID,
}: TestCode): void => {
  sql.run`
    INSERT INTO customer (customer_id, created_by, name)
    VALUES (${customerID}, ${userID}, ${`Customer ${String(customerID)}`})
  `;
  sql.run`
    INSERT INTO code (code_id, created_by, customer_id, code_text, label)
    VALUES (${codeID}, ${userID}, ${customerID}, ${codeText}, ${label})
  `;
};

interface TestTimeEntry {
  timeEntryID?: number;
  userID: number;
  codeID: number;
  entryDate: string;
  minutes: number;
  description?: string;
}

export const insertTestTimeEntry = ({
  timeEntryID,
  userID,
  codeID,
  entryDate,
  minutes,
  description,
}: TestTimeEntry): void => {
  sql.run`
    INSERT INTO time_entry (
      time_entry_id,
      created_by,
      code_id,
      entry_date,
      minutes,
      description
    ) VALUES (
      ${timeEntryID ?? null},
      ${userID},
      ${codeID},
      ${entryDate},
      ${minutes},
      ${description ?? null}
    )
  `;
};
