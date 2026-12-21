import { test, expect } from "@playwright/test";
import { signUp, watchErrors } from "./helpers";

const frame = (page: import("@playwright/test").Page, title: string) => page.frameLocator(`iframe[title="${title}"]`);

test("personalize: own test data table drives the AMPscript preview", async ({ page }) => {
  const errors = watchErrors(page);
  await signUp(page);
  await page.goto("/personalize");
  // Built-in sample: first row is a Gold member.
  await expect(frame(page, "Personalized preview").locator("body")).toContainText("Hi Alex");
  await expect(frame(page, "Personalized preview").locator("body")).toContainText("1,250 points");

  await page.click("[data-testid=new-data-set]");
  await page.fill("#ds-name", "VIP list");
  await page.setInputFiles("[data-testid=ds-file]", { name: "vip.csv", mimeType: "text/csv", buffer: Buffer.from("FirstName,Tier,Points,EmailAddress\nzoe,Silver,400,zoe@example.com\n,Gold,90,anon@example.com\n") });
  await expect(page.locator("[data-testid=ds-grid] tbody tr")).toHaveCount(2);
  await page.click("[data-testid=ds-save]");
  await expect(page.locator("[data-testid=test-data-row]")).toContainText("1/2");
  await expect(frame(page, "Personalized preview").locator("body")).toContainText("Hi Zoe");
  await expect(frame(page, "Personalized preview").locator("body")).toContainText("600 points away from Gold");

  await page.getByRole("button", { name: "Next row" }).first().click();
  await expect(frame(page, "Personalized preview").locator("body")).toContainText("Hi There");

  await page.click("[data-testid=check-all-rows]");
  await expect(page.locator("[data-testid=row-checks] li")).toHaveCount(2);

  // Remembered after reload (saved in the database, selection in this browser).
  await page.reload();
  await expect(page.locator("[data-testid=test-data-row]")).toContainText("2/2");
  expect(errors).toEqual([]);
});

test("profile photo, initials, Figma card and OS shortcuts", async ({ page }) => {
  const errors = watchErrors(page);
  await signUp(page);
  await page.goto("/profile");
  await page.fill("#s-first", "Ada");
  await page.fill("#s-last", "Lovelace");
  await page.click("[data-testid=save-profile]");
  await expect(page.locator("[data-testid=header-avatar]")).toHaveText("AL");

  // 1×1 PNG as the photo.
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await page.setInputFiles("[data-testid=avatar-input]", { name: "me.png", mimeType: "image/png", buffer: png });
  await expect(page.locator("[data-testid=header-avatar] img")).toBeVisible();

  await page.goto("/settings");
  await expect(page.locator("[data-testid=figma-card]")).toContainText("Personal access token");
  // No AI vendor or model names anywhere in Settings.
  await expect(page.locator("main")).not.toContainText(/Groq|Gemini|Cerebras|Claude|Grok|GPT|Anthropic/);
  expect(errors).toEqual([]);
});

test("shortcuts follow the operating system", async ({ browser }) => {
  for (const [ua, want] of [["Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/140 Safari/537.36", "⌘"], ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140 Safari/537.36", "Ctrl"]] as const) {
    const ctx = await browser.newContext({ userAgent: ua });
    const page = await ctx.newPage();
    await signUp(page);
    await expect(page.getByRole("button", { name: /Collapse sidebar/i })).toHaveAttribute("title", new RegExp(want === "⌘" ? "⌘B" : "Ctrl\\+B"));
    await ctx.close();
  }
});

test("import a design: HTML file directly, image through AI (mocked)", async ({ page }) => {
  const errors = watchErrors(page);
  await signUp(page);
  await page.goto("/projects");
  await page.getByRole("button", { name: "New email" }).click();
  await page.click("[data-testid=tab-design]");
  await page.setInputFiles("[data-testid=design-file]", { name: "promo.html", mimeType: "text/html", buffer: Buffer.from("<!DOCTYPE html><html><body><p>Imported promo</p></body></html>") });
  await expect(page.locator("[data-testid=design-import]")).toContainText("imported as code");
  await page.click("[data-testid=design-create]");
  await page.waitForURL("**/studio/**");
  await expect(page.locator(".monaco-editor").first()).toBeVisible({ timeout: 30_000 });
  await page.click("[data-testid=tab-tips]");
  await expect(page.locator("[data-testid=tips-list]")).toContainText("Add a mobile layout");

  // Image → AI. The AI call is mocked so this runs offline; tests/live covers the real one.
  await page.route("**/api/ai/import-design", async (route) => {
    const body = route.request().postDataJSON() as { images: string[]; output: string };
    expect(body.images[0]).toMatch(/^data:image\/jpeg;base64,/);
    await route.fulfill({ json: { output: "html", name: "From image", subject: "Hi", preheader: "", html: "<!DOCTYPE html><html><body><table role=\"presentation\"><tr><td>From the design</td></tr></table></body></html>" } });
  });
  await page.goto("/projects");
  await page.getByRole("button", { name: "New email" }).click();
  await page.click("[data-testid=tab-design]");
  await page.setInputFiles("[data-testid=design-file]", "tests/fixtures/design.jpg");
  await expect(page.locator("[data-testid=design-import]")).toContainText("1 part");
  await page.getByRole("radio", { name: /HTML code/ }).click();
  await page.click("[data-testid=design-create]");
  await page.waitForURL("**/studio/**");
  await expect(page.locator(".monaco-editor").first()).toContainText("From the design", { timeout: 30_000 });
  expect(errors).toEqual([]);
});
