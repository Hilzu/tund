import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Hono } from "hono";
import { setCookie } from "hono/cookie";
import { getSessionCookieOptions } from "./session-middleware.ts";

const getSetCookie = async (origin: string): Promise<string> => {
  const app = new Hono();
  app.get("/", (c) => {
    setCookie(c, "tund_sid", "value", getSessionCookieOptions(new URL(origin)));
    return c.text("ok");
  });
  const response = await app.request("/");
  const header = response.headers.get("set-cookie");
  assert.ok(header);
  return header;
};

await describe("session cookie options", async () => {
  await it("marks the cookie Secure for an https origin", async () => {
    const header = await getSetCookie("https://tund.example.com");

    assert.match(header, /; Secure(;|$)/);
    assert.match(header, /; Domain=tund\.example\.com(;|$)/);
    assert.match(header, /; Path=\/(;|$)/);
  });

  await it("leaves Secure out for an http origin", async () => {
    const header = await getSetCookie("http://localhost:3000");

    assert.doesNotMatch(header, /Secure/);
    assert.match(header, /; Domain=localhost(;|$)/);
    assert.match(header, /; Path=\/(;|$)/);
  });
});
