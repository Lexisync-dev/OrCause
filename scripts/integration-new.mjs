import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { assertKey } from "../packages/sdk/src";

export function scaffold(
  slug,
  root = join(import.meta.dir, "../packages/nodes/src/integrations"),
) {
  if (
    typeof slug !== "string" ||
    !/^[a-z][a-z0-9]*(?:-[a-z][a-z0-9]*)*$/.test(slug) ||
    slug.length > 48
  )
    throw new Error("Expected one kebab-case integration name.");
  const type = slug.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  assertKey(type);
  const title = slug
    .split("-")
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
  const dir = join(root, slug);
  const files = {
    "definition.ts": `import { defineNode } from "@workflow/sdk";

export const definition = defineNode({
  type: "${type}",
  name: "${title}",
  version: 1,
  ports: ["out"],
  properties: [
    {
      key: "message",
      label: "Message",
      type: "string",
      default: "",
      required: true,
    },
  ],
});
`,
    "execute.ts": `import type { NodeExecutor } from "@workflow/engine";
import { implementNode, runNode } from "@workflow/sdk";
import { definition } from "./definition";

export const integration = implementNode(definition, ({ params }) => ({
  out: { message: params.message },
}));

export const execute: NodeExecutor = (ctx) =>
  runNode(integration, ctx, ctx.config);
`,
    "execute.test.mjs": `import { expect, test } from "bun:test";
import { testNode } from "@workflow/sdk";
import { integration } from "./execute";

test("${slug} returns the supplied message", async () => {
  const config = { message: "Hello" };
  const { output, calls } = await testNode(integration, { config });
  expect(output).toEqual({ out: config });
  expect(calls).toHaveLength(0);
  await expect(testNode(integration)).rejects.toThrow();
});
`,
  };
  // Exclusive creation protects existing directories, files and symlinks.
  mkdirSync(dir);
  for (const [filename, content] of Object.entries(files))
    writeFileSync(join(dir, filename), content, { flag: "wx" });
  return dir;
}

if (import.meta.main) {
  try {
    if (process.argv.length !== 3)
      throw new Error("Usage: bun run integration:new <kebab-case-name>");
    const dir = scaffold(process.argv[2]);
    console.log(
      `Created ${dir}\nTest with bun test "${dir}"\nRegistration is explicit. See docs/INTEGRATION_SDK.md.`,
    );
  } catch (error) {
    console.error(
      error.code === "EEXIST"
        ? "Integration already exists. No files overwritten."
        : error.message,
    );
    process.exitCode = 1;
  }
}
