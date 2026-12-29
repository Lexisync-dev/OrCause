import { expect, test } from "@playwright/test";

test("pin a manual version and follow its worker run from the parent", async ({
  page,
  request,
}) => {
  if (!process.env.WORKFLOW_E2E || !process.env.API_URL)
    throw Error("Use the isolated workspace test script.");
  const base = `${process.env.API_URL}/playground`;
  const post = async (path: string, data: object) => {
    const response = await request.post(`${base}/${path}`, { data });
    expect(response.status()).toBe(201);
    return response.json();
  };
  const start = {
    id: "start",
    label: "Start",
    kind: "manual",
    config: { json: '{"amount":42}' },
    x: 0,
    y: 0,
  };
  const child = await post("workflows", {
    name: "Calculate receipt",
    nodes: [
      { ...start, config: { json: "{}" } },
      {
        id: "receipt",
        label: "Receipt",
        kind: "output",
        config: {},
        x: 260,
        y: 0,
      },
    ],
    edges: [{ source: "start", sourcePort: "out", target: "receipt" }],
  });
  await post(`workflows/${child.id}/publish`, { revision: child.revision });
  const parent = await post("workflows", {
    name: "Receipt caller",
    nodes: [
      start,
      {
        id: "invoke",
        label: "Invoke receipt",
        kind: "subWorkflow",
        config: { versionId: "" },
        x: 260,
        y: 0,
      },
    ],
    edges: [{ source: "start", sourcePort: "out", target: "invoke" }],
  });
  await page.goto(`/builder?workflow=${parent.id}&node=invoke`);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const editor = page.getByRole("dialog", { name: "Node editor" });
  const picker = editor.getByRole("combobox", { name: "Published version" });
  await expect(picker).toHaveText("Choose a workflow version");
  await picker.click();
  await page
    .getByRole("option", {
      name: `Calculate receipt · v1 · ${child.versionId.slice(0, 8)}`,
      exact: true,
    })
    .click();
  await expect(picker).toContainText("Calculate receipt · v1");
  await button("Done").click();
  await button("Save workflow").click();
  await button("Publish workflow").click();
  await button("Publish version 1").click();
  page.once("dialog", (dialog) => dialog.accept());
  await button("Run workflow").click();
  await expect(page.getByText(/"amount": 42/).first()).toBeVisible({
    timeout: 30000,
  });
  const response = await request.get(`${base}/workflows/${parent.id}/runs`);
  const { runs } = await response.json();
  expect(runs).toHaveLength(1);
  expect(runs[0].status).toBe("succeeded");
  await page.goto(`/executions?days=0&owner=${parent.id}&run=${runs[0].id}`);
  const step = page.getByRole("button", { name: /Invoke receipt/ });
  await expect(step).toBeVisible();
  if ((await step.getAttribute("aria-expanded")) === "false")
    await step.click();
  const link = page.getByRole("link", { name: /Sub-workflow run .*succeeded/ });
  await expect(link).toHaveAttribute(
    "href",
    new RegExp(`owner=${child.id}&run=`),
  );
  await link.click();
  await expect(page.getByText(/Called by run .* at invoke/)).toBeVisible();
});
