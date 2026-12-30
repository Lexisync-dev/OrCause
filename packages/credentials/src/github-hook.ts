import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { LOCAL_WORKSPACE_ID } from "@workflow/database";
import { Keyring } from "./keyring";

type HookKey = { id: string; keyId: string; ciphertext: Buffer };
function binding(id: string) {
  return {
    id,
    workspaceId: LOCAL_WORKSPACE_ID,
    revision: 1,
    kind: "githubHook" as const,
  };
}
function keys() {
  const config = process.env.WORKFLOW_CREDENTIAL_KEYS;
  if (!config) throw Error("Credential encryption required.");
  return new Keyring(config);
}
export function createHookKey(id: string) {
  return keys().seal(binding(id), randomBytes(32).toString("hex"));
}
export function withHookSecret<T>(
  row: HookKey,
  work: (secret: string) => T,
): T {
  const key = keys().open({
    ...binding(row.id),
    keyId: row.keyId,
    ciphertext: row.ciphertext,
  });
  return work(key);
}
export function verifyGithubHook(row: HookKey, raw: Buffer, signature: string) {
  if (!/^sha256=[a-f0-9]{64}$/.test(signature)) return false;
  return withHookSecret(row, (secret) =>
    timingSafeEqual(
      createHmac("sha256", secret).update(raw).digest(),
      Buffer.from(signature.slice(7), "hex"),
    ),
  );
}
