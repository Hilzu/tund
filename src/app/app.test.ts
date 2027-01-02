import assert from "node:assert/strict";
import { before, beforeEach, describe, it, type TestContext } from "node:test";
import readExcelFile from "read-excel-file/node";
import { app } from "../app.ts";
import { getTimeEntries } from "../db/time-entry.ts";
import { logger } from "../logger.ts";
import { passwordWorkGuard } from "../service/login-guard.ts";
import { hashPassword } from "../service/password.ts";
import { sql } from "../db/db.ts";
import {
  initializeTestDatabase,
  insertTestCode,
  insertTestTimeEntry,
  insertTestUser,
  resetTestDatabase,
} from "../test/database.ts";

const testOrigin = "http://localhost";
const password = "correct horse battery staple";
const passwordHash = hashPassword(password, Buffer.alloc(18, 1));

const postForm = async (
  path: string,
  fields: Record<string, string>,
  cookie?: string,
  origin = testOrigin,
): Promise<Response> => {
  const headers = new Headers({
    "content-type": "application/x-www-form-urlencoded",
    origin,
  });
  if (cookie) headers.set("cookie", cookie);
  return app.request(path, {
    method: "POST",
    headers,
    body: new URLSearchParams(fields),
  });
};

// A response can clear the old Domain cookie next to setting the session
// cookie, so the Set-Cookie headers are read one by one.
const getSessionSetCookie = (response: Response): string => {
  const setCookie = response.headers
    .getSetCookie()
    .find((header) => /^tund_sid=[^;]/.test(header));
  assert.ok(setCookie);
  return setCookie;
};

const getClearedSessionCookies = (response: Response): string[] =>
  response.headers
    .getSetCookie()
    .filter((header) => header.startsWith("tund_sid=;"));

const login = async (
  username = "alice",
  loginPassword = password,
): Promise<string> => {
  const response = await postForm("/login", {
    username,
    password: loginPassword,
  });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), "/");
  const cookie = getSessionSetCookie(response).split(";", 1)[0];
  assert.ok(cookie);
  return cookie;
};

const validTimeEntry = {
  _action: "create",
  entryDate: "2026-08-31",
  repeatUntil: "",
  codeID: "10",
  hours: "1.5",
  description: "Planning",
};

const captureInfoLogs = (t: TestContext, event: string) => {
  const output = t.mock.method(logger, "info");
  return () =>
    output.mock.calls.flatMap(({ arguments: [message, fields] }) =>
      message === event ? [fields] : [],
    );
};

const captureOperations = (t: TestContext) =>
  captureInfoLogs(t, "Application operation");

