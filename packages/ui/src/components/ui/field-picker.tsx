"use client";
import { Check, ChevronsUpDown } from "lucide-react";
import { useState } from "react";
import { Button } from "./button";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "./command";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

type Picker = {
  label: string;
  options: readonly { value: string; label: string }[];
  disabled?: boolean;
} & (
  | {
      multiple: true;
      value: string[];
      onValueChange: (value: string[]) => void;
    }
  | { multiple?: false; value: string; onValueChange: (value: string) => void }
);
export function FieldPicker(props: Picker) {
  const [open, setOpen] = useState(false);
  const { label, options, disabled } = props;
  const values = props.multiple ? props.value : [props.value];
  const display = values
    .map((v) => options.find((o) => o.value === v)?.label ?? v)
    .join(", ");
  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          disabled={disabled}
          aria-label={label}
          title={display}
          className="max-w-full min-w-0 justify-between border-input bg-field"
        >
          <span className="truncate">{display || label}</span>
          <ChevronsUpDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 max-w-[90vw] p-0">
        <Command label={label}>
          <CommandInput placeholder={`Find ${label.toLowerCase()}…`} />
          <CommandList>
            <CommandEmpty>No matches</CommandEmpty>
            {options.map((o) => (
              <CommandItem
                key={o.value}
                value={`key:${o.value}`}
                keywords={[o.label]}
                onSelect={() => {
                  if (props.multiple)
                    props.onValueChange(
                      values.includes(o.value)
                        ? values.filter((v) => v !== o.value)
                        : [...values, o.value],
                    );
                  else {
                    props.onValueChange(o.value);
                    setOpen(false);
                  }
                }}
              >
                <Check
                  className={values.includes(o.value) ? "" : "invisible"}
                />
                <span className="wrap-anywhere">{o.label}</span>
                {values.includes(o.value) && (
                  <span className="sr-only">Selected</span>
                )}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
