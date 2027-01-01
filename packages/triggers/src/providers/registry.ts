import {
  type ProviderSelection,
  ProviderSelectionSchema,
  type TriggerDescriptor,
} from "@workflow/contracts";
import { TriggerError } from "../event";
import { type TriggerAdapter, validateEvent } from "./contracts";

export class TriggerRegistry {
  private readonly adapters = new Map<string, TriggerAdapter>();
  constructor(adapters: readonly TriggerAdapter[]) {
    for (const adapter of adapters) {
      const { id, label, events } = adapter;
      if (
        this.adapters.has(id) ||
        (adapter.mode !== "webhook" &&
          adapter.mode !== "poll" &&
          adapter.mode !== "stream") ||
        (adapter.mode === "stream" && typeof adapter.read !== "function") ||
        (adapter.mode === "webhook" && typeof adapter.decode !== "function") ||
        (adapter.mode === "poll" && typeof adapter.poll !== "function") ||
        !label.trim() ||
        !events.length ||
        new Set(events).size !== events.length ||
        events.some(
          (event) =>
            !ProviderSelectionSchema.safeParse({ provider: id, event }).success,
        ) ||
        (adapter.mode === "poll" &&
          (!Number.isSafeInteger(adapter.intervalMs) ||
            adapter.intervalMs < 10000 ||
            adapter.intervalMs > 86400000))
      )
        throw new Error("Invalid or duplicate integration trigger.");
      this.adapters.set(
        id,
        Object.freeze({ ...adapter, events: Object.freeze([...events]) }),
      );
    }
  }
  list(): TriggerDescriptor[] {
    return Array.from(
      this.adapters.values(),
      ({ id, label, mode, events }) => ({ id, label, mode, events }),
    );
  }
  resolve({ provider, event }: ProviderSelection) {
    const adapter = this.adapters.get(provider);
    if (!adapter?.events.includes(event))
      throw new TriggerError(400, "Unknown integration trigger or event.");
    return adapter;
  }
}

export const integrationTriggers = new TriggerRegistry([
  {
    id: "signed-json",
    label: "Signed JSON",
    mode: "webhook",
    events: ["created", "updated", "deleted"],
    decode(raw) {
      try {
        return validateEvent(
          JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(raw)),
        );
      } catch (error) {
        if (error instanceof TriggerError) throw error;
        throw new TriggerError(400, "Invalid signed JSON.");
      }
    },
  },
]);
