import type { NodeContext, Outputs } from "@workflow/engine";
import { codeFailure } from "@workflow/errors";
import { ItemError, readCollection, splitOut } from "@workflow/items";
import { type Job, type Result, runCode } from "@workflow/sandbox";
import { isCodeMode } from "@workflow/types";

export async function execute(
  ctx: NodeContext,
  socket?: string,
  send: (
    job: Job,
    socket: string | undefined,
    signal?: AbortSignal,
  ) => Promise<Result> = runCode,
): Promise<Outputs> {
  const { source, mode } = ctx.config;
  if (
    typeof source !== "string" ||
    !isCodeMode(mode) ||
    ctx.inputs.length !== 1
  )
    throw codeFailure("CODE_INPUT");
  const raw = ctx.inputs[0].value;
  let rows: ReturnType<typeof readCollection>["items"] | undefined;
  try {
    rows = mode === "once" ? undefined : readCollection(raw).items;
  } catch (error) {
    if (error instanceof ItemError) throw codeFailure("CODE_COLLECTION");
    throw error;
  }
  // One job and one resource budget, including for a full collection.
  const input = rows
    ? mode === "all"
      ? rows.map((row) => row.json)
      : rows
    : raw;
  const result = await send(
    { version: 1, source, mode, input },
    socket,
    ctx.signal,
  );
  if (!result.ok) throw codeFailure(result.code);
  const { value } = result;
  if (!rows) return { out: value };
  if (!Array.isArray(value)) throw codeFailure("CODE_ARRAY");
  try {
    if (mode === "all") return { out: splitOut(value) };
    if (rows.length !== value.length) throw codeFailure("CODE_ARRAY");
    return {
      out: readCollection({
        count: rows.length,
        items: rows.map(({ index }, i) => ({ index, json: value[i] })),
      }),
    };
  } catch (error) {
    if (error instanceof ItemError) throw codeFailure("CODE_ARRAY");
    throw error;
  }
}
