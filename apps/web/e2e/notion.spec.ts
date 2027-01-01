import { expect, test } from "@playwright/test";

test("Notion draft switches operations and retains page arguments on reload", async ({
  page,
  request,
}) => {
  if (!process.env.WORKFLOW_E2E || !process.env.API_URL)
    throw Error("Use isolated test services.");
  const account = "Notion fixture";
  const created = await request.post(
    process.env.API_URL + "/playground/credentials",
    {
      data: {
        name: account,
        kind: "notion",
        secret: "notes:ntn_synthetic_fixture_only",
      },
    },
  );
  expect(created.status()).toBe(201);
  const config = {
    credentialId: "",
    operation: "page",
    valueMode: "fixed",
    definitionVersion: "1",
    value: JSON.stringify({ page: "11111111-1111-4111-8111-111111111111" }),
  };
  const response = await request.post(
    process.env.API_URL + "/playground/workflows",
    {
      data: {
        name: "Notion page test",
        nodes: [
          {
            id: "start",
            kind: "manual",
            config: { json: "{}" },
            label: "Start",
            x: 0,
            y: 0,
          },
          { id: "notes", kind: "notion", config, label: "Notes", x: 240, y: 0 },
        ],
        edges: [{ source: "start", target: "notes", sourcePort: "out" }],
      },
    },
  );
  expect(response.status()).toBe(201);
  const { id } = await response.json();
  const url = "/builder?workflow=" + id + "&node=notes";
  await page.goto(url);
  const editor = page.getByRole("dialog", { name: "Node editor" });
  const operation = editor.locator("#setting-operation");
  await editor.locator("#setting-credentialId").click();
  await page.getByRole("option", { name: account, exact: true }).click();
  await operation.click();
  await page.getByRole("option", { name: "Append paragraph" }).click();
  await expect(editor.locator("#setting-value")).toHaveValue(/Order fulfilled/);
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Save workflow" }).click();
  await expect
    .poll(async () => {
      const saved = await (
        await request.get(process.env.API_URL + "/playground/workflows/" + id)
      ).json();
      return saved.nodes.find((node: { id: string }) => node.id === "notes")
        ?.config.operation;
    })
    .toBe("append");
  await page.goto(url);
  await expect(editor.locator("#setting-credentialId")).toContainText(account);
  await expect(operation).toContainText("Append paragraph");
  await expect(editor.locator("#setting-value")).toHaveValue(
    /11111111-1111-4111-8111-111111111111/,
  );
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Publish workflow" }).click();
  const confirm = page.getByRole("button", { name: "Publish version 1" });
  await confirm.click();
  await expect(confirm).toBeHidden();
  await expect(
    page.getByRole("button", { name: "Run workflow" }),
  ).toBeEnabled();
});
