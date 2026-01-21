import { randomUUID } from "node:crypto";
import * as z from "zod";
import { Hono } from "hono";
import { setSignedCookie } from "hono/cookie";
import { validateUserCredentials } from "../db/user.ts";
import { renderView } from "../view-engine.ts";
import { upsertSession } from "../db/session.ts";
import { cookieSecret, origin } from "../config.ts";

export const loginApp = new Hono();

loginApp.get("/", (c) => {
  return renderView(c, "login");
});

const Login = z.object({
  username: z.string().min(1, "Käyttäjätunnus vaaditaan"),
  password: z.string().min(1, "Salasana vaaditaan"),
});

loginApp.post("/", async (c) => {
  const body = await c.req.parseBody();
  const result = Login.safeParse(body);
  if (!result.success) {
    const error = z.treeifyError(result.error);
    c.status(400);
    return renderView(c, "login", {
      errors: error.errors,
      fieldErrors: error.properties,
      fieldValues: body,
    });
  }

  const loginBody = result.data;
  const user = validateUserCredentials(loginBody.username, loginBody.password);
  if (!user) {
    c.status(401);
    return renderView(c, "login", {
      errors: ["Invalid username or password"],
      fieldValues: { username: loginBody.username },
    });
  }

  const sessionID = randomUUID();
  upsertSession({ sessionID, userID: user.userID });
  await setSignedCookie(c, "tund_sid", sessionID, cookieSecret, {
    httpOnly: true,
    maxAge: 60 * 60 * 24 * 7,
    sameSite: "lax",
    secure: origin.protocol === "https",
    domain: origin.hostname,
    path: "/",
  });
  return c.redirect("/");
});
