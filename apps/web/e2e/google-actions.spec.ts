import { expect, test } from "@playwright/test";

for (const kind of ["googleSheets", "gmailSend"]) {
  test(`${kind} saves a draft while waiting for service consent`, async ({
    page,
    request,
  }) => {
    if (!process.env.WORKFLOW_E2E || !process.env.API_URL)
      throw Error("Use isolated test services.");
    const base = `${process.env.API_URL}/playground/workflows`;
    const sheet = kind === "googleSheets";
    const draft = await request.post(base, {
      data: {
        name: `${kind} draft`,
        nodes: [
          { id: "start", kind: "manual", config: { json: "{}" } },
          {
            id: "action",
            kind,
            config: {
              definitionVersion: "1",
              credentialId: "",
              valueMode: "fixed",
              value: "",
              ...(sheet
                ? {
                    operation: "read",
                    sheet: "Sheet1",
                    range: "A1:D100",
                    spreadsheetId: "",
                  }
                : { to: "", subject: "" }),
            },
          },
        ].map((n, i) => ({ ...n, label: n.id, x: i * 280, y: 0 })),
        edges: [{ source: "start", target: "action", sourcePort: "out" }],
      },
    });
    expect(draft.status()).toBe(201);
    const { id } = await draft.json();
    await page.goto(`/builder?workflow=${id}&node=action`);
    const editor = page.getByRole("dialog", { name: "Node editor" });
    await expect(
      editor.getByText(/in Credentials to grant access/),
    ).toBeVisible();
    if (sheet) {
      await editor.locator("#setting-spreadsheetId").fill("demo-sheet-123");
      await expect(editor.locator("#setting-value")).toHaveCount(0);
      await editor.locator("#setting-operation").click();
      await page
        .getByRole("option", { name: "Append rows", exact: true })
        .click();
    } else {
      await editor.locator("#setting-to").fill("ops@example.org");
      await editor.locator("#setting-subject").fill("Test");
    }
    const value = sheet ? '[["Order",42]]' : "Ready";
    await editor.locator("#setting-value").fill(value);
    await editor.getByRole("button", { name: "Done", exact: true }).click();
    await page
      .getByRole("button", { name: "Save workflow", exact: true })
      .click();
    await expect
      .poll(
        async () =>
          (await (await request.get(`${base}/${id}`)).json()).nodes.find(
            (n: { id: string }) => n.id === "action",
          ).config,
      )
      .toMatchObject({
        value,
        credentialId: "",
        ...(sheet
          ? { operation: "append", spreadsheetId: "demo-sheet-123" }
          : { to: "ops@example.org", subject: "Test" }),
      });
  });
}
