import { expect, test } from "@playwright/test";

test("configure and publish a GitHub PR without sending requests", async ({
  page,
  request,
}) => {
  if (!process.env.WORKFLOW_E2E || !process.env.API_URL)
    throw Error("Use the isolated workspace test script.");
  const base = `${process.env.API_URL}/playground`;
  const bot = await request.post(`${base}/credentials`, {
    data: {
      name: "GitHub fixture",
      kind: "githubPat",
      secret: `github_pat_${crypto.randomUUID().replaceAll("-", "")}`,
    },
  });
  expect(bot.status()).toBe(201);
  const credential = await bot.json();
  const draft = {
    name: "GitHub example",
    nodes: [
      { id: "start", kind: "manual", config: { json: "{}" } },
      {
        id: "notify",
        kind: "github",
        config: {
          definitionVersion: "1",
          credentialId: "",
          operation: "getIssue",
          branch: "",
          base: "",
          title: "",
          page: "1",
          repository: "",
          number: "",
          valueMode: "fixed",
          value: "",
        },
      },
    ].map((node, i) => ({ ...node, label: node.id, x: i * 260, y: 0 })),
    edges: [{ source: "start", target: "notify", sourcePort: "out" }],
  };
  const created = await request.post(`${base}/workflows`, { data: draft });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  const url = `${base}/workflows/${id}`;
  await page.goto(`/builder?workflow=${id}&node=notify`);
  const editor = page.getByRole("dialog", { name: "Node editor" });

  await editor.locator("#setting-credentialId").click();
  await page.getByRole("option", { name: "GitHub fixture" }).click();
  await editor.locator("#setting-repository").fill("org/project");
  await expect(editor.locator("#setting-number")).toBeVisible();
  await editor.locator("#setting-operation").click();
  await page.getByRole("option", { name: "Create pull request" }).click();
  await expect(editor.locator("#setting-number")).toBeHidden();
  await editor.locator("#setting-branch").fill("feature/demo");
  await editor.locator("#setting-base").fill("main");
  await editor.locator("#setting-title").fill("Publish report");
  await editor.locator("#setting-value").fill("Order ready");
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Save workflow").click();
  await button("Publish workflow").click();
  await button("Publish version 1").click();

  await expect(button("Publish version 1")).toBeHidden();
  const saved = await (await request.get(url)).json();
  expect(
    saved.nodes.find((n: { id: string }) => n.id === "notify").config,
  ).toMatchObject({
    operation: "createPull",
    branch: "feature/demo",
    base: "main",
    title: "Publish report",
    repository: "org/project",
    credentialId: credential.id,
    value: "Order ready",
    definitionVersion: "1",
  });
});
test("GitHub report template installs an unbound draft and retains its expression", async ({
  page,
  request,
}) => {
  if (!process.env.WORKFLOW_E2E || !process.env.API_URL)
    throw Error("Use the isolated workspace test script.");
  await page.goto("/templates?id=github-report");
  await page.getByRole("button", { name: "Configure draft" }).click();
  await page.getByRole("button", { name: "Create draft" }).click();
  await page.waitForURL(/\/builder\?workflow=/);
  const id = new URL(page.url()).searchParams.get("workflow");
  const workflow = await (
    await request.get(`${process.env.API_URL}/playground/workflows/${id}`)
  ).json();
  expect(workflow.published).toBe(false);
  expect(
    workflow.nodes.find((n: { kind: string }) => n.kind === "github").config,
  ).toMatchObject({
    operation: "createIssue",
    credentialId: "",
    repository: "",
    valueMode: "expression",
    value: "{{ $json.report }}",
  });
});
