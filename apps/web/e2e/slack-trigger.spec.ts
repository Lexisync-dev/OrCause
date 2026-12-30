import { createHmac } from "node:crypto";
import { expect, test } from "@playwright/test";

test("Slack Trigger publishes channel filters and checks installation readiness", async ({
  page,
  request,
}) => {
  if (!process.env.WORKFLOW_E2E || !process.env.API_URL)
    throw Error("Use isolated test services.");
  const base = `${process.env.API_URL}/playground`;
  const draft = await request.post(`${base}/workflows`, {
    data: {
      name: "Slack change",
      nodes: [
        {
          id: "hook",
          label: "Event",
          kind: "slackTrigger",
          x: 0,
          y: 0,
          config: { event: "app_mention", channel: "" },
        },
        {
          id: "end",
          label: "Output",
          kind: "output",
          x: 320,
          y: 0,
          config: {},
        },
      ],
      edges: [{ source: "hook", target: "end", sourcePort: "out" }],
    },
  });
  expect(draft.status()).toBe(201);
  const { id } = await draft.json();
  await page.goto(`/builder?workflow=${id}&node=hook`);
  const editor = page.getByRole("dialog", { name: "Node editor" });
  const select = async (field: string, name: string) => {
    await editor.locator(`#setting-${field}`).click();
    await page.getByRole("option", { name, exact: true }).click();
  };
  await select("event", "Reaction added");
  await editor.locator("#setting-channel").fill("C012345678");
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Save workflow").click();
  await button("Publish workflow").click();
  await button("Publish version 1").click();
  await expect(button("Publish version 1")).toBeHidden();
  const version = await (await request.get(`${base}/workflows/${id}`)).json();
  expect(
    version.nodes.find((n: { id: string }) => n.id === "hook").config,
  ).toMatchObject({
    event: "reaction_added",
    channel: "C012345678",
  });
  await page.goto("/");
  await button("Manage triggers for Slack change").click();

  const activate = button("Activate Slack v1");
  const secret = process.env.SLACK_SIGNING_SECRET;
  if (
    !secret ||
    process.env.WORKFLOW_WEBHOOK_BASE_URL !== "https://events.example"
  ) {
    await expect(activate).toBeDisabled();
    await expect(page.getByText(/Configure Slack Events/)).toBeVisible();
    return;
  }
  await activate.click();
  await expect(button("Deactivate v1")).toBeVisible();
  const data = JSON.stringify({
    type: "event_callback",
    api_app_id: "A012345678",
    team_id: "T012345678",
    event_id: "Ev12345678",
    event: {
      type: "reaction_added",
      user: "U12345678",
      reaction: "eyes",
      item: { type: "message", channel: "C012345678", ts: "1.1" },
    },
  });
  const timestamp = String(Math.floor(Date.now() / 1000));
  const signature = createHmac("sha256", secret)
    .update(`v0:${timestamp}:${data}`)
    .digest("hex");
  for (let i = 0; i < 2; i++) {
    const res = await request.post(
      `${process.env.API_URL}/webhooks/slack/events`,
      {
        headers: {
          "Content-Type": "application/json",
          "X-Slack-Signature": `v0=${signature}`,
          "X-Slack-Request-Timestamp": timestamp,
        },
        data,
      },
    );
    expect(res.status()).toBe(200);
  }
  await expect
    .poll(
      async () =>
        (await request.get(`${base}/workflows/${id}/deliveries`)).json(),
      { timeout: 25000 },
    )
    .toMatchObject([{ kind: "Integration", status: "succeeded" }]);
  await button("Deactivate v1").click();
  await expect(activate).toBeEnabled();
});
