import { randomUUID } from "node:crypto";
import { e2eDemoUser } from "../src/test/e2e-data.ts";
import { expect, logIn, test } from "./fixtures.ts";

test("lets the seeded demo account open the management pages", async ({
  page,
}) => {
  await logIn(page, e2eDemoUser);
  await page.getByRole("link", { name: "Hallinta" }).click();
  await expect(page.getByRole("heading", { name: "Hallinta" })).toBeVisible();
  await expect(
    page
      .getByRole("row", { name: /^demo / })
      .getByRole("cell")
      .nth(2),
  ).toHaveText("Ylläpitäjä");
});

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
  await expect(
    page.getByRole("cell", { name: "#1 Customer 1", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Projektin nimi").fill(project);
  await page.getByRole("button", { name: "Lisää projekti" }).click();
  await expect(page.getByRole("status")).toHaveText("Projekti lisätty.");
  const projectCell = page.getByRole("cell", {
    name: new RegExp(`^#\\d+ ${project}$`),
  });
  await expect(projectCell).toBeVisible();
  const projectOption = await projectCell.innerText();

  await page.getByRole("link", { name: "Tuntikoodit" }).click();
  await expect(page.getByRole("row", { name: /Project work/ })).toContainText(
    "Customer 1",
  );
  await page
    .getByLabel("Projekti", { exact: true })
    .selectOption({ label: projectOption });
  await page.getByLabel("Tuntikoodi", { exact: true }).fill("DEV");
  await page.getByLabel("Tuntikoodin nimi (valinnainen)").fill(label);
  await page.getByRole("button", { name: "Lisää tuntikoodi" }).click();
  await expect(page.getByRole("status")).toHaveText("Tuntikoodi lisätty.");
  await expect(
    page.getByRole("row", { name: new RegExp(label) }),
  ).toContainText(project);

  await page.goto("/time-entry?month=2026-08");
  await expect(
    page.getByRole("option", {
      name: `${projectOption}: DEV (${label})`,
      exact: true,
    }),
  ).toHaveCount(1);
});
