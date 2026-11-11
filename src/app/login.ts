import * as z from "zod";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { HttpBindings } from "@hono/node-server";
import { validateUserCredentials } from "../db/user.ts";
import { LoginPage } from "../views/login.tsx";
import { createSession } from "../middleware/session-middleware.ts";
import { createLoginGuard } from "../service/login-guard.ts";
import { formValue } from "./form.ts";

export const loginApp = new Hono<{ Bindings?: Partial<HttpBindings> }>();
const loginGuard = createLoginGuard();

loginApp.use(bodyLimit({ maxSize: 16 * 1024 }));

loginApp.get("/", (c) => {
  return c.html(LoginPage({}));
});

const Login = z.object({
  username: z.string().min(1, "Käyttäjätunnus vaaditaan").max(256),
  password: z.string().min(1, "Salasana vaaditaan").max(1024),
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
        username: formValue(body.username)?.slice(0, 256),
      }),
    );
  }

  const loginBody = result.data;
  // Forwarded headers are client-controlled unless a trusted proxy strips
  // them. Use the actual peer; proxy deployments share this client budget.
  const client = c.env?.incoming?.socket.remoteAddress ?? "unknown";
  const attempt = await loginGuard.run(loginBody.username, client, () =>
    validateUserCredentials(loginBody.username, loginBody.password),
  );
  if (attempt.limited) {
    c.header("Retry-After", String(attempt.retryAfter));
    c.status(429);
    return c.html(
      LoginPage({
        errors: ["Liian monta kirjautumisyritystä. Yritä myöhemmin uudelleen."],
        username: loginBody.username,
      }),
    );
  }
  const user = attempt.value;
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
