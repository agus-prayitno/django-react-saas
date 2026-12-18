import { expect, test } from "@playwright/test";
import { adminEmail, password } from "./accounts";

test("admin login reaches home", async ({ page }) => {
  await page.goto("/");
  await page.getByPlaceholder("Enter your E-mail").fill(adminEmail);
  await page.getByPlaceholder("Enter your password").fill(password);
  await page.getByRole("button", { name: "Login" }).click();
  await page.waitForURL(/\/home$/);
  await expect(page.getByTestId("signed-in-marker")).toBeVisible();
});
