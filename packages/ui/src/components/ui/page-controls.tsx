import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "./button";

type Numbered = {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
};
type Cursor = { onMore: () => void; moreLabel: string; loaded: number };

export function PageControls(
  props: (Numbered | Cursor) & { label: string; busy?: boolean },
) {
  const { label, busy } = props;
  const page = "page" in props ? props : null;
  const last = page ? Math.ceil(page.total / page.pageSize) : 0;
  if (page && last <= 1) return null;
  return (
    <nav
      data-slot="page-controls"
      aria-label={label}
      className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums"
    >
      {"onMore" in props ? (
        <>
          <span aria-live="polite">{props.loaded} loaded</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={props.onMore}
          >
            {props.moreLabel}
          </Button>
        </>
      ) : (
        <>
          <span aria-live="polite">
            {(props.page - 1) * props.pageSize + 1}–
            {Math.min(props.page * props.pageSize, props.total)} of{" "}
            {props.total}
          </span>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Previous page"
              disabled={busy || props.page <= 1}
              onClick={() => props.onPageChange(props.page - 1)}
            >
              <ChevronLeft />
            </Button>
            <span>
              Page {props.page} of {last}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Next page"
              disabled={busy || props.page >= last}
              onClick={() => props.onPageChange(props.page + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </>
      )}
    </nav>
  );
}
