"use client";
import { CalendarDays } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "#lib/utils";
import { Input } from "./input";
export function DateTimeField({
  type = "datetime-local",
  className,
  ...props
}: Omit<ComponentProps<"input">, "type"> & {
  type?: "date" | "time" | "datetime-local";
}) {
  return (
    <div className={cn("relative min-w-0 max-w-full", className)}>
      <CalendarDays
        className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground pointer-events-none"
        aria-hidden="true"
      />
      <Input type={type} {...props} className="pl-8 pr-2" />
    </div>
  );
}
