import { expect, test } from "bun:test";
import { notionDriver } from "../src/notion/client";

test("Notion confines reads and appends to approved pages, projects text and encodes cursors", async () => {
  const prev = process.env.WORKFLOW_NOTION_TARGETS;
  const page = crypto.randomUUID(),
    id = page.replaceAll("-", ""),
    secret = "notes:ntn_example_fixture_token";
  const configure = (allowAppend: boolean) => {
    process.env.WORKFLOW_NOTION_TARGETS = JSON.stringify([
      { id: "notes", pages: [page], allowAppend },
    ]);
  };
  configure(false);
  const calls: string[] = [];
  const driver = notionDriver(async (url, init) => {
    expect(new Headers(init.headers).get("Notion-Version")).toBe("2025-09-03");
    calls.push(url);
    if (url.includes("/pages/"))
      return Response.json({
        object: "page",
        id: page,
        url: "fixture",
        last_edited_time: "now",
        properties: {
          Name: { type: "title", title: [{ plain_text: "Orders" }] },
          Private: { secret: "hidden" },
        },
      });
    if (init.method === "PATCH")
      expect(
        JSON.parse(String(init.body)).children[0].paragraph.rich_text[0].text
          .content,
      ).toEqual("received");
    else
      expect(new URL(url).searchParams.get("start_cursor")).toBe("test&more");
    return Response.json({
      object: "list",
      next_cursor: null,
      results: [
        {
          object: "block",
          type: "paragraph",
          has_children: false,
          id: page,
          paragraph: { rich_text: [{ plain_text: "item" }] },
        },
      ],
    });
  });
  const signal = AbortSignal.timeout(1000);
  const run = (op: string, p = page) =>
    driver.run(
      secret,
      op,
      { page: p, text: "received", cursor: "test&more" },
      signal,
    );
  try {
    await expect(run("append")).rejects.toThrow();
    await expect(run("page", crypto.randomUUID())).rejects.toThrow();
    expect(calls).toHaveLength(0);
    await driver.test(secret, signal);
    expect(await run("page", id)).toEqual({
      id,
      title: "Orders",
      url: "fixture",
      editedAt: "now",
    });
    expect(await run("blocks")).toMatchObject({ blocks: [{ text: "item" }] });
    configure(true);
    expect(await run("append")).toEqual({ page: id, blockId: id });
    expect(calls).toHaveLength(4);
  } finally {
    if (prev === undefined) delete process.env.WORKFLOW_NOTION_TARGETS;
    else process.env.WORKFLOW_NOTION_TARGETS = prev;
  }
});
