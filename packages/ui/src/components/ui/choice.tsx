"use client";
import {
  Children,
  type ComponentProps,
  isValidElement,
  type ReactNode,
} from "react";
import { cn } from "#lib/utils";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";

type Option = { value: string; children: ReactNode; disabled?: boolean };
// Prefix every value so the empty option remains selectable in Radix.
export function ChoiceOption({ value, children, disabled }: Option) {
  return (
    <SelectItem value={`:${value}`} disabled={disabled}>
      {children}
    </SelectItem>
  );
}
export function Choice({
  value,
  onValueChange,
  children,
  name,
  disabled,
  className,
  ...props
}: Omit<ComponentProps<typeof SelectTrigger>, "value" | "onChange"> & {
  value: string;
  onValueChange: (next: string) => void;
}) {
  const current = Children.toArray(children).find(
    (child) => isValidElement<Option>(child) && child.props.value === value,
  );
  return (
    <>
      {name && (
        <input type="hidden" name={name} value={value} disabled={disabled} />
      )}
      <Select
        value={`:${value}`}
        disabled={disabled}
        onValueChange={(next) => {
          if (next.startsWith(":")) onValueChange(next.slice(1));
        }}
      >
        <SelectTrigger
          {...props}
          className={cn("max-w-full min-w-0 bg-field", className)}
        >
          <SelectValue>
            <span className="block truncate">
              {isValidElement<Option>(current)
                ? current.props.children
                : value || "Choose…"}
            </span>
          </SelectValue>
        </SelectTrigger>
        <SelectContent
          position="popper"
          align="start"
          className="max-w-[min(30rem,90vw)] wrap-anywhere"
        >
          {children}
        </SelectContent>
      </Select>
    </>
  );
}
