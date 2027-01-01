import { expect, test } from "@playwright/test";

test("MongoDB template opens without credentials and switches between document operations", async ({
  page,
}) => {
  if (!process.env.WORKFLOW_E2E) throw Error("Use isolated test services.");
  await page.goto("/templates");
  await page
    .getByRole("article")
    .filter({
      has: page.getByRole("heading", { name: "MongoDB order lookup" }),
    })
    .getByRole("button", { name: "Use template" })
    .click();
  await expect(page.getByLabel("Workflow name")).toHaveValue(
    "MongoDB order lookup",
  );
  const url = new URL(page.url());
  url.searchParams.set("node", "lookup");
  await page.goto(url.href);
  const editor = page.getByRole("dialog", { name: "Node editor" });

  await expect(editor.locator("#setting-collection")).toHaveValue("orders");
  await expect(
    editor.getByRole("button", { name: "Edit mapping" }),
  ).toBeVisible();
  await editor.locator("#setting-operation").click();
  await page.getByRole("option", { name: "Update many" }).click();
  await expect(editor.getByText(/Changes live documents/)).toBeVisible();
  await expect(editor.locator("#setting-offset")).toHaveCount(0);
  await editor.locator("#setting-operation").click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("option", { name: "Aggregate", exact: true }).click();
  const json = editor.locator("#setting-value");
  await expect(json).toHaveValue("[]");
  await json.fill("[");
  await expect(editor.getByText("Invalid JSON", { exact: true })).toBeVisible();
  await json.fill('[{"$match":{"paid":true}}]');
  await expect(editor.getByText("Invalid JSON", { exact: true })).toHaveCount(
    0,
  );
  await expect(
    editor.getByRole("button", { name: "Build mapping" }),
  ).toHaveCount(0);
});
