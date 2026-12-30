import type { Json } from "./contracts";
import type { Definition } from "./definition";
import { type Integration, runNode } from "./execution";
import type { HttpClient } from "./http";
import { defaultsFor } from "./parameters";

export interface Fixture<D extends Definition> {
  input?: Json;
  config?: Partial<
    Record<D["properties"][number]["key"] | "definitionVersion", string>
  >;
  signal?: AbortSignal;
  response?: Awaited<ReturnType<HttpClient["request"]>>;
}

export async function testNode<D extends Definition>(
  node: Integration<D>,
  fixture: Fixture<NoInfer<D>> = {},
) {
  const calls: (Json | undefined)[] = [];
  const http: HttpClient = {
    async request(body) {
      if (calls.length) throw new Error("Duplicate HTTP call.");
      calls.push(structuredClone(body));
      if (
        !fixture.response ||
        !Number.isInteger(fixture.response.status) ||
        fixture.response.status < 200 ||
        fixture.response.status >= 300
      )
        throw new Error("HTTP request failed.");
      return structuredClone(fixture.response);
    },
  };
  const input =
    fixture.input === undefined ? {} : structuredClone(fixture.input);
  const output = await runNode(
    node,
    {
      input,
      inputs: [{ source: "fixture", port: "in", value: input }],
      nodeKey: "test",
      runId: "fixture",
      attempt: 1,
      signal: fixture.signal,
    },
    { ...defaultsFor(node.definition), ...fixture.config },
    http,
  );
  return { output, calls };
}
