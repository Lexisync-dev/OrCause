import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";

test.beforeEach(() => {
  if (!process.env.WORKFLOW_E2E)
    throw Error("Use the isolated workspace test script.");
});
test("two tabs preserve conflicting server autosaves as separate drafts", async ({
  page,
  context,
}) => {
  await page.goto("/templates");
  await page.getByRole("button", { name: "Use template" }).first().click();
  const name = page.getByLabel("Workflow name");
  await expect(name).toHaveValue("Project cost");
  const second = await context.newPage();
  await second.goto(page.url());
  for (const tab of [page, second]) {
    await tab.getByRole("button", { name: "Open workflows" }).click();
    await tab.getByText("Autosave edits to server").click();
  }
  await name.fill("First writer");
  await expect(page.getByText("Pending autosave")).toBeVisible();
  await expect(page.getByText(/v1 · Draft/)).toBeVisible();
  await second.getByLabel("Workflow name").fill("Second writer");
  await expect(
    second.getByText("Autosave paused", { exact: true }),
  ).toBeVisible();
  await second.getByRole("button", { name: "Open workflows" }).click();
  await second.getByRole("menuitem", { name: "Save as new draft" }).click();
  await expect(second).not.toHaveURL(page.url());
  await page.reload();
  await expect(name).toHaveValue("First writer");
  await second.reload();
  await expect(second.getByLabel("Workflow name")).toHaveValue("Second writer");
});
test("webhook import requires an active replacement credential", async ({
  page,
  request,
}) => {
  const api = "http://127.0.0.1:26301/playground";
  const created = await request.post(`${api}/credentials`, {
    data: {
      name: "Test sender",
      kind: "webhook",
      secret: randomBytes(32).toString("hex"),
    },
  });
  expect(created.ok()).toBeTruthy();
  const { id } = await created.json();
  await page.goto("/");
  await page.getByText("Import JSON").click();
  const file = {
    format: "workflow/v1",
    draft: {
      name: "Incoming event",
      nodes: [
        {
          kind: "webhook",
          id: "inbound",
          label: "Receive",
          config: { method: "POST", credentialId: "@choose" },
          x: 0,
          y: 0,
        },
      ],
      edges: [],
    },
  };
  await page.getByLabel("Workflow file").setInputFiles({
    name: "example.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(file)),
  });
  const create = page.getByRole("button", { name: "Create draft" });
  await expect(create).toBeDisabled();
  await page.getByRole("combobox", { name: /Receive · POST/ }).click();
  await page.getByRole("option", { name: "Test sender" }).click();
  await create.click();
  await expect(page.getByLabel("Workflow name")).toHaveValue("Incoming event");
  const workflow = new URL(page.url()).searchParams.get("workflow");
  const draft = await (
    await request.get(`${api}/workflows/${workflow}`)
  ).json();
  expect(draft.nodes[0].config.credentialId).toBe(id);
  expect(draft.published).toBe(false);
});

test("dependency graph traces a shared credential, opens nodes and flags revocation", async ({
  page,
  request,
}) => {
  const api = "http://127.0.0.1:26301/playground";
  const res = await request.post(`${api}/credentials`, {
    data: {
      name: "Delivery key",
      kind: "webhook",
      secret: randomBytes(32).toString("hex"),
    },
  });
  expect(res.ok()).toBeTruthy();
  const { id } = await res.json();
  for (const name of ["Dispatch east", "Dispatch west"]) {
    const response = await request.post(`${api}/workflows`, {
      data: {
        name,
        nodes: [
          {
            id: "receive",
            label: `Receive ${name}`,
            kind: "webhook",
            config: { credentialId: id, method: "POST" },
            x: 0,
            y: 0,
          },
        ],
        edges: [],
      },
    });
    expect(response.ok()).toBeTruthy();
  }
  await page.goto("/dependencies");
  await page.getByLabel("Search dependencies").fill("Dispatch ");
  const graph = page.getByRole("region", { name: "Dependency graph" });
  await graph.getByRole("button", { name: "Delivery key" }).click();
  await expect(page.getByText(/2 dependent workflows/)).toBeVisible();
  await expect(graph.locator(".react-flow__edge")).toHaveCount(4);
  await graph
    .getByRole("link", { name: "Open node Receive Dispatch east" })
    .click();
  await expect(page.getByRole("dialog", { name: "Node editor" })).toBeVisible();
  await page.goto("/credentials");
  const row = page
    .getByRole("listitem")
    .filter({ hasText: "Delivery key" })
    .first();
  await row.getByRole("button", { name: "Revoke Delivery key" }).click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toContainText("Receive Dispatch west");
  await expect(drawer.getByRole("checkbox")).toHaveAttribute("required", "");
  await drawer.getByRole("checkbox").check();
  await drawer.getByRole("button", { name: "Revoke credential" }).click();
  await expect(row).toContainText("Revoked");
  await page.goto(`/dependencies?impact=${id}`);
  await page.getByLabel(/Broken only/).check();
  await expect(graph.getByText(/Unavailable/).first()).toBeVisible();
  await page.setViewportSize({ width: 360, height: 760 });
  await page.getByRole("button", { name: "List", exact: true }).click();
  await expect(page.getByRole("link", { name: "Open node" })).toHaveCount(2);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
