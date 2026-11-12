import * as z from "zod";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { HttpBindings } from "@hono/node-server";
import { MemoryStore, rateLimiter } from "hono-rate-limiter";
import { validateUserCredentials } from "../db/user.ts";
import { LoginPage } from "../views/login.tsx";
import { createSession } from "../middleware/session-middleware.ts";
import { createLoginGuard } from "../service/login-guard.ts";
import { formValue } from "./form.ts";

const Login = z.object({
  username: z.string().min(1, "Käyttäjätunnus vaaditaan").max(256),
  password: z.string().min(1, "Salasana vaaditaan").max(1024),
});

interface LoginEnv {
  Bindings?: Partial<HttpBindings>;
  Variables: { login: z.infer<typeof Login> };
}

export const loginApp = new Hono<LoginEnv>();
const loginGuard = createLoginGuard();
const accounts = new MemoryStore<LoginEnv>();
// Match SQLite's ASCII-only NOCASE collation for usernames.
const accountKey = (username: string) =>
  username.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
const tooManyAttempts = (c: Context<LoginEnv>) =>
  c.html(
    LoginPage({
      errors: ["Liian monta kirjautumisyritystä. Yritä myöhemmin uudelleen."],
      username: c.get("login").username,
    }),
    429,
  );
const rateLimitOptions = { windowMs: 15 * 60 * 1000, handler: tooManyAttempts };

loginApp.use(bodyLimit({ maxSize: 16 * 1024 }));

loginApp.get("/", (c) => {
  return c.html(LoginPage({}));
});

loginApp.post(
  "/",
  async (c, next) => {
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
    c.set("login", result.data);
    await next();
  },
  // A single global key bounds how many client/account keys can be created
  // within a window, including attempts with invented usernames or addresses.
  rateLimiter<LoginEnv>({
    ...rateLimitOptions,
    limit: 10_000,
    keyGenerator: () => "login",
  }),
  rateLimiter<LoginEnv>({
    ...rateLimitOptions,
    limit: 60,
    // Use the actual peer, never client-controlled forwarded headers.
    // Users behind the same reverse proxy share this client budget.
    keyGenerator: (c) => c.env?.incoming?.socket.remoteAddress ?? "unknown",
  }),
  rateLimiter<LoginEnv>({
    ...rateLimitOptions,
    limit: 10,
    store: accounts,
    keyGenerator: (c) => accountKey(c.get("login").username),
  }),
  async (c) => {
    const loginBody = c.get("login");
    const attempt = await loginGuard.run(() =>
      validateUserCredentials(loginBody.username, loginBody.password),
    );
    if (attempt.limited) {
      c.header("Retry-After", String(attempt.retryAfter));
      return tooManyAttempts(c);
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

    accounts.resetKey(accountKey(loginBody.username));
    await createSession(c, user.userID);
    return c.redirect("/");
  },
);
