import { expect, test } from "./fixtures.ts";

test("adds and deletes a time entry", async ({ page, loggedInUser: _ }) => {
  await page.goto("/time-entry?month=2026-08");
  await page.getByLabel("Päivämäärä").fill("2026-08-31");
  const code = "#1 Customer 1: PROJECT (Project work)";
  await page.getByLabel("Tuntikoodi").selectOption({ label: code });
  await page.getByLabel("Tunnit").fill("7.5");
  await page.getByLabel("Kuvaus").fill("Sprint planning");
  await page.getByRole("button", { name: "Lisää" }).click();

  await expect(page).toHaveURL("/time-entry?month=2026-08");
  const entryRow = page.getByRole("row", { name: /Sprint planning/ });
  await expect(entryRow).toContainText(code);
  await expect(entryRow).toContainText("7,5");
  await expect(page.getByRole("row", { name: "Yhteensä" })).toContainText(
    "7,5 t",
  );
  await expect(
    page.locator(".cal-day.cal-full").getByText("31", { exact: true }),
  ).toBeVisible();

  await entryRow.getByRole("button", { name: "Poista tuntikirjaus" }).click();
  await expect(entryRow).toHaveCount(0);
  await expect(page.getByRole("row", { name: "Yhteensä" })).toContainText(
    "0 t",
  );
});

test("shows a field error for invalid hours", async ({
  page,
  loggedInUser: _,
}) => {
  await page.goto("/time-entry?month=2026-08");
  await page.getByLabel("Päivämäärä").fill("2026-08-31");
  await page.getByLabel("Tunnit").fill("0");
  await page.getByLabel("Kuvaus").fill("Kept after the error");
  await page.getByRole("button", { name: "Lisää" }).click();

  const hours = page.getByLabel("Tunnit");
  await expect(hours).toHaveAttribute("aria-invalid", "true");
  await expect(hours).toHaveAccessibleDescription("Vähintään 0.1 tuntia.");
  await expect(page.getByLabel("Kuvaus")).toHaveValue("Kept after the error");
});

test("changes the month and exports it to Excel", async ({
  page,
  loggedInUser: _,
}) => {
  await page.goto("/time-entry?month=2026-08");
  const month = page.getByLabel("Kuukausi");
  const exportLink = page.getByRole("button", { name: "Vie Exceliin" });
  await expect(month).toHaveValue("2026-08");
  await expect(exportLink).toHaveAttribute("href", "/export?month=2026-08");

  await month.selectOption("2026-07");
  await expect(page).toHaveURL("/time-entry?month=2026-07");
  await expect(exportLink).toHaveAttribute("href", "/export?month=2026-07");

  const downloadPromise = page.waitForEvent("download");
  await exportLink.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("tunnit-2026-07.xlsx");
});
