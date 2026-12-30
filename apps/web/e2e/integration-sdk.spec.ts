import { expect, test } from "@playwright/test";

test("edit an SDK-generated parameter, preserve legacy settings and run on a worker", async ({
  page,
  request,
}) => {
  if (!process.env.WORKFLOW_E2E || !process.env.API_URL)
    throw Error("Use the isolated workspace test script.");
  const base = `${process.env.API_URL}/playground`;
  const draft = {
    name: "SDK collection",
    nodes: [
      { id: "start", kind: "manual", config: { json: '{"items":[3,5,7]}' } },
      { id: "split", kind: "splitOut", config: { value: "items" } },
      {
        id: "take",
        kind: "limit",
        config: { position: "last", count: "1", definitionVersion: "1" },
      },
    ].map((node, i) => ({ ...node, label: node.id, x: i * 240, y: 0 })),
    edges: [
      { source: "start", target: "split", sourcePort: "out" },
      { source: "split", target: "take", sourcePort: "out" },
    ],
  };
  const created = await request.post(`${base}/workflows`, { data: draft });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  const url = `${base}/workflows/${id}`;
  await page.goto(`/builder?workflow=${id}&node=take`);
  const editor = page.getByRole("dialog", { name: "Node editor" });
  const count = editor.getByRole("textbox", { name: "Maximum items" });
  await expect(count).toHaveValue("1");
  await count.fill("2");
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Save workflow").click();
  await button("Publish workflow").click();
  await button("Publish version 1").click();
  await button("Run workflow").click();
  const runs = async () =>
    (await (await request.get(`${url}/runs`)).json()).runs;
  await expect
    .poll(async () => (await runs())[0]?.status, { timeout: 25000 })
    .toBe("succeeded");
  const saved = await (await request.get(url)).json();
  expect(saved.nodes).toContainEqual(
    expect.objectContaining({
      id: "take",
      config: { count: "2", position: "last", definitionVersion: "1" },
    }),
  );
  expect(saved.nodes).toContainEqual(
    expect.objectContaining({ id: "split", config: { value: "items" } }),
  );
  const result = await (
    await request.get(`${base}/runs/${(await runs())[0].id}`)
  ).json();
  expect(result.output.take.out).toEqual({
    count: 2,
    items: [
      { index: 1, json: 5 },
      { index: 2, json: 7 },
    ],
  });
});
