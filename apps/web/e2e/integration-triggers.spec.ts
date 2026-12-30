import { createHmac, randomBytes, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("signed subscriptions filter and deduplicate deliveries on a worker", async ({
  page,
  request,
}) => {
  if (!process.env.WORKFLOW_E2E || !process.env.API_URL)
    throw Error("Use the isolated workspace test script.");
  const root = process.env.API_URL;
  const base = `${root}/playground`;
  const secret = randomBytes(32).toString("hex");
  const name = `Event source ${randomUUID().slice(0, 8)}`;
  const credential = await request.post(`${base}/credentials`, {
    data: { name, kind: "webhook", secret },
  });
  expect(credential.status()).toBe(201);
  const draft = await request.post(`${base}/workflows`, {
    data: {
      name,
      nodes: [
        {
          id: "hook",
          kind: "webhook",
          label: "Event",
          x: 0,
          y: 0,
          config: {
            credentialId: (await credential.json()).id,
            method: "POST",
          },
        },
        {
          id: "end",
          kind: "output",
          label: "Receipt",
          x: 300,
          y: 0,
          config: {},
        },
      ],
      edges: [{ source: "hook", target: "end", sourcePort: "out" }],
    },
  });
  expect(draft.status()).toBe(201);
  const { id, revision } = await draft.json();
  const workflow = `${base}/workflows/${id}`;
  expect(
    (
      await request.post(`${workflow}/publish`, { data: { revision } })
    ).status(),
  ).toBe(201);
  await page.goto("/");
  await page
    .getByRole("button", { name: `Manage triggers for ${name}` })
    .click();
  await page.getByRole("combobox", { name: "Delivery source" }).click();
  await page.getByRole("option", { name: "Signed JSON" }).click();
  await page.getByRole("combobox", { name: "Event", exact: true }).click();
  await page.getByRole("option", { name: "updated" }).click();
  await page.getByRole("button", { name: "Activate v1", exact: true }).click();
  const url = await page
    .getByRole("textbox", { name: "Production URL" })
    .inputValue();
  expect(new URL(url).origin).toBe(root);
  const send = async (type: string) => {
    const data = JSON.stringify({
      id: "delivery-1",
      type,
      body: { order: 42 },
    });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", secret)
      .update(`${url.split("/").at(-1)}.${timestamp}.${data}`)
      .digest("hex");
    return (
      await request.post(url, {
        headers: {
          "Content-Type": "application/json",
          "X-Trigger-Signature": signature,
          "X-Trigger-Timestamp": timestamp,
        },
        data,
      })
    ).status();
  };
  expect(await send("created")).toBe(202);
  expect(await send("updated")).toBe(202);
  expect(await send("updated")).toBe(202);
  await expect
    .poll(async () => (await request.get(`${workflow}/deliveries`)).json())
    .toMatchObject([{ kind: "Integration", status: "succeeded" }]);
  await page.getByRole("button", { name: "Refresh webhook" }).click();
  await expect(page.getByText(/Last received/)).toBeVisible();
  await page.getByRole("button", { name: "Deactivate v1" }).click();
  await expect(
    page.getByRole("combobox", { name: "Delivery source" }),
  ).toBeVisible();
  expect(await send("updated")).toBe(404);
});
