import { randomBytes, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("a single-use callback resumes the same worker run from the builder", async ({
  page,
  request,
}) => {
  if (!process.env.WORKFLOW_E2E || !process.env.API_URL)
    throw Error("Use the isolated workspace test script.");
  const root = process.env.API_URL;
  const base = `${root}/playground`;
  const secret = randomBytes(32).toString("hex");
  const name = `Receipt ${randomUUID().slice(0, 8)}`;
  const credential = await request.post(`${base}/credentials`, {
    data: { kind: "webhook", name, secret },
  });
  expect(credential.status()).toBe(201);
  const draft = await request.post(`${base}/workflows`, {
    data: {
      name: "Wait for receipt",
      nodes: [
        {
          id: "start",
          label: "Start",
          kind: "manual",
          config: { json: '{"amount":42}' },
          x: 0,
          y: 0,
        },
        {
          id: "reply",
          label: "Await receipt",
          kind: "waitForWebhook",
          config: {
            credentialId: "",
            amount: "5",
            unit: "minutes",
            onTimeout: "fail",
          },
          x: 230,
          y: 0,
        },
        {
          id: "end",
          label: "Receipt",
          kind: "output",
          config: {},
          x: 460,
          y: 0,
        },
      ],
      edges: [
        { source: "start", target: "reply", sourcePort: "out" },
        { source: "reply", target: "end", sourcePort: "out" },
      ],
    },
  });
  expect(draft.status()).toBe(201);
  const { id } = await draft.json();
  await page.goto(`/builder?workflow=${id}&node=reply`);
  const button = (label: string) =>
    page.getByRole("button", { name: label, exact: true });
  const editor = page.getByRole("dialog", { name: "Node editor" });
  const picker = editor.getByRole("combobox", { name: "Webhook secret" });
  await picker.click();
  await page.getByRole("option", { name, exact: true }).click();
  await expect(picker).toContainText(name);
  await button("Done").click();
  await expect(button("Test workflow")).toBeDisabled();
  await button("Save workflow").click();
  await button("Publish workflow").click();
  await button("Publish version 1").click();
  await button("Run workflow").click();
  const urlField = page.getByRole("textbox", { name: "Callback URL" });
  await expect(urlField).toBeVisible();
  const url = await urlField.inputValue();
  expect(new URL(url).origin).toBe(root);
  const runs = async () =>
    (await (await request.get(`${base}/workflows/${id}/runs`)).json()).runs;
  const [pending] = await runs();
  expect(pending.status).toBe("waiting");
  expect(pending.wait.callback.url).toBe(url);
  await page.getByRole("tab", { name: "History", exact: true }).click();
  await expect(urlField).toHaveValue(url);
  await page
    .getByRole("tab", { name: "Execution results", exact: true })
    .click();
  const send = () =>
    request.post(url, {
      headers: { "X-Webhook-Secret": secret },
      data: { receipt: "confirmed" },
    });
  expect((await send()).status()).toBe(202);
  expect((await send()).status()).toBe(410);
  await expect(page.getByText(/"receipt": "confirmed"/).first()).toBeVisible({
    timeout: 30000,
  });
  expect(await runs()).toMatchObject([{ id: pending.id, status: "succeeded" }]);
});
