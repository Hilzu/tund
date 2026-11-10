import * as z from "zod";
import { Hono } from "hono";
import { validateUserCredentials } from "../db/user.ts";
import { LoginPage } from "../views/login.tsx";
import { createSession } from "../middleware/session-middleware.ts";
import { formValue } from "./form.ts";

export const loginApp = new Hono();

loginApp.get("/", (c) => {
  return c.html(LoginPage({}));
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
    return c.html(
      LoginPage({
        errors: error.errors,
        fieldErrors: error.properties,
        username: formValue(body.username),
      }),
    );
  }

  const loginBody = result.data;
  const user = validateUserCredentials(loginBody.username, loginBody.password);
  if (!user) {
    c.status(401);
    return c.html(
      LoginPage({
        errors: ["Virheellinen käyttäjätunnus tai salasana"],
        username: loginBody.username,
      }),
    );
  }

  await createSession(c, user.userID);
  return c.redirect("/");
});
