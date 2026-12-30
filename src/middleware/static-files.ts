import { serveStatic } from "@hono/node-server/serve-static";
import type { MiddlewareHandler } from "hono";

const cacheControl = "no-cache";

/**
 * Serves files from `root`. The files keep the same URLs across deploys, so
 * `Cache-Control: no-cache` makes browsers check with the server before
 * reusing a cached copy instead of guessing how long it stays fresh.
 *
 * `serveStatic` sets `Last-Modified` but always sends the whole file, so a
 * request whose `If-Modified-Since` matches it gets 304 Not Modified here.
 * The dates must match exactly: after a rollback a file can be older than the
 * copy the browser has.
 */
export const staticFiles = (root: string): MiddlewareHandler => {
  const serve = serveStatic({
    root,
    onFound: (_path, c) => {
      c.set("servedStaticFile", true);
    },
  });
  return async function staticFiles(c, next) {
    const res = await serve(c, next);
    // When no file matches, `serve` returns whatever the rest of the app did.
    if (!(res instanceof Response)) return;

    res.headers.set("Cache-Control", cacheControl);
    const lastModified = res.headers.get("Last-Modified");
    if (
      res.status !== 200 ||
      !lastModified ||
      c.req.header("If-Modified-Since") !== lastModified
    ) {
      return res;
    }

    await res.body?.cancel();
    return new Response(null, {
      status: 304,
      headers: { "Cache-Control": cacheControl, "Last-Modified": lastModified },
    });
  };
};
