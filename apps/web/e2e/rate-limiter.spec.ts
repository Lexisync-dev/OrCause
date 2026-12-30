import { once } from "node:events";
import { createServer } from "node:http";
import { expect, test } from "@playwright/test";

test("a provider cooldown defers the next run, then the scheduler releases it exactly once", async ({
  page,
  request,
}) => {
  if (!process.env.WORKFLOW_E2E || !process.env.API_URL)
    throw Error("Use the isolated workspace test script.");
  const base = `${process.env.API_URL}/playground`;
  let calls = 0;
  const server = createServer((req, res) => {
    if (req.url !== "/quota" || req.method !== "GET") {
      res.writeHead(404).end();
      return;
    }
    calls++;
    if (calls === 1) res.writeHead(429, { "Retry-After": "10" }).end();
    else res.writeHead(204).end();
  });
  server.listen(26303, "127.0.0.1");
  await once(server, "listening");
  try {
    const draft = {
      name: "Quota fixture",
      nodes: [
        { id: "start", kind: "manual", config: { json: "{}" } },
        {
          id: "send",
          kind: "httpRequest",
          config: {
            method: "GET",
            url: "http://127.0.0.1:26303/quota",
            credentialId: "",
            valueMode: "fixed",
            value: "",
          },
        },
      ].map((n, i) => ({ ...n, x: i * 260, y: 0, label: n.id })),
      edges: [{ source: "start", target: "send", sourcePort: "out" }],
    };
    const created = await request.post(`${base}/workflows`, { data: draft });
    expect(created.status()).toBe(201);
    const { id, revision, versionId } = await created.json();
    expect(
      (
        await request.post(`${base}/workflows/${id}/publish`, {
          data: { revision },
        })
      ).ok(),
    ).toBe(true);
    await page.goto(`/builder?workflow=${id}`);
    const run = page.getByRole("button", { name: "Run workflow", exact: true });
    await expect(run).toBeEnabled();
    const first = await (
      await request.post(`${base}/versions/${versionId}/runs`, { data: {} })
    ).json();
    await expect
      .poll(
        async () =>
          (await (await request.get(`${base}/runs/${first.runId}`)).json())
            .status,
      )
      .toBe("failed");
    expect(calls).toBe(1);
    page.once("dialog", async (dialog) => {
      if (
        dialog.type() === "confirm" &&
        dialog.message().includes("real HTTP requests")
      )
        await dialog.accept();
      else await dialog.dismiss();
    });
    await run.click();
    await expect(page.getByText("HTTP · resource rate limit")).toBeVisible();
    expect(calls).toBe(1);
    const latest = async () =>
      (await (await request.get(`${base}/workflows/${id}/runs`)).json())
        .runs[0];
    const held = await latest();
    expect(held.wait.rateLimit.scope).toBe("resource");
    await expect
      .poll(async () => (await latest()).status, { timeout: 30000 })
      .toBe("succeeded");
    const result = await (await request.get(`${base}/runs/${held.id}`)).json();
    expect(result.events).toContain("waiting");
    expect(result.attempts).toHaveLength(2);
    expect(calls).toBe(2);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
