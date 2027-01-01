import { expect, test } from "bun:test";
import { collectDocuments } from "../src/core/document";

test("document results stop reading on overflow", async () => {
  async function* rows() {
    yield { a: 1 };
    yield { a: "x".repeat(60000) };
    throw Error("read too far");
  }
  await expect(collectDocuments(rows(), 2, (x) => x)).rejects.toThrow(
    "Invalid document result",
  );
});
