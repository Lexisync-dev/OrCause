import { expect, test } from "bun:test";
import { providerJson, providerSignal } from "../src/core/json";

test("bounded provider responses reject reflected credentials and oversized streams", async () => {
  for (const value of [{ nested: ["private-fixture"] }, "a".repeat(1048576)])
    await expect(
      providerJson(Response.json(value), "private-fixture"),
    ).rejects.toThrow();
  expect(providerSignal(AbortSignal.abort()).aborted).toBe(true);
});
