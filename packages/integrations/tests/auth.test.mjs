import { expect, test } from "bun:test";
import { testSlackBot } from "../src";

test("connection test requires bot identity and returns minimal metadata", async () => {
  const run = (body) =>
    testSlackBot("fixture", async () =>
      Response.json({ ok: true, team_id: "T123", user: "hidden", ...body }),
    );
  expect(await run({ bot_id: "B123" })).toEqual({
    connected: true,
    workspaceId: "T123",
  });
  await expect(run({})).rejects.toThrow();
});
