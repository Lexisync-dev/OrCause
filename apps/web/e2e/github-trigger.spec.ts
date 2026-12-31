import { expect, test } from "@playwright/test";

for (const poll of [false, true])
  test(`GitHub Trigger saves a ${poll ? "polling" : "webhook"} subscription without contacting GitHub`, async ({
    page,
    request,
  }) => {
    if (!process.env.WORKFLOW_E2E || !process.env.API_URL)
      throw Error("Use isolated test services.");
    const base = `${process.env.API_URL}/playground`;
    const account = poll ? "Issue reader" : "Hook manager";
    const name = poll ? "GitHub polling" : "GitHub change";
    const bot = await request.post(`${base}/credentials`, {
      data: {
        kind: "githubPat",
        name: account,
        secret: `github_pat_${crypto.randomUUID().replaceAll("-", "")}`,
      },
    });
    expect(bot.status()).toBe(201);
    const draft = await request.post(`${base}/workflows`, {
      data: {
        name,
        nodes: [
          {
            id: "hook",
            label: "Event",
            kind: "githubTrigger",
            x: 0,
            y: 0,
            config: {
              credentialId: "",
              repository: "",
              branch: "",
              action: "",
              event: "push",
            },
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
    await select("credentialId", account);
    await editor.locator("#setting-repository").fill("owner/demo");
    await select("event", "Pull request");
    await select("action", "opened");
    await editor.locator("#setting-branch").fill("main");
    if (poll) {
      await select("event", "Issue updates (poll)");
      await expect(editor.locator("#setting-branch")).toHaveCount(0);
      await expect(editor.locator("#setting-action")).toHaveCount(0);
    }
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
      repository: "owner/demo",
      branch: poll ? "" : "main",
      action: poll ? "" : "opened",
      event: poll ? "issue_updates" : "pull_request",
    });
    await page.goto("/");
    await button(`Manage triggers for ${name}`).click();
    if (poll) {
      await expect(button("Activate GitHub v1")).toBeEnabled();
      await expect(
        page.getByText(/Check for issue updates every minute/),
      ).toBeVisible();
      return;
    }
    await expect(button("Activate GitHub v1")).toBeDisabled();
    await expect(page.getByText(/Set WORKFLOW_WEBHOOK_BASE_URL/)).toBeVisible();
  });
