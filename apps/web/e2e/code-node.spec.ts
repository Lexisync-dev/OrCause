import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

async function setup() {
  if (!process.env.WORKFLOW_E2E || !process.env.API_URL)
    throw Error("Use the isolated workspace test script.");
  const { draft } = JSON.parse(
    await readFile("../../docs/examples/code-node.json", "utf8"),
  );
  return { draft, base: `${process.env.API_URL}/playground` };
}
test("edit JavaScript, inspect rollback-only tests, then publish and run on a worker", async ({
  page,
  request,
}) => {
  const { draft, base } = await setup();
  const response = await request.post(`${base}/workflows`, { data: draft });
  expect(response.status()).toBe(201);
  const { id } = await response.json();
  await page.goto(`/builder?workflow=${id}&node=calculate`);
  const editor = page.getByRole("dialog", { name: "Node editor" });
  const source = editor.getByRole("textbox", {
    name: "JavaScript",
    exact: true,
  });
  await expect(source).toContainText("totalCents");
  const change = async (text: string) => {
    await source.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.insertText(text);
    await expect(source).toContainText(text);
  };
  const output = editor.getByRole("region", { name: "Output", exact: true });
  const runTest = editor.getByRole("button", { name: "Test through node" });
  await change("return +;");
  await expect(editor.getByText(/Check syntax on line 1/)).toBeVisible();
  await change('throw Error("private message");');
  await runTest.click();
  await expect(output.getByRole("alert")).toContainText("CODE_RUNTIME");
  await expect(output).not.toContainText("private message");
  await change("return { adjusted: $json.unitCents * $json.quantity + 7 };");
  await runTest.click();
  await expect(output).toContainText("Path test · succeeded");
  await expect(output).toContainText("1057");
  const runs = async () =>
    (await (await request.get(`${base}/workflows/${id}/runs`)).json()).runs;
  expect(await runs()).toHaveLength(0);
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Save workflow").click();
  await button("Publish workflow").click();
  await button("Publish version 1").click();
  await button("Run workflow").click();
  await expect
    .poll(async () => (await runs())[0]?.status, { timeout: 25000 })
    .toBe("succeeded");
  const result = await (
    await request.get(`${base}/runs/${(await runs())[0].id}`)
  ).json();
  expect(result.output.receipt.out).toEqual({ adjusted: 1057 });
});

test("collection previews share a budget, route safe failures and recover after timeout", async ({
  request,
}) => {
  const { base } = await setup();
  const preview = async (source: string, onError = "stop") => {
    const link = (a: string, b: string, sourcePort = "out") => ({
      source: a,
      target: b,
      sourcePort,
    });
    const data = {
      nodes: [
        { id: "start", kind: "manual", config: { json: '{"items":[3,5,7]}' } },
        { id: "split", kind: "splitOut", config: { value: "items" } },
        {
          id: "map",
          kind: "code",
          config: { mode: "each", source: "return $json + $index;" },
        },
        {
          id: "reduce",
          kind: "code",
          config: { mode: "all", source, onError },
        },
        { id: "result", kind: "output", config: {} },
        ...(onError === "route"
          ? [{ id: "failed", kind: "output", config: {} }]
          : []),
      ],
      edges: [
        link("start", "split"),
        link("split", "map"),
        link("map", "reduce"),
        link("reduce", "result"),
        ...(onError === "route" ? [link("reduce", "failed", "error")] : []),
      ],
    };
    const response = await request.post(`${base}/execute`, { data });
    expect(response.ok()).toBeTruthy();
    return response.json();
  };
  expect((await preview("while(true){}")).errorMessage).toContain(
    "CODE_TIMEOUT",
  );
  const handled = await preview('throw Error("private message");', "route");
  expect(handled.output.failed.out.error.code).toBe("CODE_RUNTIME");
  expect(JSON.stringify(handled)).not.toContain("private message");
  expect((await preview("return $items.reverse();")).output.result.out).toEqual(
    {
      count: 3,
      items: [
        { index: 0, json: 9 },
        { index: 1, json: 6 },
        { index: 2, json: 3 },
      ],
    },
  );
});

test("cancel a running worker job without committing a late result", async ({
  request,
}) => {
  const { draft, base } = await setup();
  draft.nodes[1].config.source = "while(true){}";
  const created = await request.post(`${base}/workflows`, { data: draft });
  const { id, revision, versionId } = await created.json();
  const published = await request.post(`${base}/workflows/${id}/publish`, {
    data: { revision },
  });
  expect(published.ok()).toBeTruthy();
  const { runId } = await (
    await request.post(`${base}/versions/${versionId}/runs`, { data: {} })
  ).json();
  const status = async () =>
    await (await request.get(`${base}/runs/${runId}`)).json();
  await expect
    .poll(
      async () =>
        (await status()).attempts.find(
          (a: { nodeKey: string }) => a.nodeKey === "calculate",
        )?.status,
      { intervals: [50], timeout: 8000 },
    )
    .toBe("running");
  const cancelled = await request.post(
    `${base}/workflows/${id}/runs/${runId}/cancel`,
  );
  expect(cancelled.ok()).toBeTruthy();
  await expect.poll(async () => (await status()).status).toBe("cancelled");
  // A cancelled DB row alone cannot prove that the worker interrupted the guest.
  const log = process.env.WORKFLOW_E2E_WORKER_LOG;
  if (!log) throw Error("Run through the isolated test harness.");
  await expect
    .poll(
      async () => {
        const lines = (await readFile(log, "utf8")).split("\n");
        return lines.some((line) => {
          if (!line.includes("sandbox.execute") || !line.includes(runId))
            return false;
          try {
            const record = JSON.parse(line);
            return (
              record.runId === runId &&
              record.event === "sandbox.execute" &&
              record.status === "cancelled"
            );
          } catch {
            return false;
          }
        });
      },
      { timeout: 5000 },
    )
    .toBe(true);
  // Wait for a second job to reach its deadline, then recheck the first run.
  const { runId: second } = await (
    await request.post(`${base}/versions/${versionId}/runs`, { data: {} })
  ).json();
  await expect
    .poll(
      async () =>
        (await (await request.get(`${base}/runs/${second}`)).json())
          .errorMessage,
    )
    .toContain("CODE_TIMEOUT");
  expect((await status()).status).toBe("cancelled");
});
