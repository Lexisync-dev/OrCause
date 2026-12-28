import type { CredentialUse } from "@workflow/contracts";
import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { Glyph } from "../workflow-builder/nodes/NodeGlyph";

export function CredentialUsage({ items }: { items: CredentialUse[] }) {
  if (!items.length)
    return (
      <p className="py-2 text-xs text-muted-foreground">
        No workflow versions reference this credential.
      </p>
    );
  return (
    <ul className="my-2 max-h-60 divide-y overflow-auto rounded-md border bg-background text-xs">
      {items.map((u) => (
        <li key={u.workflowId + u.version} className="grid gap-2 p-3">
          <Link
            href={`/versions?workflow=${u.workflowId}`}
            className="flex items-center gap-2 font-medium hover:underline"
          >
            <span className="truncate">{u.name}</span>
            <span className="ml-auto shrink-0 text-muted-foreground">
              v{u.version} · {u.published ? "Published" : "Draft"}
            </span>
            <ArrowUpRight size={14} className="shrink-0" />
          </Link>
          {u.nodes.map((n) => (
            <div
              key={n.key}
              className="flex items-center gap-2 text-muted-foreground [&_svg]:size-4"
            >
              <Glyph kind={n.kind} />
              <span className="break-all">{n.label || n.key}</span>
            </div>
          ))}
        </li>
      ))}
    </ul>
  );
}
