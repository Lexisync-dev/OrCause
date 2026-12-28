import { z } from "zod";
export const resourceKinds = [
  "workflow",
  "run",
  "node",
  "credential",
  "template",
] as const;
export type ResourceKind = (typeof resourceKinds)[number];
export const searchRequest = z.strictObject({
  scope: z.enum([...resourceKinds, "all"]),
  term: z
    .string()
    .max(80)
    .trim()
    .refine((v) => !v.includes("\u0000")),
});
export type SearchRequest = z.infer<typeof searchRequest>;
export type SearchMatch = {
  kind: ResourceKind;
  id: string;
  label: string;
  hint: string;
  owner: string | null;
  version: number | null;
};
