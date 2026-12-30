import { expect, test } from "@playwright/test";

test("configure and publish a Slack action without sending messages", async ({
  page,
  request,
}) => {
  if (!process.env.WORKFLOW_E2E || !process.env.API_URL)
    throw Error("Use the isolated workspace test script.");
  const base = `${process.env.API_URL}/playground`;
  const bot = await request.post(`${base}/credentials`, {
    data: {
      name: "Slack fixture",
      kind: "slackBot",
      secret: `xoxb-${crypto.randomUUID()}`,
    },
  });
  expect(bot.status()).toBe(201);
  const credential = await bot.json();
  const draft = {
    name: "Slack example",
    nodes: [
      { id: "start", kind: "manual", config: { json: "{}" } },
      {
        id: "notify",
        kind: "slackSend",
        config: {
          definitionVersion: "1",
          credentialId: "",
          channel: "",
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
  await page.getByRole("option", { name: "Slack fixture" }).click();
  await editor.getByLabel("Channel ID").fill("C01234567");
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
    channel: "C01234567",
    credentialId: credential.id,
    value: "Order ready",
    definitionVersion: "1",
  });
});
