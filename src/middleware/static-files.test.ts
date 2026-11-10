import assert from "node:assert/strict";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, it } from "node:test";
import { Hono } from "hono";
import { staticFiles } from "./static-files.ts";

await describe("static files", async () => {
  const root = mkdtempSync(join(tmpdir(), "tund-static-"));
  const file = join(root, "styles.css");
  writeFileSync(file, "body { color: red; }");
  utimesSync(
    file,
    new Date("2026-11-01T10:00:00Z"),
    new Date("2026-11-01T10:00:00Z"),
  );
  after(() => {
    rmSync(root, { recursive: true });
  });

  const app = new Hono();
  app.use("/*", staticFiles(root));
  app.get("/page", (c) => c.text("page"));

  const lastModified = "Sun, 01 Nov 2026 10:00:00 GMT";

  await it("tells browsers to revalidate before reusing a file", async () => {
    const response = await app.request("/styles.css");

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "no-cache");
    assert.equal(response.headers.get("last-modified"), lastModified);
    assert.equal(await response.text(), "body { color: red; }");
  });

  await it("answers an unchanged file with 304 Not Modified", async () => {
    const response = await app.request("/styles.css", {
      headers: { "if-modified-since": lastModified },
    });

    assert.equal(response.status, 304);
    assert.equal(response.headers.get("cache-control"), "no-cache");
    assert.equal(response.headers.get("last-modified"), lastModified);
    assert.equal(await response.text(), "");
  });

  await it("sends the file when its date differs from the cached copy", async (t) => {
    for (const ifModifiedSince of [
      "Sat, 31 Oct 2026 10:00:00 GMT",
      // The deployed file can be older than the cached copy after a rollback.
      "Mon, 02 Nov 2026 10:00:00 GMT",
    ]) {
      await t.test(ifModifiedSince, async () => {
        const response = await app.request("/styles.css", {
          headers: { "if-modified-since": ifModifiedSince },
        });

        assert.equal(response.status, 200);
        assert.equal(await response.text(), "body { color: red; }");
      });
    }
  });

  await it("leaves other routes alone", async () => {
    const page = await app.request("/page");
    assert.equal(page.status, 200);
    assert.equal(page.headers.get("cache-control"), null);
    assert.equal(await page.text(), "page");

    const missing = await app.request("/missing.css");
    assert.equal(missing.status, 404);
    assert.equal(missing.headers.get("cache-control"), null);
  });
});
