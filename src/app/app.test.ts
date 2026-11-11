import assert from "node:assert/strict";
import { before, beforeEach, describe, it } from "node:test";
import readExcelFile from "read-excel-file/node";
import { app } from "../app.ts";
import { getTimeEntries } from "../db/time-entry.ts";
import { hashPassword } from "../service/password.ts";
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
    assert.match(body, /<option value="11">Admin<\/option>/);
    assert.match(body, /<option value="10" selected="">Project work<\/option>/);
    assert.match(body, /<script type="module" src="\/static\/time-entry\.js">/);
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

  await it("renders monthly totals and calendar status", async () => {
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
  });

  await it("exports only the authenticated user's entries", async () => {
    insertTestTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: "2026-08-31",
      minutes: 90,
      description: "Sprint review",
    });
    insertTestTimeEntry({
      userID: 1,
      codeID: 10,
      entryDate: "2026-08-03",
      minutes: 60,
    });
    insertTestTimeEntry({
      userID: 2,
      codeID: 10,
      entryDate: "2026-08-30",
      minutes: 240,
    });
    const cookie = await login();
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
          ["Päivämäärä", "Tunnit", "Tuntikoodi", "Kuvaus"],
          ["03.08.2026", 1, "PROJECT", null],
          ["31.08.2026", 1.5, "PROJECT", "Sprint review"],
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
