import { test, expect } from "@playwright/test";
import { editorValue, signUp, watchErrors } from "./helpers";

test("visual builder: start from a layout, add, drag, duplicate, delete, save", async ({ page }) => {
  const errors = watchErrors(page);
  await signUp(page);
  await page.goto("/projects");
  await page.getByRole("button", { name: "New email" }).click();
  await page.fill("#new-email-name", "Builder test");
  await page.getByRole("radio", { name: /Newsletter/ }).click();
  await page.getByRole("button", { name: /Create & open/ }).click();
  await page.waitForURL("**/builder/**");

  const blocks = page.locator("[data-testid=builder-block]");
  await expect(blocks.first()).toBeVisible();
  const start = await blocks.count();
  expect(start).toBeGreaterThan(3);

  // Click to add.
  await page.click("[data-testid=palette-button]");
  await expect(blocks).toHaveCount(start + 1);
  await expect(page.locator("[data-testid=builder-status]")).toHaveText(/Unsaved/);

  // Drag a block from the palette onto the canvas.
  await page.locator("[data-testid=palette-divider]").dragTo(blocks.first());
  await expect(blocks).toHaveCount(start + 2);

  // Duplicate, then delete, the selected block.
  await blocks.nth(1).click();
  await blocks.nth(1).getByRole("button", { name: "Duplicate" }).click();
  await expect(blocks).toHaveCount(start + 3);
  await blocks.nth(1).getByRole("button", { name: "Delete" }).click();
  await expect(blocks).toHaveCount(start + 2);

  // Undo brings it back, redo removes it again.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(blocks).toHaveCount(start + 3);
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(blocks).toHaveCount(start + 2);

  await page.click("[data-testid=builder-save]");
  await expect(page.locator("[data-testid=builder-status]")).toHaveText(/All changes saved/);

  // The saved HTML opens in the code editor.
  const id = page.url().split("/builder/")[1].split(/[/?#]/)[0];
  await page.goto(`/studio/${id}`);
  await expect(page.locator(".monaco-editor").first()).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => editorValue(page)).toContain("<!DOCTYPE html>");
  expect(errors).toEqual([]);
});

test("accent colour applies at once and is remembered", async ({ page }) => {
  await signUp(page);
  await page.goto("/settings");
  await page.click("[data-testid=accent-rose]");
  await expect(page.locator("html")).toHaveAttribute("data-accent", "rose");
  await page.waitForTimeout(500);
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-accent", "rose");
});
