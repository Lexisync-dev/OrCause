import { expect, test } from "@playwright/test";

test("PostgreSQL template opens without credentials and switches to positional SQL", async ({
  page,
}) => {
  if (!process.env.WORKFLOW_E2E) throw Error("Use isolated test services.");
  await page.goto("/templates");
  await page
    .getByRole("article")
    .filter({
      has: page.getByRole("heading", { name: "PostgreSQL order lookup" }),
    })
    .getByRole("button", { name: "Use template" })
    .click();
  await expect(page.getByLabel("Workflow name")).toHaveValue(
    "PostgreSQL order lookup",
  );
  const url = new URL(page.url());
  url.searchParams.set("node", "lookup");
  await page.goto(url.href);
  const editor = page.getByRole("dialog", { name: "Node editor" });
  await expect(editor.locator("#setting-table")).toHaveValue("orders");
  await expect(
    editor.getByRole("button", { name: "Edit mapping" }),
  ).toBeVisible();
  await editor.locator("#setting-operation").click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("option", { name: "SQL query (read only)" }).click();
  await expect(editor.getByLabel("PostgreSQL query")).toContainText(
    "SELECT 1 AS result",
  );
  await expect(editor.locator("#setting-value")).toHaveValue("[]");
  await expect(
    editor.getByRole("button", { name: "Build mapping" }),
  ).toHaveCount(0);
});
