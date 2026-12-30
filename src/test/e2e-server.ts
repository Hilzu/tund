// Starts the application for browser tests on a fresh database seeded with
// `e2e-data.ts`. Run it with `src/test/e2e.env`: Playwright starts it through
// `pnpm e2e-server`, and agents can start it themselves for playwright-cli.
import "../tsx-loader.ts";
import assert from "node:assert/strict";
import { rm } from "node:fs/promises";
import { databaseFile, nodeEnv } from "../config.ts";
import { e2eCodes, e2eDemoUser, e2eUserStartDate } from "./e2e-data.ts";

assert.equal(nodeEnv, "test", "The browser-test server requires NODE_ENV=test");
assert.notEqual(
  databaseFile,
  ":memory:",
  "Browser tests share the database file with the test runner",
);

// The database module opens the file when it is first imported, so the
// previous run's database is removed before anything imports it.
await Promise.all(
  ["", "-wal", "-shm"].map((suffix) =>
    rm(`${databaseFile}${suffix}`, { force: true }),
  ),
);

const { migrate } = await import("../db/migrate.ts");
const { createUser } = await import("../db/user.ts");
const { insertTestCode } = await import("./database.ts");

await migrate();
assert.ok(
  await createUser({
    ...e2eDemoUser,
    startDate: Temporal.PlainDate.from(e2eUserStartDate),
  }),
);
for (const code of e2eCodes) {
  insertTestCode({ ...code, userID: 1 });
}

await import("../main.ts");
