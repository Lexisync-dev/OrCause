import { execFileSync } from "node:child_process";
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
test("MongoDB Trigger previews an event, activates and delivers a worker run", async ({
  page,
  request,
}) => {
  const { WORKFLOW_E2E, API_URL, MONGODB_FIXTURE_PASSWORD } = process.env;
  if (!WORKFLOW_E2E || !API_URL || !MONGODB_FIXTURE_PASSWORD)
    throw Error("Use isolated test services.");
  const base = `${API_URL}/playground`;
  const name = "Watch MongoDB orders";
  const account = "MongoDB order observer";
  const created = await request.post(`${base}/credentials`, {
    data: {
      kind: "mongodb",
      name: account,
      secret: `orders:${MONGODB_FIXTURE_PASSWORD}`,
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
  await expect(editor.locator("#setting-collection")).toHaveValue("orders");
  await editor.getByText("Example event · synthetic").click();
  await expect(
    editor.locator("pre").filter({ hasText: "fullDocument" }),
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
  await button("Activate MongoDB v1").click();
  await expect(button("Deactivate v1")).toBeVisible();
  const fixture = process.env.MONGODB_E2E_CONTAINER;
  if (!fixture || !/^[0-9a-f]{64}$/.test(fixture))
    throw Error("Missing replica fixture");
  execFileSync(
    process.env.WORKFLOW_E2E_ENGINE === "docker" ? "docker" : "podman",
    [
      "exec",
      fixture,
      "mongosh",
      "--quiet",
      "--eval",
      `
 const sales=db.getSiblingDB("sales");
 sales.auth("app_writer",process.env.MONGODB_FIXTURE_PASSWORD);
 sales.orders.insertOne({customer_id:42,paid:true});
 `,
    ],
    { stdio: "ignore" },
  );
  await expect
    .poll(
      async () =>
        (await request.get(`${base}/workflows/${id}/deliveries`)).json(),
      { timeout: 35000 },
    )
    .toMatchObject([{ kind: "Integration", status: "succeeded" }]);
  await button("Refresh stream status").click();
  await expect(page.getByText("Stream active")).toBeVisible();
  await button("Deactivate v1").click();
  await expect(button("Activate MongoDB v1")).toBeEnabled();
});
