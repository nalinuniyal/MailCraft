import { test, expect } from "@playwright/test";
import path from "node:path";
import { signUp, uploadProject } from "./helpers";

// Needs an SMTP server without auth on 127.0.0.1:2525 (e.g. python -m aiosmtpd -n -l 127.0.0.1:2525).
test.skip(!process.env.E2E_SMTP, "set E2E_SMTP=1 with a local SMTP server on port 2525");

test("connect a mail server in the app and send a test", async ({ page }) => {
  await signUp(page);
  await uploadProject(page, path.join(__dirname, "fixtures/broken.html"));
  const id = page.url().split("/studio/")[1].split(/[/?#]/)[0];
  await page.goto(`/test/${id}?tab=send`);
  await expect(page.getByText("Connect a mail server to send tests")).toBeVisible();
  await page.getByRole("radio", { name: "Other" }).click();
  await page.fill("#smtp-host", "127.0.0.1");
  await page.fill("#smtp-port", "2525");
  await page.fill("#smtp-from", "Sendable Tests <tests@example.test>");
  await page.getByRole("button", { name: /Check and save/ }).click();
  await expect(page.getByText("Send a test email")).toBeVisible({ timeout: 20_000 });
  await page.fill("#to", "inbox@example.test");
  await page.getByRole("button", { name: "Send test" }).click();
  await expect(page.getByText(/Test sent to 1 recipient/)).toBeVisible({ timeout: 20_000 });

  // A wrong port gives a clear message, not a stack trace.
  await page.goto("/settings#test-sending");
  await page.fill("#smtp-port", "2599");
  await page.getByRole("button", { name: /Check and update/ }).click();
  await expect(page.getByTestId("smtp-error")).toContainText(/Couldn't connect|refused/);
});
