import * as z from "zod";
import { Hono } from "hono";
import { validateUserCredentials } from "../db/user.ts";
import { renderView } from "../view-engine.ts";
import { createSession } from "../middleware/session-middleware.ts";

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
      fieldValues: { username: body.username },
    });
  }

  const loginBody = result.data;
  const user = validateUserCredentials(loginBody.username, loginBody.password);
  if (!user) {
    c.status(401);
    return renderView(c, "login", {
      errors: ["Virheellinen käyttäjätunnus tai salasana"],
      fieldValues: { username: loginBody.username },
    });
  }

  await createSession(c, user.userID);
  return c.redirect("/");
});
