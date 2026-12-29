import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

test("approve in Results and reject a fresh review in History", async ({
  page,
  request,
}) => {
  if (!process.env.WORKFLOW_E2E || !process.env.API_URL)
    throw Error("Use the isolated workspace test script.");
  const base = `${process.env.API_URL}/playground`;
  const { draft } = JSON.parse(
    await readFile("../../docs/examples/human-approval.json", "utf8"),
  );
  const res = await request.post(`${base}/workflows`, { data: draft });
  expect(res.status()).toBe(201);
  const { id, versionId } = await res.json();
  await page.goto(`/builder?workflow=${id}`);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await expect(button("Test workflow")).toBeDisabled();
  await button("Publish workflow").click();
  await button("Publish version 1").click();
  const review = page.getByRole("region", { name: "Human approval" });
  for (const approval of [true, false]) {
    await button("Run workflow").click();
    await expect(review).toContainText("Release this order for shipping?", {
      timeout: 15000,
    });
    if (!approval)
      await page.getByRole("tab", { name: "History", exact: true }).click();
    await expect(review).toContainText("ORD-1042");
    await button(approval ? "Approve" : "Reject").click();
    await review
      .getByLabel("Comment (optional)")
      .fill(approval ? "Verified order" : "Address missing");
    await button(approval ? "Confirm approval" : "Confirm rejection").click();
    await expect(review).toHaveCount(0);
    const path = `${base}/workflows/${id}/runs`;
    await expect
      .poll(
        async () => {
          const { runs } = await (await request.get(path)).json();
          return runs[0]?.status;
        },
        { timeout: 25000 },
      )
      .toBe("succeeded");
    const { runs } = await (await request.get(path)).json();
    const result = await (
      await request.get(`${base}/runs/${runs[0].id}`)
    ).json();
    const decision = approval ? "approved" : "rejected";
    expect(Object.keys(result.output)).toEqual([decision]);
    expect(result.output[decision].out).toMatchObject({
      input: { orderId: "ORD-1042" },
      decidedBy: "local",
      comment: approval ? "Verified order" : "Address missing",
      decision,
    });
    await expect(button("Run workflow")).toBeEnabled();
  }
  const queued = await request.post(`${base}/versions/${versionId}/runs`, {
    data: {},
  });
  const { runId } = await queued.json();
  const status = async () =>
    (await (await request.get(`${base}/runs/${runId}`)).json()).status;
  await expect.poll(status).toBe("waiting");
  await page.goto("/notifications");
  await page
    .getByRole("link", { name: /Approval required · Review order/ })
    .click();
  await expect(page).toHaveURL(new RegExp(runId));
  await review.getByRole("button", { name: "Approve", exact: true }).click();
  await review.getByRole("button", { name: "Confirm approval" }).click();
  await expect.poll(status, { timeout: 25000 }).toBe("succeeded");
});
