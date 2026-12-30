import type { Json } from "@workflow/types";

export type { Json } from "@workflow/types";

export interface Identity {
  readonly type: string;
  readonly version: number;
  readonly name: string;
}

export interface ExecutionInput {
  readonly runId: string;
  readonly nodeKey: string;
  readonly attempt: number;
  readonly input: Json;
  readonly inputs: readonly { port: string; source: string; value: Json }[];
  readonly signal?: AbortSignal;
}

export function assertKey(key: string): void {
  if (
    typeof key !== "string" ||
    !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(key) ||
    Object.hasOwn(Object.prototype, key) ||
    key === "prototype"
  )
    throw new TypeError("Invalid SDK key.");
}

export function assertIdentity({ type, version, name }: Identity) {
  if (
    typeof type !== "string" ||
    type.length > 128 ||
    typeof name !== "string" ||
    !name.trim()
  )
    throw new TypeError("Invalid SDK identity.");
  for (const part of type.split(".")) assertKey(part);
  if (!Number.isSafeInteger(version) || version < 1)
    throw new TypeError("Invalid SDK version.");
}
