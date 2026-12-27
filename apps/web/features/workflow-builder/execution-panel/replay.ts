import type { PlaygroundResult } from "@workflow/contracts";
import { isActiveStatus } from "../../../lib/executions/run-state";

export type Replay = { result: PlaygroundResult; index: number };

export function replayFrame(
  result?: PlaygroundResult,
  replay?: Replay,
): PlaygroundResult | undefined {
  if (
    !result ||
    !replay ||
    result !== replay.result ||
    isActiveStatus(result.status) ||
    !result.attempts[replay.index] ||
    replay.index === result.attempts.length - 1
  )
    return result;
  return {
    ...result,
    status: "running",
    attempts: result.attempts.slice(0, replay.index + 1),
    output: null,
    errorMessage: null,
    wait: undefined,
  };
}

export function longestStep(attempts: PlaygroundResult["attempts"]) {
  return attempts.reduce(
    (best, step, i) =>
      (step.durationMs ?? 0) > (attempts[best]?.durationMs ?? 0) ? i : best,
    -1,
  );
}
