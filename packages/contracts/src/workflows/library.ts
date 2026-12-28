import { z } from "zod";

const entry = z.strictObject({ id: z.uuid(), revision: z.int().positive() });
export const libraryChange = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.enum(["archive", "restore"]),
    entries: z.array(entry).min(1).max(500),
  }),
  z.strictObject({
    action: z.literal("organize"),
    entries: z
      .array(
        entry.extend({
          organization: z.strictObject({
            revision: z.int().nonnegative(),
            folder: z.string().trim().max(60),
            tags: z.array(z.string().trim().min(1).max(60)).max(12),
            favorite: z.boolean(),
          }),
        }),
      )
      .min(1)
      .max(500),
  }),
]);
export type LibraryChange = z.infer<typeof libraryChange>;
export type ArchivedWorkflow = {
  id: string;
  name: string;
  revision: number;
  archivedAt: string;
};
