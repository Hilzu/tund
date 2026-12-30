import * as z from "zod";
import { Hono, type Context } from "hono";
import { MemoryStore, rateLimiter } from "hono-rate-limiter";
import { validateUserCredentials } from "../db/user.ts";
import { LoginPage } from "../views/login.tsx";
import { createSession } from "../middleware/session-middleware.ts";
import { passwordWorkGuard } from "../service/login-guard.ts";
import { formValue } from "./form.ts";
import { logOperation } from "./operation-log.ts";

const Login = z.object({
  username: z.string().min(1, "Käyttäjätunnus vaaditaan").max(256),
  password: z.string().min(1, "Salasana vaaditaan").max(1024),
});

interface LoginEnv {
  Variables: { login: z.infer<typeof Login> };
}

export const loginApp = new Hono<LoginEnv>();
const accounts = new MemoryStore<LoginEnv>();
// Match SQLite's ASCII-only NOCASE collation for usernames.
const accountKey = (username: string) =>
  username.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
const tooManyAttempts = (
  c: Context<LoginEnv>,
  reason:
    "account_rate_limit" | "global_rate_limit" | "password_work_saturated",
) => {
  c.set("failureReason", reason);
  return c.html(
    LoginPage({
      errors: ["Liian monta kirjautumisyritystä. Yritä myöhemmin uudelleen."],
      username: c.get("login").username,
    }),
    429,
  );
};
const rateLimitOptions = (
  reason: "account_rate_limit" | "global_rate_limit",
) => ({
  windowMs: 15 * 60 * 1000,
  handler: (c: Context<LoginEnv>) => tooManyAttempts(c, reason),
});

loginApp.get("/", (c) => {
  return c.html(LoginPage({}));
});

loginApp.post(
  "/",
  async (c, next) => {
    const body = await c.req.parseBody();
    const result = Login.safeParse(body);
    if (!result.success) {
      c.set("failureReason", "invalid_login_form");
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
    return next();
  },
  // A single global key bounds how many account keys can be created within a
  // window, including attempts with invented usernames.
  rateLimiter<LoginEnv>({
    ...rateLimitOptions("global_rate_limit"),
    limit: 10_000,
    keyGenerator: () => "login",
  }),
  rateLimiter<LoginEnv>({
    ...rateLimitOptions("account_rate_limit"),
    limit: 10,
    store: accounts,
    keyGenerator: (c) => accountKey(c.get("login").username),
  }),
  async (c) => {
    const loginBody = c.get("login");
    const attempt = await passwordWorkGuard.run(() =>
      validateUserCredentials(loginBody.username, loginBody.password),
    );
    if (attempt.limited) {
      c.header("Retry-After", String(attempt.retryAfter));
      return tooManyAttempts(c, "password_work_saturated");
    }
    const user = attempt.value;
    if (!user) {
      c.set("failureReason", "invalid_credentials");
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
    logOperation(c, "auth.login", user.userID);
    return c.redirect("/");
  },
);
