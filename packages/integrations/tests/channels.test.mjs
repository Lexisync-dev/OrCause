import { expect, test } from "bun:test";
import { listSlackChannels } from "../src";

test("paginate joined channels without disclosing provider metadata", async () => {
  const result = await listSlackChannels(
    "fixture",
    true,
    "page+2=",
    async (url, options) => {
      expect(options.method).toBe("GET");
      expect(new URL(url).searchParams.get("cursor")).toBe("page+2=");
      expect(new URL(url).searchParams.get("types")).toBe("private_channel");
      const channel = { id: "G12345678", name: "sales", is_member: true };
      return Response.json({
        ok: true,
        channels: [
          channel,
          { ...channel, is_member: false },
          { ...channel, is_archived: true },
        ],
        response_metadata: { next_cursor: "next" },
      });
    },
  );
  expect(result).toEqual({
    channels: [{ id: "G12345678", name: "sales" }],
    next: "next",
  });
});
