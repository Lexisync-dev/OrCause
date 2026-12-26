import type { ComponentProps } from "react";
import { cn } from "#lib/utils";

export function ActionToolbar({
  className,
  "aria-label": label,
  ...props
}: ComponentProps<"fieldset">) {
  return (
    <fieldset
      data-slot="action-toolbar"
      aria-label={label}
      className={cn(
        "flex min-w-0 max-w-full flex-wrap items-center gap-action text-sm",
        className,
      )}
      {...props}
    />
  );
}
