import assert from "node:assert/strict";
import { it } from "node:test";
import packageJson from "../../package.json" with { type: "json" };

const revision = "da87467220a3ea1e3db7591b4047a10c70461eda";
const previousRevision = process.env.APP_REVISION;
process.env.APP_REVISION = revision;
const { app } = await import("../app.ts");
if (previousRevision === undefined) delete process.env.APP_REVISION;
else process.env.APP_REVISION = previousRevision;
const { sql } = await import("../db/db.ts");

await it("reports database health and the deployed version without authentication", async (t) => {
  const output = t.mock.method(console, "log");
  const response = await app.request("/health");

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.match(response.headers.get("content-type") ?? "", /application\/json/);
  assert.equal(response.headers.get("set-cookie"), null);
  assert.deepEqual(await response.json(), {
    status: "ok",
    version: packageJson.version,
    revision,
  });
  assert.equal(output.mock.calls.length, 0);
});

await it("returns an uncached 503 without leaking database errors", async (t) => {
  const output = t.mock.method(console, "log");
  t.mock.method(sql, "get", () => {
    throw new Error("Private database path /var/lib/tund/db.sqlite");
  });
  const response = await app.request("/health");

  assert.equal(response.status, 503);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), {
    status: "error",
    version: packageJson.version,
    revision,
  });
  const request = output.mock.calls
    .map(({ arguments: [line] }) => String(line))
    .find((line) => line.includes("HTTP request"));
  assert.match(
    request ?? "",
    /status=503.*failureReason=['"]database_health_check_failed['"]/,
  );
});
