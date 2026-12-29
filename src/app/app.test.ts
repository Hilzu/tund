import assert from "node:assert/strict";
import { before, beforeEach, describe, it } from "node:test";
import readExcelFile from "read-excel-file/node";
import { app } from "../app.ts";
import { getTimeEntries } from "../db/time-entry.ts";
import { logger } from "../logger.ts";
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

  await it("creates a regular user with working credentials and rejects duplicate usernames", async () => {
    sql.run`UPDATE app_user SET is_admin = 1 WHERE user_id = 1`;
    const cookie = await login();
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
    assert.equal(
      sql.get`SELECT start_date FROM app_user WHERE username = 'charlie'`
        ?.start_date,
      fields.startDate,
    );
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
  });

  await it("creates billing codes under active projects with uniqueness scoped to the project", async () => {
    sql.run`UPDATE app_user SET is_admin = 1 WHERE user_id = 1`;
    const cookie = await login();
    assert.equal(
      (await postForm("/admin/projects", { name: "  " }, cookie)).status,
      400,
    );
    assert.equal(
      (await postForm("/admin/projects", { name: "New project" }, cookie))
        .status,
      303,
    );
    const project = sql.get`SELECT customer_id, created_by FROM customer WHERE name = 'New project'`;
    assert.equal(typeof project?.customer_id, "number");
    assert.equal(project?.created_by, 1);
    const fields = {
      codeText: "PROJECT",
      label: "",
      projectID: String(project.customer_id),
    };
    assert.equal((await postForm("/admin/codes", fields, cookie)).status, 303);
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
      SELECT label, created_by FROM code
      WHERE customer_id = ${fields.projectID} AND code_text = ${fields.codeText}
    `;
    assert.equal(code?.label, "PROJECT");
    assert.equal(code.created_by, 1);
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

  await it("logs requests with a generated ID and without the raw URL", async (t) => {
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
    assert.match(response.headers.get("X-Request-Id") ?? "", /^[0-9a-f-]{36}$/);
    assert.ok(line.includes(response.headers.get("X-Request-Id") ?? ""));
    assert.match(line, /requestId=["'][0-9a-f-]{36}["']/);
    assert.match(line, /status=404/);
    assert.doesNotMatch(
      line,
      /client-supplied-id|not-a-route|private-query-value/,
    );
  });

  await it("does not log usernames after successful credential checks", async (t) => {
    const output = t.mock.method(console, "log");
    const response = await postForm("/login", { username: "alice", password });

    assert.equal(response.status, 302);
    assert.equal(output.mock.calls.length, 1);
    assert.doesNotMatch(String(output.mock.calls[0]?.arguments[0]), /alice/);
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

  await it("rejects oversized bodies across routes before authentication or parsing", async () => {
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
    assert.deepEqual(getTimeEntries({ userID: 1, month: "2026-08" }), []);
  });

  await it("throttles repeated login failures across username casing", async () => {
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

  await it("logs out and invalidates the server-side session", async () => {
    const cookie = await login();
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

  await it("creates a time entry and preserves the selected month", async () => {
    const cookie = await login();
    const response = await postForm(
      "/time-entry?month=2026-08",
      validTimeEntry,
      cookie,
    );

    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), "/time-entry?month=2026-08");
    const entries = getTimeEntries({ userID: 1, month: "2026-08" });
    assert.equal(entries.length, 1);
    assert.equal(entries[0]?.minutes, 90);
    assert.equal(entries[0].description, "Planning");
  });

  await it("repeats entries on weekdays without replacing existing entries", async () => {
    insertTestTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: "2026-09-01",
      minutes: 30,
      description: validTimeEntry.description,
    });
    const cookie = await login();
    const response = await postForm(
      "/time-entry?month=2026-09",
      {
        ...validTimeEntry,
        entryDate: "2026-08-31",
        repeatUntil: "2026-09-06",
        hours: "1",
      },
      cookie,
    );

    assert.equal(response.status, 302);
    assert.deepEqual(
      getTimeEntries({ userID: 1, month: "2026-09" }).map((entry) => [
        entry.entryDate,
        entry.minutes,
      ]),
      [
        ["2026-09-04", 60],
        ["2026-09-03", 60],
        ["2026-09-02", 60],
        ["2026-09-01", 30],
      ],
    );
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
    assert.deepEqual(getTimeEntries({ userID: 1, month: "2026-09" }), []);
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
    assert.deepEqual(getTimeEntries({ userID: 1, month: "2026-08" }), []);
  });

  await it("does not delete another user's entry", async () => {
    insertTestTimeEntry({
      timeEntryID: 100,
      userID: 2,
      codeID: 10,
      entryDate: "2026-08-31",
      minutes: 60,
    });
    const cookie = await login();
    const response = await postForm(
      "/time-entry?month=2026-08",
      { _action: "delete", timeEntryID: "100" },
      cookie,
    );

    assert.equal(response.status, 302);
    assert.equal(getTimeEntries({ userID: 2, month: "2026-08" }).length, 1);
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

  await it("keeps identical billing codes from same-named projects separate in the page and export", async () => {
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

    const response = await app.request("/export?month=2026-08", {
      headers: { cookie },
    });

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
