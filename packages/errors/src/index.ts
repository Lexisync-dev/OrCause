// Only this explicit workflow-authored error may cross the executor boundary.
export class WorkflowStop extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message.trim());
    if (
      !/^[A-Z][A-Z0-9_]{0,47}$/.test(code) ||
      !this.message ||
      this.message.length > 500 ||
      /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(this.message)
    )
      throw new TypeError("Invalid workflow error");
  }
}
// A fixed, safe message for an expired checkpoint. Handler exceptions stay private.
export const webhookTimeout: WorkflowStop = Object.freeze(
  new WorkflowStop(
    "WEBHOOK_TIMEOUT",
    "No callback arrived before the deadline.",
  ),
);
const local = new Set([
  "set",
  "math",
  "splitOut",
  "filter",
  "sort",
  "limit",
  "removeDuplicates",
  "groupBy",
  "flatten",
  "dateTime",
  "text",
  "aggregate",
  "append",
  "join",
  "merge",
]);
export function supportsPolicy(kind: string) {
  return (
    local.has(kind) ||
    kind === "code" ||
    kind === "httpRequest" ||
    kind === "slackSend" ||
    kind === "subWorkflow"
  );
}
export function supportsRetry(kind: string) {
  return local.has(kind);
}
export const policyDefaults = {
  onError: "stop",
  retries: "0",
  retryDelay: "1",
  backoff: "fixed",
} as const;
export function readPolicy(kind: string, config: Record<string, unknown>) {
  if (!supportsPolicy(kind)) return;
  const {
    onError = "stop",
    retries = "0",
    retryDelay = "1",
    backoff = "fixed",
  } = config;
  if (
    (onError !== "stop" && onError !== "continue" && onError !== "route") ||
    typeof retries !== "string" ||
    !/^[0-5]$/.test(retries) ||
    (retries !== "0" && !supportsRetry(kind)) ||
    typeof retryDelay !== "string" ||
    !/^([0-9]|[1-9][0-9]{1,3})$/.test(retryDelay) ||
    Number(retryDelay) > 3600 ||
    (backoff !== "fixed" && backoff !== "exponential")
  )
    return;
  return {
    onError,
    retries: Number(retries),
    delayMs: (failedAttempt: number) =>
      1000 *
      Number(retryDelay) *
      (backoff === "fixed" ? 1 : 2 ** (failedAttempt - 1)),
  };
}

export const codeMessages = {
  CODE_COLLECTION:
    "Connect a collection from Split Out or another collection node.",
  CODE_ARRAY:
    "Return an array of up to 1,000 items within the collection size limit.",
  CODE_INPUT: "Use valid JSON input up to 256 KiB and code up to 16 KiB.",
  CODE_SYNTAX: "Check the JavaScript syntax in the Code node.",
  CODE_RUNTIME: "JavaScript threw an error. Check the input and field names.",
  CODE_OUTPUT: "Return a JSON value up to 256 KiB and 12 levels deep.",
  CODE_TIMEOUT: "Code exceeded the execution deadline.",
  CODE_LIMIT: "Code exceeded the runner's resource limits.",
  CODE_CANCELLED: "Code execution was cancelled.",
  CODE_BUSY: "All code runner slots are busy. Try again shortly.",
  CODE_UNAVAILABLE:
    "Could not reach the code runner. Check the runner service.",
} as const;

// Only fixed public failures can be surfaced in workflow history.
const stops = new Map(
  Object.entries(codeMessages).map(([code, msg]) => [
    code,
    Object.freeze(new WorkflowStop(code, msg)),
  ]),
);
export function codeFailure(code: keyof typeof codeMessages) {
  const stop = stops.get(code);
  if (!stop) throw new TypeError("Invalid code failure.");
  return stop;
}
export function isCodeFailure(error: unknown): error is WorkflowStop {
  return error instanceof WorkflowStop && stops.get(error.code) === error;
}
