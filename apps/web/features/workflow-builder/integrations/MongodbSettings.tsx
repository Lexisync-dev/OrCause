import { mongoOperations, object } from "@workflow/node-definitions";
import { Button, Choice, ChoiceOption, Input, Label } from "@workflow/ui";
import Link from "next/link";
import { useEffect, useState } from "react";
import { mongodbCatalog } from "../../../lib/api/credentials";
import { useCredentials } from "../../../lib/query/resources";
import { useApiQuery } from "../../../lib/query/useApi";
import { useBuilderStore } from "../stores/useBuilderStore";

export function MongodbSettings({
  trigger = false,
  onUseSample,
  id,
  config,
  change,
}: {
  trigger?: boolean;
  onUseSample?: (s: string) => void;
  id: string;
  config: Record<string, string>;
  change: (config: Record<string, string>) => void;
}) {
  const { credentialId, collection, operation } = config;
  const set = (patch: Record<string, string>) =>
    change({ ...config, ...patch });
  const vault = useCredentials();
  const choices =
    vault.data?.credentials.filter(
      (c) => !c.revokedAt && c.kind === "mongodb",
    ) ?? [];
  const active = choices.find((c) => c.id === credentialId);
  const [name, settle] = useState(collection);
  useEffect(() => {
    const t = setTimeout(() => settle(collection), 350);
    return () => clearTimeout(t);
  }, [collection]);
  const key = ["mongodb", "catalog", credentialId, active?.revision];
  const options = {
    enabled: !!active,
    staleTime: 60000,
    retry: false,
    refetchOnWindowFocus: false,
  };
  const catalog = useApiQuery(
    key,
    () => mongodbCatalog(credentialId, {}),
    options,
  );
  const fields = useApiQuery(
    [...key, collection],
    () => mongodbCatalog(credentialId, { collection }),
    { ...options, enabled: !!active && collection === name && !!collection },
  );
  const history = useBuilderStore((s) => s.preview.history);
  const output = history?.outputs.get(id);
  const read = ["find", "findOne", "count", "aggregate"].includes(operation);
  return (
    <div className="grid min-w-0 gap-3">
      <div className="flex items-center justify-between">
        <Label htmlFor="setting-credentialId">Connection</Label>
        <Link href="/credentials" target="_blank" className="text-xs underline">
          Manage ↗
        </Link>
      </div>
      <Choice
        id="setting-credentialId"
        value={credentialId}
        onValueChange={(credentialId) => set({ credentialId })}
      >
        <ChoiceOption value="">Choose MongoDB</ChoiceOption>
        {credentialId && !active && (
          <ChoiceOption value={credentialId} disabled>
            Unavailable connection
          </ChoiceOption>
        )}
        {choices.map((c) => (
          <ChoiceOption key={c.id} value={c.id}>
            {c.name}
          </ChoiceOption>
        ))}
      </Choice>
      {vault.error && <small role="alert">Could not load connections.</small>}
      {!trigger && (
        <>
          <Label htmlFor="setting-operation">Operation</Label>
          <Choice
            id="setting-operation"
            value={operation}
            onValueChange={(operation) => {
              const array = ["insertMany", "aggregate"].includes(operation);
              if (array && config.valueMode === "mapping") {
                if (
                  window.confirm(
                    "Replace the field mapping with an empty JSON array?",
                  )
                )
                  set({ operation, valueMode: "fixed", value: "[]" });
                return;
              }
              const empty =
                config.valueMode === "fixed" &&
                ["{}", "[]"].includes(config.value);
              set({
                operation,
                ...(empty ? { value: array ? "[]" : "{}" } : {}),
              });
            }}
          >
            {Object.entries(mongoOperations).map(([key, title]) => (
              <ChoiceOption key={key} value={key}>
                {title}
              </ChoiceOption>
            ))}
          </Choice>
        </>
      )}
      <Label htmlFor="setting-collection">
        Collection{" "}
        {catalog.data?.database && (
          <span className="text-muted-foreground">{catalog.data.database}</span>
        )}
      </Label>
      <Input
        id="setting-collection"
        value={collection}
        list="mongo-collections"
        placeholder="orders"
        onChange={(e) => set({ collection: e.target.value })}
      />
      <datalist id="mongo-collections">
        {catalog.data?.collections.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </datalist>
      {(catalog.error || fields.error) && (
        <small role="status">
          Metadata unavailable. Enter the collection manually.
        </small>
      )}
      {!!fields.data?.fields.length && (
        <details className="text-xs">
          <summary>Sampled fields ({fields.data.fields.length})</summary>
          <div className="max-h-32 overflow-auto break-all">
            {fields.data.fields.join(" · ")}
          </div>
        </details>
      )}
      {trigger ? (
        <StreamSample
          config={config}
          database={catalog.data?.database}
          onUseSample={onUseSample}
        />
      ) : (
        <>
          {!read && (
            <small role="alert" className="text-destructive">
              Changes live documents. Batch writes may partially succeed.
            </small>
          )}
          <small className="text-muted-foreground break-words">
            {operation === "aggregate"
              ? 'Pipeline · [{"$match":{"paid":true}}]'
              : operation === "insertMany"
                ? 'Array · [{"id":1},{"id":2}]'
                : operation === "insertOne"
                  ? 'Document · {"id":1,"paid":false}'
                  : operation === "upsert" || operation.startsWith("update")
                    ? 'Update · {"filter":{"id":1},"set":{"paid":true}}'
                    : read
                      ? 'Filter · {"total":{"$gte":50}} or {} for all'
                      : 'Required filter · {"id":1}'}
          </small>
        </>
      )}{" "}
      {object(output) && (
        <details className="min-w-0 text-xs">
          <summary>Recorded result · {history?.label}</summary>
          <pre className="max-h-48 overflow-auto">
            {JSON.stringify(
              Array.isArray(output.documents)
                ? output.documents.slice(0, 5)
                : output,
              null,
              2,
            )}
          </pre>
        </details>
      )}
    </div>
  );
}
function StreamSample({
  config,
  database,
  onUseSample,
}: {
  config: Record<string, string>;
  database?: string;
  onUseSample?: (s: string) => void;
}) {
  const { event, collection } = config;
  const documentKey = { _id: { $oid: "507f1f77bcf86cd799439011" } };
  const data = {
    database: database ?? "sales",
    collection: collection || "orders",
    operationType: event,
    documentKey,
    fullDocument:
      event === "delete"
        ? null
        : { ...documentKey, customer_id: 42, paid: true },
    ...(event === "update"
      ? {
          updateDescription: {
            updatedFields: { paid: true },
            removedFields: [],
            truncatedArrays: [],
          },
        }
      : {}),
  };
  const sample = JSON.stringify(
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      query: {},
      eventId: "example",
      body: { provider: "mongodb", type: event, data },
    },
    null,
    2,
  );
  return (
    <div className="grid min-w-0 gap-2 text-xs text-muted-foreground">
      <p>
        Requires a replica set or sharded cluster. Matching changes can save
        full documents in run history.
      </p>
      <details>
        <summary className="cursor-pointer">Example event · synthetic</summary>
        <pre className="my-2 max-h-48 overflow-auto rounded-md bg-muted p-2">
          {sample}
        </pre>
        {onUseSample && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => onUseSample(sample)}
          >
            Use for previews
          </Button>
        )}
      </details>
    </div>
  );
}
