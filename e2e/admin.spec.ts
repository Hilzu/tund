import { randomUUID } from "node:crypto";
import { expect, test } from "./fixtures.ts";

test("adds a user, project and billing code through the admin page", async ({
  page,
  loggedInAdmin,
}) => {
  const suffix = randomUUID();
  const project = `Project ${suffix}`;
  const label = `Billing ${suffix}`;

  await page.getByRole("link", { name: "Hallinta" }).click();
  await expect(page.getByRole("link", { name: "Käyttäjät" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    page.getByRole("row", { name: new RegExp(loggedInAdmin.username) }),
  ).toContainText("Ylläpitäjä");
  await page.getByLabel("Käyttäjätunnus").fill(`new-${suffix}`);
  await page.getByLabel("Salasana").fill("initial password");
  await page.getByLabel("Aloituspäivä").fill("2026-01-01");
  await page.getByRole("button", { name: "Lisää käyttäjä" }).click();
  await expect(page.getByRole("status")).toHaveText("Käyttäjä lisätty.");
  await expect(page.getByRole("cell", { name: `new-${suffix}` })).toBeVisible();

  await page.getByRole("link", { name: "Projektit" }).click();
  await expect(page.getByRole("cell", { name: "Customer 1" })).toBeVisible();
  await page.getByLabel("Projektin nimi").fill(project);
  await page.getByRole("button", { name: "Lisää projekti" }).click();
  await expect(page.getByRole("status")).toHaveText("Projekti lisätty.");
  await expect(page.getByRole("cell", { name: project })).toBeVisible();

  await page.getByRole("link", { name: "Tuntikoodit" }).click();
  await expect(page.getByRole("row", { name: /Project work/ })).toContainText(
    "Customer 1",
  );
  await page
    .getByLabel("Projekti", { exact: true })
    .selectOption({ label: project });
  await page.getByLabel("Tuntikoodi", { exact: true }).fill("DEV");
  await page.getByLabel("Tuntikoodin nimi (valinnainen)").fill(label);
  await page.getByRole("button", { name: "Lisää tuntikoodi" }).click();
  await expect(page.getByRole("status")).toHaveText("Tuntikoodi lisätty.");
  await expect(
    page.getByRole("row", { name: new RegExp(label) }),
  ).toContainText(project);

  await page.goto("/time-entry?month=2026-08");
  await expect(page.getByRole("option", { name: label })).toHaveCount(1);
});
