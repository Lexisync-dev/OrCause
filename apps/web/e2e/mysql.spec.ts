import { expect, test } from "@playwright/test";

test("MySQL template opens without credentials and switches to positional SQL", async ({
  page,
}) => {
  if (!process.env.WORKFLOW_E2E) throw Error("Use isolated test services.");
  await page.goto("/templates");
  await page
    .getByRole("article")
    .filter({
      has: page.getByRole("heading", { name: "MySQL order lookup" }),
    })
    .getByRole("button", { name: "Use template" })
    .click();
  await expect(page.getByLabel("Workflow name")).toHaveValue(
    "MySQL order lookup",
  );
  const url = new URL(page.url());
  url.searchParams.set("node", "lookup");
  await page.goto(url.href);
  const editor = page.getByRole("dialog", { name: "Node editor" });
  await expect(editor.locator("#setting-schema")).toHaveValue("sales");
  await expect(editor.locator("#setting-offset")).toHaveValue("0");
  await expect(editor.locator("#setting-table")).toHaveValue("orders");
  await expect(
    editor.getByRole("button", { name: "Edit mapping" }),
  ).toBeVisible();
  await editor.locator("#setting-operation").click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("option", { name: "SQL query (read only)" }).click();
  await expect(editor.getByLabel("MySQL query")).toContainText(
    "SELECT 1 AS result",
  );
  await expect(editor.locator("#setting-value")).toHaveValue("[]");
  await expect(
    editor.getByRole("button", { name: "Build mapping" }),
  ).toHaveCount(0);
});
test("MySQL Trigger discovers columns, activates and delivers a worker run", async ({
  page,
  request,
}) => {
  const { WORKFLOW_E2E, API_URL, MYSQL_WATCH_PASSWORD } = process.env;
  if (!WORKFLOW_E2E || !API_URL || !MYSQL_WATCH_PASSWORD)
    throw Error("Use isolated test services.");
  const base = `${API_URL}/playground`;
  const name = "Watch MySQL orders";
  const account = "MySQL order observer";
  const created = await request.post(`${base}/credentials`, {
    data: {
      kind: "mysql",
      name: account,
      secret: `orders:${MYSQL_WATCH_PASSWORD}`,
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
  url.searchParams.set("node", "watch");
  await page.goto(url.href);
  const editor = page.getByRole("dialog", { name: "Node editor" });
  const select = async (field: string, label: string) => {
    await editor.locator(`#setting-${field}`).click();
    await page.getByRole("option", { name: label, exact: true }).click();
  };
  await select("credentialId", account);
  await select("event", "New or updated rows");
  await expect(editor.locator("#setting-timestamp")).toHaveValue("updated_at");
  await expect(editor.getByText("Polling columns verified.")).toBeVisible();
  await select("start", "Include existing rows");
  await editor.getByText("Example event", { exact: true }).click();
  await expect(
    editor.locator("pre").filter({ hasText: "updated_at" }),
  ).toBeVisible();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  await button("Save workflow").click();
  await page.waitForURL(/workflow=[0-9a-f-]{36}/);
  const id = new URL(page.url()).searchParams.get("workflow");
  await button("Publish workflow").click();
  await button("Publish version 1").click();
  await expect(button("Publish version 1")).toBeHidden();
  await page.goto("/");
  await button(`Manage triggers for ${name}`).click();
  await button("Activate MySQL v1").click();
  await expect(button("Deactivate v1")).toBeVisible();
  await expect
    .poll(
      async () =>
        (await request.get(`${base}/workflows/${id}/deliveries`)).json(),
      { timeout: 35000 },
    )
    .toMatchObject([{ kind: "Integration", status: "succeeded" }]);
  await button("Refresh polling status").click();
  await expect(page.getByText("Polling active")).toBeVisible();
  await button("Deactivate v1").click();
  await expect(button("Activate MySQL v1")).toBeEnabled();
});
