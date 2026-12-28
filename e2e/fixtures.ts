import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { test as base, expect, type Page } from "@playwright/test";
import { hashPassword } from "../src/service/password.ts";
import { e2eUserStartDate } from "../src/test/e2e-data.ts";
import { e2eEnv } from "./env.ts";

export { expect };

export interface TestUser {
  username: string;
  password: string;
}

const password = "e2e-password";
const passwordHash = hashPassword(password);

// Each test gets its own user, so tests can run in parallel against the one
// server without seeing each other's time entries.
const insertUser = (isAdmin = false): TestUser => {
  const username = `e2e-${randomUUID()}`;
  const db = new DatabaseSync(e2eEnv.databaseFile);
  try {
    db.exec("PRAGMA busy_timeout = 5000");
    db.prepare(
      "INSERT INTO app_user (username, password_hash, start_date, is_admin) VALUES (?, ?, ?, ?)",
    ).run(username, passwordHash, e2eUserStartDate, Number(isAdmin));
  } finally {
    db.close();
  }
  return { username, password };
};

export const logIn = async (page: Page, user: TestUser): Promise<void> => {
  await page.goto("/login");
  await page.getByLabel("Käyttäjätunnus").fill(user.username);
  await page.getByLabel("Salasana").fill(user.password);
  await page.getByRole("button", { name: "Kirjaudu sisään" }).click();
  await expect(
    page.getByText(`Tervetuloa takaisin, ${user.username}!`),
  ).toBeVisible();
};

export const test = base.extend<{
  /** A new user who has not logged in. */
  user: TestUser;
  /** A new user who is logged in on `page`. */
  loggedInUser: TestUser;
  loggedInAdmin: TestUser;
}>({
  // Playwright reads fixture dependencies from the destructuring pattern.
  // eslint-disable-next-line no-empty-pattern
  user: async ({}, use) => {
    await use(insertUser());
  },
  loggedInUser: async ({ page, user }, use) => {
    await logIn(page, user);
    await use(user);
  },
  loggedInAdmin: async ({ page }, use) => {
    const user = insertUser(true);
    await logIn(page, user);
    await use(user);
  },
});
