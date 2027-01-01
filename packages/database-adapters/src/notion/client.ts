import type { Json } from "@workflow/contracts";
import { z } from "zod";
import {
  approvedTarget,
  type Driver,
  profile,
  profileId,
} from "../core/connector";
import { requestJson, type Transport } from "../core/http";

const pageId = z
  .string()
  .regex(/^(?:[0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i)
  .transform((id) => id.replaceAll("-", "").toLowerCase());
const schema = z.strictObject({
  id: profileId,
  pages: z.array(pageId).min(1).max(50),
  allowAppend: z.boolean().default(false),
});
export function notionTargetConfigured(id: string) {
  try {
    approvedTarget(process.env.WORKFLOW_NOTION_TARGETS, schema, id);
    return true;
  } catch {
    return false;
  }
}
function connection(secret: string) {
  const p = profile(process.env.WORKFLOW_NOTION_TARGETS, schema, secret);
  z.string()
    .regex(/^(?:ntn_|secret_)[a-zA-Z0-9_-]{16,200}$/)
    .parse(p.password);
  return p;
}
const rich = z
  .array(z.object({ plain_text: z.string() }))
  .transform((parts) => parts.map((p) => p.plain_text).join(""));
const pageSchema = z.object({
  object: z.literal("page"),
  id: pageId,
  url: z.string(),
  last_edited_time: z.string(),
  properties: z.record(z.string(), z.unknown()),
});
const title = z.object({ type: z.literal("title"), title: rich });
const blocks = z.object({
  object: z.literal("list"),
  next_cursor: z.string().nullable(),
  results: z
    .array(
      z.looseObject({
        object: z.literal("block"),
        id: pageId,
        type: z.string(),
        has_children: z.boolean(),
      }),
    )
    .max(20),
});
export function notionDriver(send?: Transport): Driver {
  return {
    validate: connection,
    async test(secret, signal) {
      await this.run(
        secret,
        "page",
        { page: connection(secret).target.pages[0] },
        signal,
      );
    },
    async run(secret, op, input, signal): Promise<Json> {
      const { target, password } = connection(secret);
      const page = pageId.parse(input.page);
      if (!target.pages.includes(page)) throw Error();
      const call = (path: string, body?: object) =>
        requestJson(
          send ?? fetch,
          "https://api.notion.com/v1/" + path,
          {
            signal,
            method: body ? "PATCH" : "GET",
            headers: {
              "Notion-Version": "2025-09-03",
              Authorization: "Bearer " + password,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(body),
          },
          password,
        );
      if (op === "page") {
        const data = pageSchema.parse(await call("pages/" + page));
        if (data.id !== page) throw Error();
        const name = Object.values(data.properties)
          .map((p) => title.safeParse(p))
          .find((p) => p.success)?.data?.title;
        return {
          id: page,
          title: name ?? null,
          url: data.url,
          editedAt: data.last_edited_time,
        };
      }
      const path = "blocks/" + page + "/children";
      if (op === "blocks") {
        const query = new URLSearchParams({
          page_size: String(
            z
              .int()
              .min(1)
              .max(20)
              .parse(input.limit ?? 10),
          ),
        });
        if (input.cursor)
          query.set("start_cursor", z.string().max(1024).parse(input.cursor));
        const list = blocks.parse(await call(path + "?" + query));
        return {
          cursor: list.next_cursor,
          blocks: list.results.map((block) => {
            const body = z
              .object({ rich_text: rich })
              .safeParse(block[block.type]);
            return {
              id: block.id,
              type: block.type,
              hasChildren: block.has_children,
              text: body.success ? body.data.rich_text : null,
            };
          }),
        };
      }
      if (op !== "append" || !target.allowAppend) throw Error();
      const content = z.string().trim().min(1).max(2000).parse(input.text);
      const result = blocks.parse(
        await call(path, {
          children: [
            {
              object: "block",
              type: "paragraph",
              paragraph: { rich_text: [{ type: "text", text: { content } }] },
            },
          ],
        }),
      );
      if (result.results.length !== 1) throw Error();
      return { page, blockId: result.results[0].id };
    },
  };
}
export const notion = notionDriver();
