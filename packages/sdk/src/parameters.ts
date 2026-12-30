import type { Definition, Params } from "./definition";
import { readVersion } from "./registry";

export function defaultsFor<D extends Definition>(definition: D) {
  return {
    ...Object.fromEntries(definition.properties.map((p) => [p.key, p.default])),
    definitionVersion: String(definition.version),
  } as Record<D["properties"][number]["key"] | "definitionVersion", string>;
}

// Accept only declared fields into params. Host policy and credentials stay outside.
export function parseParams<D extends Definition>(
  definition: D,
  config: Record<string, unknown>,
): Params<D> {
  if (readVersion(config) !== definition.version)
    throw new TypeError("Unsupported node definition version.");
  const effective: Record<string, unknown> = {
    ...defaultsFor(definition),
    ...config,
  };
  const values: Record<string, string | number> = {};
  for (const property of definition.properties) {
    const { key, when, label } = property;
    const visible =
      !when || when.values.some((value) => effective[when.key] === value);
    const value =
      visible && Object.hasOwn(config, key) ? config[key] : property.default;
    if (
      typeof value !== "string" ||
      (visible && property.required && !value.trim())
    )
      throw new TypeError(`Check ${label}.`);
    if (property.type === "select" && !Object.hasOwn(property.options, value))
      throw new TypeError(`Choose a valid option for ${label}.`);
    if (property.type === "integer") {
      if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)))
        throw new TypeError(`Enter a non-negative integer for ${label}.`);
      values[key] = Number(value);
    } else values[key] = value;
  }
  return Object.freeze(values) as Params<D>;
}
