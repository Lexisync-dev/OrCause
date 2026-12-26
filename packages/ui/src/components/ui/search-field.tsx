import { Search } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "#lib/utils";
import { Input } from "./input";

export function SearchField({
  className,
  label,
  placeholder = label,
  ...props
}: Omit<ComponentProps<"input">, "type"> & { label: string }) {
  return (
    <div
      data-slot="search-field"
      className={cn("relative w-full min-w-0 max-w-sm", className)}
    >
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-icon -translate-y-1/2 text-muted-foreground"
      />
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        className="pl-9"
        {...props}
      />
    </div>
  );
}
