"use client";
import { Minus, Plus } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "./button";
import { Input } from "./input";
// Preserve intermediate strings during editing. Only steppers normalize values.
export function NumberField({
  value,
  onValueChange,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  ...props
}: Omit<
  ComponentProps<"input">,
  "value" | "type" | "min" | "max" | "onChange"
> & {
  value: string;
  min?: number;
  max?: number;
  onValueChange: (next: string) => void;
}) {
  const n = Number(value);
  return (
    <div className="flex min-w-0 items-center gap-1">
      <Input
        {...props}
        value={value}
        inputMode="numeric"
        onChange={(e) => onValueChange(e.target.value)}
      />
      {[-1, 1].map((delta) => (
        <Button
          key={delta}
          type="button"
          size="icon-sm"
          variant="outline"
          disabled={
            props.disabled ||
            props.readOnly ||
            (delta < 0 ? n <= min : n >= max)
          }
          aria-label={delta < 0 ? "Decrease" : "Increase"}
          onClick={() =>
            onValueChange(
              String(
                Number.isSafeInteger(n)
                  ? Math.min(max, Math.max(min, n + delta))
                  : min,
              ),
            )
          }
        >
          {delta < 0 ? <Minus /> : <Plus />}
        </Button>
      ))}
    </div>
  );
}
