// Only validated workflow messages and fixed public failures cross the executor boundary.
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
    kind === "github" ||
    kind === "rabbitmq" ||
    kind === "kafka" ||
    kind === "s3" ||
    kind === "discord" ||
    kind === "notion" ||
    kind === "telegram" ||
    kind === "redis" ||
    kind === "mongodb" ||
    kind === "mysql" ||
    kind === "postgres" ||
    kind === "googleDrive" ||
    kind === "googleSheets" ||
    kind === "gmailSend" ||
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

export const githubFailures = {
  auth: Object.freeze(
    new WorkflowStop(
      "GITHUB_AUTH",
      "Reconnect the GitHub personal access token.",
    ),
  ),
  scope: Object.freeze(
    new WorkflowStop(
      "GITHUB_SCOPE",
      "Check GitHub permissions and organization access.",
    ),
  ),
  missing: Object.freeze(
    new WorkflowStop(
      "GITHUB_NOT_FOUND",
      "Check the GitHub repository, resource and token access.",
    ),
  ),
  invalid: Object.freeze(
    new WorkflowStop(
      "GITHUB_INVALID",
      "Check GitHub parameters, branches and existing pull requests.",
    ),
  ),
  limit: Object.freeze(
    new WorkflowStop(
      "GITHUB_RATE_LIMIT",
      "GitHub rate limit reached. Wait before running again.",
    ),
  ),
  failed: Object.freeze(
    new WorkflowStop(
      "GITHUB_FAILED",
      "GitHub request failed. Check for existing changes before rerunning.",
    ),
  ),
};
export function isGithubFailure(error: unknown): error is WorkflowStop {
  return (
    error instanceof WorkflowStop &&
    Object.values(githubFailures).some((f) => f === error)
  );
}
const slackMessages = {
  SLACK_AUTH: "Check the Slack bot token and reconnect the credential.",
  SLACK_SCOPE: "Grant the Slack app the required scope and reinstall it.",
  SLACK_CHANNEL:
    "Check the channel ID and invite the bot to an active channel.",
  SLACK_RATE_LIMIT: "Slack rate limit reached. Wait before starting a new run.",
  SLACK_FAILED: "Slack operation failed. Verify delivery before running again.",
} as const;
const slackStops = new Map(
  Object.entries(slackMessages).map(([code, message]) => [
    code,
    Object.freeze(new WorkflowStop(code, message)),
  ]),
);
export function slackFailure(code: keyof typeof slackMessages) {
  const stop = slackStops.get(code);
  if (!stop) throw new TypeError("Unknown Slack error.");
  return stop;
}
export function isSlackFailure(error: unknown): error is WorkflowStop {
  return error instanceof WorkflowStop && slackStops.get(error.code) === error;
}
export function isPublicFailure(error: unknown): error is WorkflowStop {
  return (
    isCodeFailure(error) || isSlackFailure(error) || isGithubFailure(error)
  );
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
