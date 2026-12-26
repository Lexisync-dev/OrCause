import { cn } from "./lib/utils";

export function StatusBadge({
  status,
  className,
  variant = "badge",
}: {
  status: string;
  className?: string;
  variant?: "badge" | "inline";
}) {
  return (
    <span
      data-slot="status-badge"
      data-state={status}
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap text-xs capitalize text-muted-foreground before:size-1.5 before:rounded-full before:bg-current data-[state=succeeded]:text-success data-[state=running]:text-execution-active data-[state=failed]:text-destructive data-[state=waiting]:text-warning data-[state=queued]:text-warning data-[state=error_handled]:text-warning",
        variant === "badge" && "rounded-md bg-current/5 px-2 py-1 font-medium",
        className,
      )}
    >
      {status}
    </span>
  );
}
