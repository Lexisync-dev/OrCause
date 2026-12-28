import type { PlaygroundEntry, WorkflowThumbnail } from "@workflow/contracts";
import { definitions } from "@workflow/node-definitions";
import { ActionToolbar } from "@workflow/ui";
import { Workflow } from "lucide-react";
import Link from "next/link";
import { Glyph } from "../workflow-builder/nodes/NodeGlyph";
import { WorkflowPreview } from "../workflow-builder/toolbar/WorkflowPreview";
import { Activation } from "./Activation";
import { dragKey } from "./LibraryTools";
import type { Organization } from "./library";
import s from "./library.module.css";
import { Organize } from "./Organization";
import { WorkflowActions } from "./WorkflowActions";

export function WorkflowEntry({
  entry,
  organization,
  grid,
  loading,
  thumbnail,
  onOpen,
  selecting,
  checked,
  toggle,
}: {
  entry: PlaygroundEntry;
  organization: Organization;
  grid: boolean;
  loading: boolean;
  thumbnail?: WorkflowThumbnail;
  selecting: boolean;
  checked: boolean;
  toggle: () => void;
  onOpen: () => void;
}) {
  const href = `/builder?workflow=${entry.id}`;
  const edited = new Date(entry.updatedAt);
  const details = [
    entry.trigger ? definitions[entry.trigger].name : "No trigger",
    organization.folder,
    ...(organization.tags ?? []).map((tag) => `#${tag}`),
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <li
      className={s.entry}
      draggable={selecting}
      data-selecting={selecting}
      data-checked={checked}
      onDragStart={(e) => {
        if (selecting) {
          e.dataTransfer.clearData();
          e.dataTransfer.setData(dragKey, entry.id);
          e.dataTransfer.effectAllowed = "move";
        }
      }}
    >
      {selecting && (
        <input
          className={s.check}
          type="checkbox"
          aria-label={`Select ${entry.name}`}
          checked={checked}
          onChange={toggle}
        />
      )}
      {grid && (
        <Link
          className={s.diagram}
          href={href}
          onClick={onOpen}
          aria-hidden="true"
          tabIndex={-1}
        >
          {thumbnail?.nodes.length ? (
            <>
              <WorkflowPreview symbolSize={36} {...thumbnail} />
              <small>
                {thumbnail.nodes.length} nodes · {thumbnail.edges.length}{" "}
                connections
              </small>
            </>
          ) : (
            <span>{loading ? "Loading preview…" : "No preview"}</span>
          )}
        </Link>
      )}
      <Link
        className={s.identity}
        href={href}
        onClick={onOpen}
        title={entry.name}
      >
        {entry.trigger ? <Glyph kind={entry.trigger} /> : <Workflow />}
        <span className="min-w-0">
          <span
            className={`${s.identityName} block truncate text-sm font-medium`}
          >
            {entry.name}
          </span>
          <span
            className="block truncate text-xs text-muted-foreground"
            title={details}
          >
            {details}
          </span>
        </span>
      </Link>
      <div className={s.metadata}>
        <span className={s.status} data-published={entry.published}>
          {entry.published ? "Published" : "Draft"} v{entry.versionNo}
        </span>
        {entry.activeVersionNo != null && (
          <span className="text-success">Active v{entry.activeVersionNo}</span>
        )}
        <time
          dateTime={entry.updatedAt}
          title={`Updated ${edited.toLocaleString()}`}
        >
          {edited.toLocaleDateString(undefined, {
            month: "short",
            day: "numeric",
            year: "numeric",
          })}
        </time>
      </div>
      <ActionToolbar
        aria-label={`Actions for ${entry.name}`}
        className={s.actions}
      >
        <Activation entry={entry} />
        <Organize entry={entry} />
        <WorkflowActions entry={entry} />
      </ActionToolbar>
    </li>
  );
}
