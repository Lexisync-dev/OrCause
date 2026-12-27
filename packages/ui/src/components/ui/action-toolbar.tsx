import type { ComponentProps } from "react";
import { cn } from "#lib/utils";

export function ActionToolbar({
  className,
  variant = "default",
  "aria-label": label,
  ...props
}: ComponentProps<"fieldset"> & { variant?: "default" | "filters" }) {
  return (
    <fieldset
      data-slot="action-toolbar"
      aria-label={label}
      className={cn(
        "flex min-w-0 max-w-full flex-wrap items-center gap-action text-sm",
        variant === "filters" &&
          "mb-5 gap-2 [&_[data-slot=select-trigger]]:shadow-none",
        className,
      )}
      {...props}
    />
  );
}
