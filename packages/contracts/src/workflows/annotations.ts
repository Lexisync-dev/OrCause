import type { CanvasAnnotation } from "@workflow/types";
import { z } from "zod";

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/);
const color = z.enum(["amber", "mint", "sky", "rose", "violet"]);
const coordinate = z.number().min(-1e7).max(1e7);
const text = z
  .string()
  .refine(
    (value) => !value.includes("\0") && !/[\uD800-\uDFFF]/u.test(value),
    "Invalid annotation text.",
  );
export const CanvasAnnotationsSchema = z
  .array(
    z.discriminatedUnion("type", [
      z.strictObject({
        type: z.literal("note"),
        id,
        color,
        text: text.max(2000),
        x: coordinate,
        y: coordinate,
        width: z.number().min(200).max(900),
        height: z.number().min(120).max(800),
      }),
      z.strictObject({
        type: z.literal("group"),
        id,
        color,
        title: text.max(80),
        extraWidth: z.number().min(0).max(2000).optional(),
        extraHeight: z.number().min(0).max(2000).optional(),
        nodeIds: z.array(id).min(2).max(40),
      }),
    ]),
  )
  .max(40)
  .refine((items) => {
    const ids = items.map((item) => item.id);
    return (
      new Set(ids).size === ids.length &&
      validGroupMembership(
        items.flatMap((item) => (item.type === "group" ? [item.nodeIds] : [])),
      )
    );
  }, "Use unique IDs. Groups may be nested, but cannot overlap partially or have identical members.");

// Group hierarchy follows strict containment. Existing flat groups keep their shape.
export function validGroupMembership(groups: string[][]) {
  return groups.every((ids, index) => {
    const members = new Set(ids);
    if (members.size !== ids.length) return false;
    return groups.slice(0, index).every((other) => {
      const shared = other.filter((id) => members.has(id)).length;
      return (
        !shared ||
        (ids.length !== other.length &&
          shared === Math.min(ids.length, other.length))
      );
    });
  });
}

export function pruneGroups(
  items: CanvasAnnotation[],
  nodes: { id: string }[],
): CanvasAnnotation[] {
  const ids = new Set(nodes.map((n) => n.id));
  // Removing a node can make a parent and child identical. Keep the more specific frame.
  const seen = new Map<string, number>();
  for (const item of items)
    if (item.type === "group") {
      const key = item.nodeIds
        .filter((id) => ids.has(id))
        .sort()
        .join(",");
      seen.set(key, Math.min(seen.get(key) ?? Infinity, item.nodeIds.length));
    }
  const result: CanvasAnnotation[] = [];
  for (const item of items) {
    if (item.type === "note") {
      result.push(item);
      continue;
    }
    const nodeIds = item.nodeIds.filter((id) => ids.has(id));
    const key = [...nodeIds].sort().join(",");
    if (nodeIds.length < 2 || seen.get(key) !== item.nodeIds.length) continue;
    seen.delete(key);
    result.push({ ...item, nodeIds });
  }
  return result;
}
