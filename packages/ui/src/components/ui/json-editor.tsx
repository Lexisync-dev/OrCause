"use client";
import { type ComponentProps, useId } from "react";
import { Button } from "./button";
import { Textarea } from "./textarea";
export function JsonEditor({
  value,
  onValueChange,
  ...props
}: Omit<ComponentProps<"textarea">, "value" | "onChange"> & {
  value: string;
  onValueChange: (text: string) => void;
}) {
  const id = useId();
  let formatted: string | undefined;
  try {
    formatted = JSON.stringify(JSON.parse(value), null, 2);
  } catch {}
  return (
    <div className="min-w-0 space-y-1">
      <Textarea
        {...props}
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        aria-invalid={!formatted || props["aria-invalid"]}
        aria-describedby={!formatted ? id : props["aria-describedby"]}
        spellCheck={false}
      />
      <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
        {!formatted ? (
          <span id={id} className="text-destructive">
            Invalid JSON
          </span>
        ) : (
          <details className="min-w-0 flex-1">
            <summary className="cursor-pointer text-muted-foreground">
              Syntax preview
            </summary>
            <pre className="max-h-52 overflow-auto p-2">
              {Array.from(
                value
                  .slice(0, 32000)
                  .matchAll(
                    /"(?:\\.|[^"\\])*"\s*:?|true|false|null|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[\s{}:,[\]]+/g,
                  ),
                (m) => {
                  const part = m[0];
                  return /^[\s{}:,[\]]/.test(part) ? (
                    part
                  ) : (
                    <span
                      key={m.index}
                      className={
                        part.endsWith(":")
                          ? "text-syntax-field"
                          : "text-syntax-keyword"
                      }
                    >
                      {part}
                    </span>
                  );
                },
              )}
              {value.length > 32000 ? "…" : ""}
            </pre>
          </details>
        )}
        <Button
          type="button"
          size="xs"
          variant="ghost"
          disabled={
            props.disabled ||
            props.readOnly ||
            !formatted ||
            formatted === value ||
            !!(props.maxLength && formatted.length > props.maxLength)
          }
          onClick={() => formatted && onValueChange(formatted)}
        >
          Format
        </Button>
      </div>
    </div>
  );
}
