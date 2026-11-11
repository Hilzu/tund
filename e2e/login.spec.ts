import { expect, logIn, test } from "./fixtures.ts";

test("redirects to the login page and logs in and out", async ({
  page,
  user,
}) => {
  await page.goto("/time-entry");
  await expect(page).toHaveURL("/login");

  await logIn(page, user);
  await page.getByRole("link", { name: "Näytä tuntikirjaukset" }).click();
  await expect(
    page.getByRole("heading", { name: "Tuntikirjaukset" }),
  ).toBeVisible();

  await page.goto("/");
  await page.getByRole("button", { name: "Kirjaudu ulos" }).click();
  await expect(
    page.getByRole("link", { name: "Kirjaudu sisään" }),
  ).toBeVisible();
  await page.goto("/time-entry");
  await expect(page).toHaveURL("/login");
});

test("keeps the username after a wrong password", async ({ page, user }) => {
  await page.goto("/login");
  await page.getByLabel("Käyttäjätunnus").fill(user.username);
  await page.getByLabel("Salasana").fill("wrong password");
  await page.getByRole("button", { name: "Kirjaudu sisään" }).click();

  await expect(
    page.getByText("Virheellinen käyttäjätunnus tai salasana"),
  ).toBeVisible();
  await expect(page.getByLabel("Käyttäjätunnus")).toHaveValue(user.username);
  await expect(page.getByLabel("Salasana")).toHaveValue("");
});
