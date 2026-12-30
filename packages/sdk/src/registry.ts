import { assertIdentity, type Identity } from "./contracts";

export function createRegistry<T extends Identity>(entries: readonly T[]) {
  const versions = new Map<string, Map<number, T>>();
  const latest = new Map<string, T>();
  for (const entry of entries) {
    assertIdentity(entry);
    const { type, version } = entry;
    const group = versions.get(type) ?? new Map<number, T>();
    if (group.has(version))
      throw new Error(`Duplicate registration for ${type} v${version}.`);
    group.set(version, entry);
    versions.set(type, group);
    if ((latest.get(type)?.version ?? 0) < version) latest.set(type, entry);
  }
  return Object.freeze({
    list: () => Array.from(latest.values()),
    get: (type: string, version: number) => versions.get(type)?.get(version),
    latest: (type: string) => latest.get(type),
  });
}

export function indexDefinitions<T extends Record<string, Identity>>(
  entries: T,
) {
  for (const [key, item] of Object.entries(entries)) {
    assertIdentity(item);
    if (item.type !== key)
      throw new Error("Definition key must match its type.");
  }
  return Object.freeze(entries);
}

type Capability = "preview" | "retry" | "replay";
export function bindExecutors<K extends string, E>(
  definitions: Record<K, Identity>,
  bindings: Record<K, readonly [E, ...Capability[]]>,
) {
  const kinds = Object.keys(definitions) as K[];
  if (
    kinds.length !== Object.keys(bindings).length ||
    kinds.some(
      (k) =>
        !Object.hasOwn(bindings, k) || typeof bindings[k][0] !== "function",
    )
  )
    throw new Error("Executor and definition registries must match.");
  const enabled = (capability: Capability) =>
    kinds.filter((k) => bindings[k].slice(1).includes(capability));
  const handlers = (keys: K[]) =>
    Object.fromEntries(keys.map((k) => [k, bindings[k][0]]));
  return {
    handlers: handlers(kinds) as Record<K, E>,
    previewHandlers: handlers(enabled("preview")),
    retryableKinds: new Set<string>(enabled("retry")) as ReadonlySet<string>,
    replayableKinds: Object.freeze(enabled("replay")),
  };
}
