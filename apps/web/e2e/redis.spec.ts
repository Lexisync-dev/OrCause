import { expect, test } from "@playwright/test";

test("Redis template inspects a key and executes on a worker", async ({
  page,
  request,
}) => {
  const { WORKFLOW_E2E, API_URL, REDIS_ADAPTER_FIXTURE_PASSWORD } = process.env;
  if (!WORKFLOW_E2E || !API_URL || !REDIS_ADAPTER_FIXTURE_PASSWORD)
    throw Error("Use isolated test services.");
  const base = `${API_URL}/playground`;
  const name = "Redis cache lookup";
  const account = "Cache account";
  const created = await request.post(`${base}/credentials`, {
    data: {
      kind: "redis",
      name: account,
      secret: `example:${REDIS_ADAPTER_FIXTURE_PASSWORD}`,
    },
  });
  expect(created.status()).toBe(201);
  await page.goto("/templates");
  await page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name }) })
    .getByRole("button", { name: "Use template" })
    .click();
  await expect(page.getByLabel("Workflow name")).toHaveValue(name);
  const url = new URL(page.url());
  url.searchParams.set("node", "cache");
  await page.goto(url.href);
  const editor = page.getByRole("dialog", { name: "Node editor" });
  const select = async (field: string, label: string) => {
    await editor.locator(`#setting-${field}`).click();
    await page.getByRole("option", { name: label, exact: true }).click();
  };
  await select("credentialId", account);
  await editor.getByRole("button", { name: "Inspect key" }).click();
  await expect(editor.getByText(/No expiry/)).toBeVisible();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  await button("Save workflow").click();
  await page.waitForURL(/workflow=[0-9a-f-]{36}/);

  await button("Publish workflow").click();
  await button("Publish version 1").click();
  await expect(button("Publish version 1")).toBeHidden();
  page.once("dialog", (d) => d.accept());
  await button("Run workflow").click();
  await expect(button("Run workflow")).toBeEnabled();
  await expect(page.getByText(/"paid"/).first()).toBeVisible();
});