await describe("web application", async () => {
  before(initializeTestDatabase);

  beforeEach(() => {
    resetTestDatabase();
    insertTestUser({ userID: 1, username: "alice", passwordHash });
    insertTestUser({ userID: 2, username: "bob", passwordHash });
    insertTestCode({ codeID: 10, codeText: "PROJECT", label: "Project work" });
  });

  await it("requires an admin session for the management page and every write", async () => {
    const cookie = await login();
    assert.doesNotMatch(
      await (await app.request("/", { headers: { cookie } })).text(),
      /href="\/admin"/,
    );
    assert.equal(
      (await app.request("/admin")).headers.get("location"),
      "/login",
    );
    assert.equal(
      (await app.request("/admin", { headers: { cookie } })).status,
      403,
    );
    for (const resource of ["users", "projects", "codes"]) {
      const path = `/admin/${resource}`;
      assert.equal((await app.request(path)).headers.get("location"), "/login");
      assert.equal(
        (await app.request(path, { headers: { cookie } })).status,
        403,
      );
      assert.equal(
        (await postForm(path, {})).headers.get("location"),
        "/login",
      );
      assert.equal((await postForm(path, {}, cookie)).status, 403);
    }

    sql.run`UPDATE app_user SET is_admin = 1 WHERE user_id = 1`;
    assert.equal(
      (
        await postForm(
          "/admin/projects",
          { name: "Blocked" },
          cookie,
          "https://example.com",
        )
      ).status,
      403,
    );
  });

  await it("creates a regular user with working credentials and rejects duplicate usernames", async (t) => {
    sql.run`UPDATE app_user SET is_admin = 1 WHERE user_id = 1`;
    const cookie = await login();
    const operations = captureOperations(t);
    const fields = {
      username: "charlie",
      password: "initial password",
      startDate: "2026-01-31",
      isAdmin: "true",
    };
    const invalid = await postForm(
      "/admin/users",
      { ...fields, startDate: "2026-02-30" },
      cookie,
    );
    assert.equal(invalid.status, 400);
    assert.doesNotMatch(await invalid.text(), /initial password/);

    const nextYear = new Date();
    nextYear.setFullYear(nextYear.getFullYear() + 2);
    for (const startDate of [
      "0026-01-01",
      "1999-12-31",
      `${String(nextYear.getFullYear())}-01-01`,
    ]) {
      const outOfRange = await postForm(
        "/admin/users",
        { ...fields, startDate },
        cookie,
      );
      assert.equal(outOfRange.status, 400);
      assert.match(
        await outOfRange.text(),
        /id="start-date-error">Aloituspäivän on oltava/,
      );
    }

    const created = await postForm("/admin/users", fields, cookie);
    assert.equal(created.status, 303);
    assert.equal(created.headers.get("location"), "/admin/users?created=1");
    const session = await login(fields.username, fields.password);
    const timeEntry = await app.request("/time-entry?month=2026-02", {
      headers: { cookie: session },
    });
    assert.match(
      await timeEntry.text(),
      /<option value="2026-02" selected="">/,
    );
    assert.equal(
      (await app.request("/admin", { headers: { cookie: session } })).status,
      403,
    );
    const createdUser = sql.get`
      SELECT user_id, start_date FROM app_user WHERE username = 'charlie'
    `;
    assert.equal(createdUser?.start_date, fields.startDate);
    assert.equal(
      (
        await postForm(
          "/admin/users",
          { ...fields, username: "CHARLIE" },
          cookie,
        )
      ).status,
      409,
    );
    assert.deepEqual(
      operations().filter((fields) => fields?.action !== "auth.login"),
      [
        {
          action: "admin.user.create",
          actorUserID: 1,
          requestId: created.headers.get("X-Request-Id"),
          targetUserID: createdUser.user_id,
        },
      ],
    );
  });

  await it("creates billing codes under active projects with uniqueness scoped to the project", async (t) => {
    sql.run`UPDATE app_user SET is_admin = 1 WHERE user_id = 1`;
    const cookie = await login();
    const operations = captureOperations(t);
    assert.equal(
      (await postForm("/admin/projects", { name: "  " }, cookie)).status,
      400,
    );
    const projectResponse = await postForm(
      "/admin/projects",
      { name: "New project" },
      cookie,
    );
    assert.equal(projectResponse.status, 303);
    const project = sql.get`SELECT customer_id, created_by FROM customer WHERE name = 'New project'`;
    assert.equal(typeof project?.customer_id, "number");
    assert.equal(project?.created_by, 1);
    const fields = {
      codeText: "PROJECT",
      label: "",
      projectID: String(project.customer_id),
    };
    const codeResponse = await postForm("/admin/codes", fields, cookie);
    assert.equal(codeResponse.status, 303);
    assert.equal((await postForm("/admin/codes", fields, cookie)).status, 409);
    assert.equal(
      (await postForm("/admin/codes", { ...fields, projectID: "999" }, cookie))
        .status,
      400,
    );
    sql.run`UPDATE customer SET is_active = 0 WHERE customer_id = 10`;
    assert.equal(
      (
        await postForm(
          "/admin/codes",
          { ...fields, codeText: "NEW", projectID: "10" },
          cookie,
        )
      ).status,
      400,
    );
    const code = sql.get`
      SELECT code_id, label, created_by FROM code
      WHERE customer_id = ${fields.projectID} AND code_text = ${fields.codeText}
    `;
    assert.equal(code?.label, "PROJECT");
    assert.equal(code.created_by, 1);
    assert.deepEqual(operations(), [
      {
        action: "admin.project.create",
        actorUserID: 1,
        requestId: projectResponse.headers.get("X-Request-Id"),
        projectID: project.customer_id,
      },
      {
        action: "admin.billing_code.create",
        actorUserID: 1,
        requestId: codeResponse.headers.get("X-Request-Id"),
        projectID: project.customer_id,
        codeID: code.code_id,
      },
    ]);
  });

  await it("distinguishes projects with the same name on management tabs", async () => {
    sql.run`UPDATE app_user SET is_admin = 1 WHERE user_id = 1`;
    sql.run`INSERT INTO customer (customer_id, name, created_by) VALUES (20, 'Customer 10', 1)`;
    sql.run`INSERT INTO customer (customer_id, name, created_by) VALUES (30, 'Customer 10 (#10)', 1)`;
    const cookie = await login();
    const projects = await app.request("/admin/projects", {
      headers: { cookie },
    });
    const projectList = await projects.text();
    assert.match(projectList, /<td>#10 Customer 10<\/td>/);
    assert.match(projectList, /<td>#20 Customer 10<\/td>/);

    const codes = await app.request("/admin/codes", { headers: { cookie } });
    const codeList = await codes.text();
    assert.match(codeList, /<td>#10 Customer 10<\/td>/);
    assert.match(codeList, /<option value="10">#10 Customer 10<\/option>/);
    assert.match(codeList, /<option value="20">#20 Customer 10<\/option>/);
    assert.match(
      codeList,
      /<option value="30">#30 Customer 10 \(#10\)<\/option>/,
    );
  });

  await it("accepts existing projects with nonpositive IDs", async () => {
    sql.run`UPDATE app_user SET is_admin = 1 WHERE user_id = 1`;
    sql.run`INSERT INTO customer (customer_id, name, created_by)
      VALUES (-1, 'Imported project', 1), (0, 'Legacy project', 1)`;
    const cookie = await login();
    for (const projectID of ["-1", "0"]) {
      const response = await postForm(
        "/admin/codes",
        { projectID, codeText: "DEV", label: "" },
        cookie,
      );
      assert.equal(response.status, 303);
      assert.ok(sql.get`
        SELECT 1 FROM code WHERE customer_id = ${Number(projectID)} AND code_text = 'DEV'
      `);
    }
  });

  await it("links admin validation errors to the invalid form control", async () => {
    sql.run`UPDATE app_user SET is_admin = 1 WHERE user_id = 1`;
    const cookie = await login();
    const invalid = await postForm(
      "/admin/codes",
      { projectID: "", codeText: "DEV", label: "" },
      cookie,
    );
    assert.equal(invalid.status, 400);
    const invalidBody = await invalid.text();
    assert.match(
      invalidBody,
      /<select[^>]+id="code-project"[^>]+aria-invalid="true"[^>]+aria-describedby="code-project-error"/,
    );
    assert.match(
      invalidBody,
      /<small id="code-project-error">Valitse aktiivinen projekti\.<\/small>/,
    );
  });

  await it("redirects anonymous users away from protected pages", async () => {
    const timeEntryResponse = await app.request("/time-entry");
    assert.equal(timeEntryResponse.status, 302);
    assert.equal(timeEntryResponse.headers.get("location"), "/login");

    const exportResponse = await app.request("/export?month=2026-08");
    assert.equal(exportResponse.status, 302);
    assert.equal(exportResponse.headers.get("location"), "/login");
  });

  await it("validates login without reflecting the password", async () => {
    const response = await postForm("/login", {
      username: "",
      password: "do-not-render-this",
    });
    const body = await response.text();

    assert.equal(response.status, 400);
    assert.match(body, /Käyttäjätunnus vaaditaan/);
    assert.doesNotMatch(body, /do-not-render-this/);
  });

  await it("logs request paths and generated IDs without query strings", async (t) => {
    const output = t.mock.method(console, "log");
    const debugOutput = t.mock.method(logger, "debug");
    const response = await app.request(
      "/not-a-route?secret=private-query-value",
      { headers: { "x-request-id": "client-supplied-id" } },
    );
    const line = String(output.mock.calls[0]?.arguments[0]);

    assert.equal(response.status, 404);
    assert.equal(output.mock.calls.length, 1);
    assert.equal(debugOutput.mock.calls.length, 1);
    assert.equal(
      debugOutput.mock.calls[0]?.arguments[0],
      "HTTP request started",
    );
    const debugFields = debugOutput.mock.calls[0].arguments[1];
    assert.equal(debugFields?.path, "/not-a-route");
    assert.doesNotMatch(JSON.stringify(debugFields), /private-query-value/);
    assert.match(response.headers.get("X-Request-Id") ?? "", /^[0-9a-f-]{36}$/);
    assert.ok(line.includes(response.headers.get("X-Request-Id") ?? ""));
    assert.match(line, /requestId=["'][0-9a-f-]{36}["']/);
    assert.match(line, /path=["']\/not-a-route["']/);
    assert.match(line, /status=404/);
    assert.match(line, /failureReason=['"]route_not_found['"]/);
    assert.doesNotMatch(line, /client-supplied-id|private-query-value/);
  });

  await it("logs only failed static asset requests", async (t) => {
    const path = "/static/time-entry.js";
    const output = t.mock.method(console, "log");
    const initial = await app.request(path);
    assert.equal(initial.status, 200);
    const lastModified = initial.headers.get("last-modified");
    assert.ok(lastModified);
    await initial.body?.cancel();

    const response = await app.request(path, {
      headers: { "If-Modified-Since": lastModified },
    });

    assert.equal(response.status, 304);
    assert.equal(output.mock.calls.length, 0);

    const missing = await app.request("/static/missing.js");
    assert.equal(missing.status, 404);
    assert.equal(output.mock.calls.length, 1);
    assert.match(
      String(output.mock.calls[0]?.arguments[0]),
      /path=["']\/static\/missing\.js["'].*failureReason=["']route_not_found["']/,
    );

    const page = await app.request("/login");
    assert.equal(page.status, 200);
    assert.equal(output.mock.calls.length, 2);
    assert.match(
      String(output.mock.calls[1]?.arguments[0]),
      /path=["']\/login["'].*status=200/,
    );
  });

  await it("logs successful sign-ins with the verified user ID and without credentials", async (t) => {
    const output = t.mock.method(console, "log");
    const operations = captureOperations(t);
    const rejected = await postForm("/login", {
      username: "alice",
      password: "wrong password",
    });
    const response = await postForm("/login", { username: "alice", password });

    assert.equal(rejected.status, 401);
    assert.equal(response.status, 302);
    assert.deepEqual(operations(), [
      {
        action: "auth.login",
        actorUserID: 1,
        requestId: response.headers.get("X-Request-Id"),
      },
    ]);
    assert.doesNotMatch(
      output.mock.calls.map(({ arguments: [line] }) => String(line)).join("\n"),
      /alice|correct horse battery staple|wrong password|tund_sid/,
    );
  });

  await it("rejects invalid credentials", async () => {
    const response = await postForm("/login", {
      username: "alice",
      password: "wrong password",
    });

    assert.equal(response.status, 401);
    assert.equal(response.headers.get("set-cookie"), null);
    assert.match(
      await response.text(),
      /Virheellinen käyttäjätunnus tai salasana/,
    );
  });

  await it("bounds credential lengths without reflecting oversized values", async () => {
    for (const fields of [
      { username: "x".repeat(257), password },
      { username: "alice", password: "p".repeat(1025) },
    ]) {
      const response = await postForm("/login", fields);
      assert.equal(response.status, 400);
      const html = await response.text();
      assert.doesNotMatch(html, /x{257}|p{1025}/);
      assert.equal(response.headers.get("set-cookie"), null);
    }
  });

  await it("rejects oversized bodies across routes before authentication or parsing", async (t) => {
    const requestLogs = captureInfoLogs(t, "HTTP request");
    const body = `description=${"x".repeat(20 * 1024)}`;
    for (const path of [
      "/login",
      "/time-entry",
      "/logout",
      "/missing",
      "/static/time-entry.js",
    ]) {
      for (const contentLength of [undefined, String(body.length)]) {
        const headers = new Headers({
          origin: testOrigin,
          "content-type": "application/x-www-form-urlencoded",
        });
        if (contentLength) headers.set("content-length", contentLength);
        const response = await app.request(path, {
          method: "POST",
          headers,
          body,
        });
        assert.equal(response.status, 413, path);
        assert.match(
          response.headers.get("X-Request-Id") ?? "",
          /^[0-9a-f-]{36}$/,
          path,
        );
        assert.equal(response.headers.get("set-cookie"), null);
        assert.ok((await response.text()).length < 100);
      }
    }
    assert.deepEqual(
      new Set(requestLogs().map((entry) => entry?.failureReason)),
      new Set(["body_too_large"]),
    );
  });

  await it("rejects oversized authenticated forms without creating time entries", async () => {
    const cookie = await login();
    const response = await postForm(
      "/time-entry",
      {
        ...validTimeEntry,
        description: "x".repeat(20 * 1024),
      },
      cookie,
    );
    assert.equal(response.status, 413);
    assert.deepEqual(
      getTimeEntries({
        userID: 1,
        month: Temporal.PlainYearMonth.from("2026-08"),
      }),
      [],
    );
  });

  await it("logs account throttling separately from password work saturation", async (t) => {
    const requestLogs = captureInfoLogs(t, "HTTP request");
    for (let i = 0; i < 10; i++) {
      const response = await postForm("/login", {
        username: "missing-account",
        password: "wrong password",
      });
      assert.equal(response.status, 401);
    }
    const response = await postForm("/login", {
      username: "MISSING-ACCOUNT",
      password: "wrong password",
    });
    assert.equal(response.status, 429);
    assert.ok(Number(response.headers.get("retry-after")) > 0);
    assert.equal(response.headers.get("set-cookie"), null);

    t.mock.method(passwordWorkGuard, "run", () =>
      Promise.resolve({ limited: true, retryAfter: 1 }),
    );
    const saturated = await postForm("/login", { username: "alice", password });
    assert.equal(saturated.status, 429);
    assert.equal(saturated.headers.get("retry-after"), "1");
    const entries = requestLogs();
    assert.equal(entries[0]?.failureReason, "invalid_credentials");
    assert.deepEqual(
      entries
        .filter((entry) => entry?.status === 429)
        .map((entry) => [
          entry?.requestId,
          entry?.failureReason,
          entry?.actorUserID,
        ]),
      [
        [response.headers.get("X-Request-Id"), "account_rate_limit", undefined],
        [
          saturated.headers.get("X-Request-Id"),
          "password_work_saturated",
          undefined,
        ],
      ],
    );
  });

  await it("distinguishes admin denials, CSRF rejections, and invalid exports", async (t) => {
    const cookie = await login("bob");
    const requestLogs = captureInfoLogs(t, "HTTP request");
    const forbidden = await postForm("/admin/users", {}, cookie);
    const crossOrigin = await postForm(
      "/admin/users",
      {},
      cookie,
      "https://attacker.example",
    );
    const invalidExport = await app.request("/export?month=invalid", {
      headers: { cookie },
    });

    assert.deepEqual(
      requestLogs().map((entry) => [
        entry?.requestId,
        entry?.status,
        entry?.failureReason,
        entry?.actorUserID,
      ]),
      [
        [forbidden.headers.get("X-Request-Id"), 403, "admin_required", 2],
        [crossOrigin.headers.get("X-Request-Id"), 403, "csrf_rejected", 2],
        [
          invalidExport.headers.get("X-Request-Id"),
          400,
          "invalid_export_month",
          2,
        ],
      ],
    );
  });

  await it("correlates unexpected errors with the failed request", async (t) => {
    const cookie = await login();
    const requestLogs = captureInfoLogs(t, "HTTP request");
    const errors = t.mock.method(logger, "error");
    t.mock.method(sql, "get", () => {
      throw new Error("storage unavailable");
    });
    const response = await app.request("/time-entry", { headers: { cookie } });

    assert.equal(response.status, 500);
    assert.equal(await response.text(), "Internal Server Error");
    const requestId = response.headers.get("X-Request-Id");
    assert.deepEqual(errors.mock.calls[0]?.arguments[2], {
      requestId,
      failureReason: "internal_error",
    });
    assert.equal(requestLogs()[0]?.requestId, requestId);
    assert.equal(requestLogs()[0]?.failureReason, "internal_error");
  });

  await it("creates an authenticated session", async () => {
    const loginResponse = await postForm("/login", {
      username: "alice",
      password,
    });
    const setCookie = getSessionSetCookie(loginResponse);
    assert.match(setCookie, /HttpOnly/);
    assert.match(setCookie, /Max-Age=604800/);
    assert.match(setCookie, /SameSite=Lax/);
    // Without Domain the cookie is host-only and not sent to subdomains.
    assert.doesNotMatch(setCookie, /Domain=/);
    assert.match(setCookie, /Path=\//);
    // The test origin is http, where browsers reject Secure cookies.
    assert.doesNotMatch(setCookie, /Secure/);
    const cookie = setCookie.split(";", 1)[0];
    assert.ok(cookie);
    const response = await app.request("/time-entry?month=2026-08", {
      headers: { cookie },
    });

    assert.equal(response.status, 200);
    assert.match(await response.text(), /Tuntikirjaukset/);
  });

  await it("logs out and invalidates the server-side session", async (t) => {
    const cookie = await login();
    const operations = captureOperations(t);
    const logoutResponse = await postForm("/logout", {}, cookie);
    assert.equal(logoutResponse.status, 302);
    assert.equal(logoutResponse.headers.get("location"), "/");
    // Browsers only clear a cookie when Domain and Path match the cookie that
    // was set, so both the host-only cookie and the old Domain cookie are
    // cleared.
    const cleared = getClearedSessionCookies(logoutResponse);
    assert.equal(cleared.length, 2);
    for (const setCookie of cleared) {
      assert.match(setCookie, /Max-Age=0/);
      assert.match(setCookie, /Path=\//);
    }
    assert.ok(cleared.some((header) => !header.includes("Domain=")));
    assert.ok(cleared.some((header) => header.includes("Domain=localhost")));

    const protectedResponse = await app.request("/time-entry", {
      headers: { cookie },
    });
    assert.equal(protectedResponse.status, 302);
    assert.equal(protectedResponse.headers.get("location"), "/login");
    const replay = await postForm("/logout", {}, cookie);
    assert.equal(replay.status, 302);
    assert.deepEqual(operations(), [
      {
        action: "auth.logout",
        actorUserID: 1,
        requestId: logoutResponse.headers.get("X-Request-Id"),
      },
    ]);
  });

  await it("rejects a replayed expired session cookie", async () => {
    const cookie = await login();
    sql.run`UPDATE session SET created_at = ${"2020-01-01T00:00:00.000Z"}`;
    const response = await app.request("/time-entry?month=2026-08", {
      headers: { cookie },
    });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/login");
    assert.equal(getClearedSessionCookies(response).length, 2);
    // Expiration is enforced even though the row has not been cleaned up.
    assert.equal(sql.get`SELECT count(*) AS count FROM session`?.count, 1);
  });

  await it("does not log out on GET or from another origin", async () => {
    const cookie = await login();
    const getResponse = await app.request("/logout", { headers: { cookie } });
    assert.equal(getResponse.status, 404);

    const crossOriginResponse = await postForm(
      "/logout",
      {},
      cookie,
      "https://attacker.example",
    );
    assert.equal(crossOriginResponse.status, 403);

    const protectedResponse = await app.request("/time-entry", {
      headers: { cookie },
    });
    assert.equal(protectedResponse.status, 200);
  });

  await it("clears the old Domain cookie when logging in", async () => {
    const response = await postForm("/login", { username: "alice", password });
    const cleared = getClearedSessionCookies(response);
    assert.equal(cleared.length, 1);
    assert.match(cleared[0] ?? "", /Domain=localhost/);
    assert.match(cleared[0] ?? "", /Max-Age=0/);
  });

  await it("rejects form submissions from another origin", async () => {
    const response = await postForm(
      "/login",
      { username: "alice", password },
      undefined,
      "https://attacker.example",
    );
    assert.equal(response.status, 403);
  });

  await it("creates and deletes a time entry and preserves the selected month", async (t) => {
    const cookie = await login();
    const operations = captureOperations(t);
    const response = await postForm(
      "/time-entry?month=2026-08",
      validTimeEntry,
      cookie,
    );

    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/time-entry?month=2026-08");
    const entries = getTimeEntries({
      userID: 1,
      month: Temporal.PlainYearMonth.from("2026-08"),
    });
    assert.equal(entries.length, 1);
    assert.equal(entries[0]?.minutes, 90);
    assert.equal(entries[0].description, "Planning");

    const { timeEntryID } = entries[0];
    const deleted = await postForm(
      "/time-entry?month=2026-08",
      { _action: "delete", timeEntryID: String(timeEntryID) },
      cookie,
    );
    assert.equal(deleted.status, 302);
    assert.deepEqual(
      getTimeEntries({
        userID: 1,
        month: Temporal.PlainYearMonth.from("2026-08"),
      }),
      [],
    );
    assert.deepEqual(operations(), [
      {
        action: "time_entry.add",
        actorUserID: 1,
        requestId: response.headers.get("X-Request-Id"),
        timeEntryID,
      },
      {
        action: "time_entry.delete",
        actorUserID: 1,
        requestId: deleted.headers.get("X-Request-Id"),
        timeEntryID,
      },
    ]);
  });

  await it("repeats entries on weekdays without replacing existing entries", async (t) => {
    insertTestTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: "2026-09-01",
      minutes: 30,
      description: validTimeEntry.description,
    });
    const cookie = await login();
    const operations = captureOperations(t);
    const fields = {
      ...validTimeEntry,
      entryDate: "2026-08-31",
      repeatUntil: "2026-09-06",
      hours: "1",
    };
    const path = "/time-entry?month=2026-09";
    const response = await postForm(path, fields, cookie);

    assert.equal(response.status, 302);
    assert.deepEqual(
      getTimeEntries({
        userID: 1,
        month: Temporal.PlainYearMonth.from("2026-09"),
      }).map((entry) => [entry.entryDate.toString(), entry.minutes]),
      [
        ["2026-09-04", 60],
        ["2026-09-03", 60],
        ["2026-09-02", 60],
        ["2026-09-01", 30],
      ],
    );
    assert.equal((await postForm(path, fields, cookie)).status, 302);
    assert.deepEqual(operations(), [
      {
        action: "time_entry.repeat",
        actorUserID: 1,
        requestId: response.headers.get("X-Request-Id"),
        entryDate: fields.entryDate,
        repeatUntil: fields.repeatUntil,
        codeID: 10,
        insertedCount: 4,
      },
    ]);
  });

  await it("returns field errors for invalid time-entry input", async (t) => {
    const cases = [
      {
        name: "hours below the minimum",
        fields: { ...validTimeEntry, hours: "0" },
        message: "Vähintään 0.1 tuntia",
      },
      {
        name: "an end date before the start",
        fields: {
          ...validTimeEntry,
          entryDate: "2026-09-02",
          repeatUntil: "2026-09-01",
        },
        message: "Päättymispäivä ei voi olla aloituspäivää aikaisempi",
      },
      {
        name: "a weekend-only range",
        fields: {
          ...validTimeEntry,
          entryDate: "2026-09-05",
          repeatUntil: "2026-09-06",
        },
        message: "Aikavälillä ei ole arkipäiviä",
      },
      {
        name: "a range longer than 366 days",
        fields: {
          ...validTimeEntry,
          entryDate: "2026-01-01",
          repeatUntil: "2027-01-03",
        },
        message: "Aikaväli voi olla enintään 366 päivää",
      },
    ];

    for (const testCase of cases) {
      await t.test(testCase.name, async () => {
        const cookie = await login();
        const response = await postForm("/time-entry", testCase.fields, cookie);
        assert.equal(response.status, 400);
        assert.match(await response.text(), new RegExp(testCase.message));
      });
    }
    assert.deepEqual(
      getTimeEntries({
        userID: 1,
        month: Temporal.PlainYearMonth.from("2026-09"),
      }),
      [],
    );
  });

  await it("re-renders submitted values with field errors", async () => {
    // Sorts before PROJECT, so it would be shown if the selection were lost.
    insertTestCode({ codeID: 11, codeText: "ADMIN", label: "Admin" });
    const cookie = await login();
    const response = await postForm(
      "/time-entry?month=2026-08",
      { ...validTimeEntry, hours: "0", description: '"><b>Planning</b>' },
      cookie,
    );
    const body = await response.text();

    assert.equal(response.status, 400);
    assert.match(body, /id="entry-date" name="entryDate" value="2026-08-31"/);
    assert.match(
      body,
      /name="description" value="&quot;&gt;&lt;b&gt;Planning&lt;\/b&gt;"/,
    );
    assert.match(
      body,
      /id="hours" name="hours" value="0"[^>]*aria-invalid="true" aria-describedby="hours-error"/,
    );
    assert.match(
      body,
      /<small id="hours-error">Vähintään 0.1 tuntia.<\/small>/,
    );
    assert.match(
      body,
      /<option value="11">#11 Customer 11: ADMIN \(Admin\)<\/option>/,
    );
    assert.match(
      body,
      /<option value="10" selected="">#10 Customer 10: PROJECT \(Project work\)<\/option>/,
    );
    assert.match(body, /<script type="module" src="\/static\/time-entry\.js">/);
  });

  await it("rejects a missing or unknown billing code before writing entries", async () => {
    const cookie = await login();
    for (const codeID of ["", "999"]) {
      const response = await postForm(
        "/time-entry?month=2026-08",
        { ...validTimeEntry, codeID },
        cookie,
      );
      assert.equal(response.status, 400);
      assert.match(
        await response.text(),
        /<small id="code-id-error">Valitse tuntikoodi\.<\/small>/,
      );
    }
    assert.deepEqual(
      getTimeEntries({
        userID: 1,
        month: Temporal.PlainYearMonth.from("2026-08"),
      }),
      [],
    );
  });

  await it("does not delete another user's entry", async (t) => {
    insertTestTimeEntry({
      timeEntryID: 100,
      userID: 2,
      codeID: 10,
      entryDate: "2026-08-31",
      minutes: 60,
    });
    const cookie = await login();
    const operations = captureOperations(t);
    const response = await postForm(
      "/time-entry?month=2026-08",
      { _action: "delete", timeEntryID: "100" },
      cookie,
    );

    assert.equal(response.status, 302);
    assert.equal(
      getTimeEntries({
        userID: 2,
        month: Temporal.PlainYearMonth.from("2026-08"),
      }).length,
      1,
    );
    assert.deepEqual(operations(), []);
  });

  await it("renders totals, calendar status and an export link for the selected month", async () => {
    insertTestTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: "2026-08-31",
      minutes: 450,
    });
    const cookie = await login();
    const response = await app.request("/time-entry?month=2026-08", {
      headers: { cookie },
    });
    const body = await response.text();

    assert.equal(response.status, 200);
    assert.match(body, /7,5 t/);
    assert.match(body, /cal-day cal-full">31</);
    assert.match(body, /href="\/export\?month=2026-08"/);
  });

  await it("bounds calendars across year boundaries and invalid months", async () => {
    const cookie = await login();
    for (const month of [
      "2026-12",
      "2027-01",
      "2024-02",
      "2026-03",
      "2026-00",
      "2026-13",
      "2026-99",
      "not-a-month",
    ]) {
      const response = await app.request(`/time-entry?month=${month}`, {
        headers: { cookie },
      });
      assert.equal(response.status, 200, month);
      const html = await response.text();
      const cells = [...html.matchAll(/class="cal-day[^"]*"/g)];
      assert.ok(cells.length >= 28 && cells.length <= 42, month);
      assert.equal(cells.length % 7, 0, month);
      assert.doesNotMatch(html, /NaN/);
      if (month === "2026-12") {
        assert.equal(cells.length, 35);
        assert.match(html, /cal-day cal-fade">30</);
        assert.match(html, /cal-day ">31</);
        assert.match(html, /cal-day cal-fade">3</);
      }
    }
  });

  await it("keeps identical billing codes from same-named projects separate in the page and export", async (t) => {
    insertTestCode({ codeID: 11, codeText: "PROJECT", label: "" });
    sql.run`UPDATE customer SET name = 'Customer 10' WHERE customer_id = 11`;
    sql.run`UPDATE code SET label = NULL WHERE code_id = 10`;
    insertTestTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: "2026-08-31",
      minutes: 90,
      description: "Sprint review",
    });
    insertTestTimeEntry({
      userID: 1,
      codeID: 11,
      entryDate: "2026-08-03",
      minutes: 60,
    });
    insertTestTimeEntry({
      userID: 1,
      codeID: 11,
      entryDate: "2026-08-04",
      minutes: 120,
    });
    insertTestTimeEntry({
      userID: 2,
      codeID: 10,
      entryDate: "2026-08-30",
      minutes: 240,
    });
    const cookie = await login();
    const page = await app.request("/time-entry?month=2026-08", {
      headers: { cookie },
    });
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /<option value="10">#10 Customer 10: PROJECT<\/option>/);
    assert.match(html, /<option value="11">#11 Customer 10: PROJECT<\/option>/);
    assert.match(html, /<td>#10 Customer 10: PROJECT<\/td><td>1,5 t<\/td>/);
    assert.match(html, /<td>#11 Customer 10: PROJECT<\/td><td>3 t<\/td>/);
    assert.match(
      html,
      /<td>#10 Customer 10: PROJECT<\/td><td>1,5<\/td><td>Sprint review<\/td>/,
    );
    assert.match(html, /<td>#11 Customer 10: PROJECT<\/td><td>2<\/td>/);

    const operations = captureOperations(t);
    const response = await app.request(
      "/export?month=2026-08&secret=private-query-value",
      { headers: { cookie } },
    );

    assert.equal(response.status, 200);
    assert.equal(
      response.headers.get("content-type"),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    assert.equal(
      response.headers.get("content-disposition"),
      'attachment; filename="tunnit-2026-08.xlsx"',
    );

    const sheets = await readExcelFile(
      Buffer.from(await response.arrayBuffer()),
    );
    assert.deepEqual(sheets, [
      {
        sheet: "Tunnit",
        data: [
          [
            "Päivämäärä",
            "Tunnit",
            "Tuntikoodi",
            "Kuvaus",
            "Projekti",
            "Projektin tunniste",
          ],
          ["03.08.2026", 1, "PROJECT", null, "Customer 10", "11"],
          ["04.08.2026", 2, "PROJECT", null, "Customer 10", "11"],
          ["31.08.2026", 1.5, "PROJECT", "Sprint review", "Customer 10", "10"],
        ],
      },
    ]);
    assert.deepEqual(operations(), [
      {
        action: "time_entry.export",
        actorUserID: 1,
        requestId: response.headers.get("X-Request-Id"),
        month: "2026-08",
      },
    ]);
  });

  await it("requires a month for exports", async () => {
    const cookie = await login();
    const response = await app.request("/export", { headers: { cookie } });
    assert.equal(response.status, 400);
    assert.equal(await response.text(), "Month query parameter is required");
  });

  await it("rejects export months that are not YYYY-MM", async () => {
    const cookie = await login();
    for (const month of ["2026-13", "2026-8", '2026-08"x', "../2026-08"]) {
      const response = await app.request(
        `/export?${new URLSearchParams({ month }).toString()}`,
        { headers: { cookie } },
      );
      assert.equal(response.status, 400, month);
      assert.equal(response.headers.get("content-disposition"), null);
      assert.equal(
        await response.text(),
        "Month query parameter must be in YYYY-MM format",
      );
    }
  });
});
