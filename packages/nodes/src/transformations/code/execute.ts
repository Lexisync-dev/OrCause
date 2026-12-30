import type { NodeContext, Outputs } from "@workflow/engine";
import { codeFailure } from "@workflow/errors";
import { runCode } from "@workflow/sandbox";

export async function execute(
  ctx: NodeContext,
  socket?: string,
): Promise<Outputs> {
  const { source, mode } = ctx.config;
  if (typeof source !== "string" || mode !== "once" || ctx.inputs.length !== 1)
    throw codeFailure("CODE_INPUT");
  const result = await runCode(
    { version: 1, source, mode, input: ctx.inputs[0].value },
    socket,
    ctx.signal,
  );
  if (!result.ok) throw codeFailure(result.code);
  return { out: result.value };
}
