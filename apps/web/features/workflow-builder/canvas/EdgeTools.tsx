import { DataViewer } from "@workflow/data-viewer";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@workflow/ui";
import type { Edge } from "@xyflow/react";
import {
  ArrowLeftToLine,
  ArrowRightToLine,
  ScanSearch,
  Unplug,
} from "lucide-react";
import s from "./connection.module.css";
import type { OpenEnd } from "./connections";

export function EdgeTools({
  selected,
  disconnect,
  pick,
  output,
  route,
}: {
  selected: Edge[];
  disconnect: () => void;
  pick: (end: OpenEnd, x: number, y: number, id: string) => void;
  output: unknown;
  route: string;
}) {
  if (!selected.length) return null;
  const [edge] = selected;
  return (
    <fieldset className={s.edgeTools} aria-label="Connection actions">
      {selected.length === 1 ? (
        <>
          <Button
            size="icon-sm"
            title="Change source"
            aria-label="Change source"
            variant="ghost"
            onClick={() =>
              pick(
                {
                  nodeId: edge.target,
                  side: "target",
                  port: edge.targetHandle ?? "in",
                },
                0,
                0,
                edge.id,
              )
            }
          >
            <ArrowLeftToLine />
          </Button>
          <Dialog>
            <DialogTrigger asChild>
              <Button
                size="sm"
                variant="ghost"
                aria-label="Inspect connection"
                title={route}
              >
                <ScanSearch />
                <span className="max-w-36 truncate">{route}</span>
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[80dvh] overflow-y-auto">
              <DialogTitle>Connection data</DialogTitle>
              <DialogDescription>{route}</DialogDescription>
              {output === undefined ? (
                <p className="text-sm text-muted-foreground">
                  No output on this port. Test or run the workflow to inspect
                  data.
                </p>
              ) : (
                <DataViewer label="Source output" value={output} />
              )}
            </DialogContent>
          </Dialog>
          <Button
            size="icon-sm"
            title="Change destination"
            aria-label="Change destination"
            variant="ghost"
            onClick={() =>
              pick(
                {
                  nodeId: edge.source,
                  side: "source",
                  port: edge.sourceHandle ?? "out",
                },
                0,
                0,
                edge.id,
              )
            }
          >
            <ArrowRightToLine />
          </Button>
        </>
      ) : (
        <span className="px-2 text-xs">{selected.length} connections</span>
      )}
      <Button
        size="icon-sm"
        variant="ghost"
        title="Disconnect selection"
        aria-label="Disconnect selection"
        onClick={disconnect}
      >
        <Unplug />
      </Button>
    </fieldset>
  );
}
