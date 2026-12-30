import { expect, test } from "bun:test";
import { githubPolicy, quotaTransport } from "../src";

test("transport blocks before dispatch and observes real responses without retry", async () => {
  let sent = 0,
    cooled = 0;
  const policy = githubPolicy("account", "write");
  const guard = quotaTransport(
    {
      acquire: async () =>
        sent ? { allowed: false, retryAfterMs: 1000 } : { allowed: true },
      cool: async () => {
        cooled++;
      },
    },
    policy,
    async () => {
      sent++;
      return new Response(null, { status: 429 });
    },
  );
  await guard("fixture", {});
  await guard("fixture", {});
  expect(sent).toBe(1);
  expect(cooled).toBe(1);
});
