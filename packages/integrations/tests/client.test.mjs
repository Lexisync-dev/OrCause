import { expect, test } from "bun:test";
import { slackClient } from "../src";

test("fixed origin, abort, provider failure and credential reflection", async () => {
  let calls = 0;
  const call = slackClient("fixture", async (url, options) => {
    calls++;
    expect(url).toBe("https://slack.com/api/auth.test");
    expect(options.headers.Authorization).toBe("Bearer fixture");
    expect(options.redirect).toBe("error");
    return Response.json({ ok: true });
  });
  await call("auth.test");
  await expect(call("elsewhere")).rejects.toThrow();
  await expect(call("auth.test", {}, AbortSignal.abort())).rejects.toThrow();
  expect(calls).toBe(1);
  for (const body of [{ ok: false }, { ok: true, message: "fixture" }])
    await expect(
      slackClient("fixture", async () => Response.json(body))("auth.test"),
    ).rejects.toThrow();
});
