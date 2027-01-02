import { expect, test } from "@playwright/test";

test("Notion page filters survive publication and setup is required", async ({
  page,
  request,
}) => {
  if (!process.env.WORKFLOW_E2E || !process.env.API_URL)
    throw Error("Use isolated test services.");
  const base = `${process.env.API_URL}/playground/workflows`;
  const draft = await request.post(base, {
    data: {
      name: "Notion changes",
      nodes: [
        {
          id: "watch",
          kind: "notionTrigger",
          x: 0,
          y: 0,
          label: "Watch",
          config: { event: "page.content_updated", pageId: "" },
        },
        { id: "end", kind: "output", x: 300, y: 0, label: "End", config: {} },
      ],
      edges: [{ source: "watch", sourcePort: "out", target: "end" }],
    },
  });
  expect(draft.status()).toBe(201);
  const { id } = await draft.json();
  await page.goto(`/builder?workflow=${id}&node=watch`);
  const editor = page.getByRole("dialog", { name: "Node editor" });
  await editor.locator("#setting-event").click();
  await page
    .getByRole("option", { name: "Page restored", exact: true })
    .click();
  const pageId = "11111111-1111-4111-8111-111111111111";
  await editor.locator("#setting-pageId").fill(pageId);
  await editor.getByRole("button", { name: "Done", exact: true }).click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Save workflow").click();
  await button("Publish workflow").click();
  await button("Publish version 1").click();
  await expect(button("Publish version 1")).toBeHidden();
  const graph = await (await request.get(`${base}/${id}`)).json();
  expect(
    graph.nodes.find((n: { id: string }) => n.id === "watch").config,
  ).toMatchObject({ event: "page.undeleted", pageId });
  await page.goto("/");
  await button("Manage triggers for Notion changes").click();
  await expect(button("Activate Notion v1")).toBeDisabled();
});
test("additional Google permissions require explicit selection", async ({
  page,
  baseURL,
}) => {
  await page.goto("/credentials");
  const form = page.locator('form[action="/oauth/start/google"]');
  for (const name of ["Gmail metadata", "Google Drive", "Google Calendar"]) {
    const field = form.getByRole("checkbox", { name, exact: true });
    await expect(field).not.toBeChecked();
    await field.check();
  }
  const data = await form.evaluate((el) =>
    new URLSearchParams(
      Array.from(new FormData(el as HTMLFormElement), ([key, value]) => [
        key,
        String(value),
      ]),
    ).toString(),
  );
  const response = await page.request.post("/oauth/start/google", {
    headers: {
      origin: String(baseURL),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    data,
    maxRedirects: 0,
  });
  const url = new URL(response.headers().location);
  expect(url.searchParams.get("scope")).toBe(
    "openid email https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/gmail.metadata",
  );
});
