export const maxCodeBytes = 16 * 1024;
export const codeModes = {
  once: "Once for input",
  each: "For each item",
  all: "All items together",
} as const;
export type CodeMode = keyof typeof codeModes;
export function isCodeMode(value: unknown): value is CodeMode {
  return typeof value === "string" && Object.hasOwn(codeModes, value);
}
