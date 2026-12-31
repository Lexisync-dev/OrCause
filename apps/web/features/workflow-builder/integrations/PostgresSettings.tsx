import { definitions, object } from "@workflow/node-definitions";
import { Choice, ChoiceOption, Input, Label } from "@workflow/ui";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useState } from "react";
import { postgresCatalog } from "../../../lib/api/credentials";
import { useCredentials } from "../../../lib/query/resources";
import { useApiQuery } from "../../../lib/query/useApi";
import { useBuilderStore } from "../stores/useBuilderStore";

const Editor = dynamic(() => import("../inspector/CodeEditor"), { ssr: false });
const examples: Record<string, string> = {
  select: 'Equality filters such as {"status":"paid"}. Use {} for all rows.',
  insert: 'One row, for example {"id":7,"status":"paid"}.',
  update: 'Use {"set":{"status":"paid"},"where":{"id":7}}.',
  upsert:
    'Include the unique key in the row, for example {"id":7,"status":"paid"}.',
  delete:
    'Required filter, for example {"id":7}. All matches within the row limit will be deleted.',
  query:
    'Bind $1, $2 in order using a JSON array such as [7,"paid"]. Use [] without parameters.',
};
export function PostgresSettings({
  id,
  config,
  change,
}: {
  id: string;
  config: Record<string, string>;
  change: (data: Record<string, string>) => void;
}) {
  const { credentialId, schema, table, operation } = config;
  const [relation, settled] = useState({ schema, table });
  useEffect(() => {
    const timer = setTimeout(() => settled({ schema, table }), 300);
    return () => clearTimeout(timer);
  }, [schema, table]);
  const vault = useCredentials();
  const choices =
    vault.data?.credentials.filter(
      (c) => !c.revokedAt && c.kind === "postgres",
    ) ?? [];
  const active = choices.find((c) => c.id === credentialId);
  const history = useBuilderStore((s) => s.preview.history);
  const output = history?.outputs.get(id);
  const enabled = !!active && operation !== "query";
  const key = ["postgres-catalog", credentialId, active?.revision];
  const options = {
    enabled,
    retry: false,
    staleTime: 60000,
    refetchOnWindowFocus: false,
  };
  const schemas = useApiQuery(
    [...key, "schemas"],
    () => postgresCatalog(credentialId, {}),
    options,
  );
  const tables = useApiQuery(
    [...key, "tables", schema],
    () => postgresCatalog(credentialId, { schema }),
    { ...options, enabled: enabled && relation.schema === schema && !!schema },
  );
  const columns = useApiQuery(
    [...key, "columns", schema, table],
    () => postgresCatalog(credentialId, { schema, table }),
    {
      ...options,
      enabled:
        enabled &&
        relation.schema === schema &&
        !!schema &&
        relation.table === table &&
        !!table,
    },
  );
  const set = (patch: Record<string, string>) =>
    change({ ...config, ...patch });
  const operations = definitions.postgres.properties.find(
    (p) => p.key === "operation",
  )?.options;
  const queries = [schemas, tables, columns];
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
        <ChoiceOption value="">Choose PostgreSQL</ChoiceOption>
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
      <Label htmlFor="setting-operation">Operation</Label>
      <Choice
        id="setting-operation"
        value={operation}
        onValueChange={(next) => {
          if (next === "query" && config.valueMode === "mapping") {
            if (
              window.confirm(
                "Replace the field mapping with an empty SQL parameter array?",
              )
            )
              set({ operation: next, valueMode: "fixed", value: "[]" });
            return;
          }
          const empty =
            config.valueMode === "fixed" &&
            config.value === (operation === "query" ? "[]" : "{}");
          set({
            operation: next,
            ...(empty ? { value: next === "query" ? "[]" : "{}" } : {}),
          });
        }}
      >
        {Object.entries(operations ?? {}).map(([key, name]) => (
          <ChoiceOption key={key} value={key}>
            {name}
          </ChoiceOption>
        ))}
      </Choice>
      {operation === "query" ? (
        <>
          <Label htmlFor="setting-sql">SQL · read only</Label>
          <Editor
            mode="postgres"
            id="setting-sql"
            value={config.sql}
            change={(sql) => set({ sql })}
          />
        </>
      ) : (
        <>
          {[
            "schema",
            "table",
            ...(operation === "select"
              ? ["columns", "orderBy"]
              : operation === "upsert"
                ? ["conflict"]
                : []),
          ].map((field) => {
            const names =
              (field === "schema"
                ? schemas
                : field === "table"
                  ? tables
                  : columns
              ).data?.names ?? [];
            const label = definitions.postgres.properties.find(
              (p) => p.key === field,
            )?.label;
            return (
              <div className="grid gap-2" key={field}>
                <Label htmlFor={`setting-${field}`}>{label}</Label>
                <Input
                  id={`setting-${field}`}
                  list={`pg-${field}`}
                  value={config[field]}
                  placeholder={
                    field === "columns"
                      ? "All columns"
                      : field === "orderBy"
                        ? "Unsorted"
                        : "Choose or type a name"
                  }
                  onChange={(e) => set({ [field]: e.target.value })}
                />
                <datalist id={`pg-${field}`}>
                  {names.map((n) => (
                    <option key={n} value={n} />
                  ))}
                </datalist>
              </div>
            );
          })}
          {enabled && (
            <small role="status" className="text-muted-foreground">
              {queries.some((q) => q.isFetching)
                ? "Loading metadata…"
                : queries.some((q) => q.error)
                  ? "Metadata unavailable. Enter names manually."
                  : queries.some((q) => q.data?.truncated)
                    ? "First 200 suggestions shown. You can also type names."
                    : columns.data?.names.join(", ")}
            </small>
          )}
        </>
      )}
      <p className="break-words rounded-md bg-muted p-3 text-xs leading-relaxed">
        {examples[operation]}
      </p>
      {object(output) && Array.isArray(output.rows) && (
        <details className="min-w-0 text-xs">
          <summary className="cursor-pointer">
            Recorded result · {history?.label} · {String(output.rowCount)} rows
          </summary>
          <pre className="mt-2 max-h-48 overflow-auto rounded-md bg-muted p-2">
            {JSON.stringify(output.rows.slice(0, 5), null, 2)}
          </pre>
        </details>
      )}
    </div>
  );
}
