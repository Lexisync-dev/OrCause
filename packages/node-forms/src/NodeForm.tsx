"use client";
import type { NodeProperty } from "@workflow/node-definitions";
import {
  Button,
  Choice,
  ChoiceOption,
  DateTimeField,
  Input,
  JsonEditor,
  Label,
  NumberField,
  Textarea,
  ToggleGroup,
  ToggleGroupItem,
} from "@workflow/ui";
import { type ReactNode, useId } from "react";
export function visibleProperty(
  property: NodeProperty,
  config: Record<string, string>,
) {
  const rule = property.when;
  return !rule || rule.values.includes(config[rule.key]);
}

type Config = Record<string, string>;
export type FieldSlot = (args: {
  property: NodeProperty;
  id: string;
  value: string;
  change: (value: string) => void;
}) => ReactNode;
type Slots = {
  expression?: FieldSlot;
  webhookCredential?: FieldSlot;
  headers?: FieldSlot;
  collections?: Partial<
    Record<NonNullable<NodeProperty["collection"]>, FieldSlot>
  >;
};
export type NodeFormProps = {
  defaults?: Config;
  baseline?: Config;
  onReset?: (key: string) => void;
  idPrefix?: string;
  properties: readonly NodeProperty[];
  config: Config;
  onChange: (next: Config) => void;
  slots?: Slots;
};

export function NodeForm({
  defaults,
  baseline,
  onReset,
  idPrefix,
  properties,
  config,
  onChange,
  slots,
}: NodeFormProps) {
  return (
    <>
      {properties.map((property) => (
        <PropertyField
          changed={
            !!baseline && baseline[property.key] !== config[property.key]
          }
          reset={
            defaults &&
            Object.hasOwn(defaults, property.key) &&
            defaults[property.key] !== config[property.key]
              ? () =>
                  onReset
                    ? onReset(property.key)
                    : onChange({
                        ...config,
                        [property.key]: defaults[property.key],
                      })
              : undefined
          }
          idPrefix={idPrefix}
          key={property.key}
          property={property}
          config={config}
          slots={slots}
          change={(value) => onChange({ ...config, [property.key]: value })}
        />
      ))}
    </>
  );
}

export function PropertyField({
  changed,
  reset,
  idPrefix,
  property,
  config,
  slots,
  change,
}: {
  idPrefix?: string;
  changed?: boolean;
  reset?: () => void;
  property: NodeProperty;
  config: Config;
  slots?: Slots;
  change: (value: string) => void;
}) {
  const uid = useId();
  if (!visibleProperty(property, config)) return null;
  const {
    key,
    label,
    multiline,
    options,
    expressionMode,
    control,
    collection,
    help,
  } = property;
  const id = `${idPrefix ?? uid}-${key}`;
  const value = config[key] ?? "";
  const args = { value, change, property, id };
  const tools = (changed || reset) && (
    <span className="ml-auto flex shrink-0 items-center gap-2">
      {changed && (
        <span
          title="Unsaved change"
          aria-label="Unsaved change"
          role="img"
          className="size-1.5 rounded-full bg-foreground"
        />
      )}
      {reset && (
        <Button
          type="button"
          size="xs"
          variant="ghost"
          className="h-5 px-1 text-xs text-muted-foreground"
          aria-label={`Reset ${label}`}
          onClick={reset}
        >
          Reset
        </Button>
      )}
    </span>
  );
  if (collection || control === "webhookCredential" || control === "headers") {
    const render = collection
      ? slots?.collections?.[collection]
      : control === "headers"
        ? slots?.headers
        : slots?.webhookCredential;
    return render ? (
      <>
        {tools && <div className="flex justify-end">{tools}</div>}
        {render(args)}
      </>
    ) : (
      <p role="status">{label} needs a specialized editor.</p>
    );
  }
  const expression = expressionMode && config[expressionMode] === "expression";
  const numeric = control === "integer";
  const error =
    numeric && !/^\d+$/.test(value)
      ? "Enter a non-negative whole number."
      : control === "timestamp" && !utcPickerValue(value)
        ? "Include a time zone, for example 2030-01-01T12:00:00Z."
        : undefined;
  const props = {
    id,
    value,
    onChange: (
      e: React.ChangeEvent<
        HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
      >,
    ) => change(e.target.value),
  };
  return (
    <div className="grid min-w-0 gap-1.5">
      <div className="flex items-center gap-2 min-h-5">
        <Label htmlFor={id}>{label}</Label>
        {tools}
      </div>
      {control === "segmented" && options ? (
        <ToggleGroup
          className="w-full max-w-sm"
          type="single"
          variant="outline"
          id={id}
          aria-label={label}
          value={value || "fixed"}
          onValueChange={(next) => {
            if (next) change(next);
          }}
        >
          {Object.entries(options).map(([v, text]) => (
            <ToggleGroupItem key={v} value={v} className="flex-1">
              {text}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      ) : options ? (
        <Choice id={id} value={value} onValueChange={change} className="w-full">
          {Object.entries(options).map(([v, text]) => (
            <ChoiceOption value={v} key={v}>
              {text}
            </ChoiceOption>
          ))}
        </Choice>
      ) : expression && slots?.expression ? (
        slots.expression(args)
      ) : control === "timestamp" ? (
        <>
          <Input
            {...props}
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-error` : undefined}
            placeholder="2030-01-01T12:00:00Z"
          />
          <DateTimeField
            aria-label="Pick UTC date and time"
            step={1}
            value={utcPickerValue(value)}
            onChange={(e) => change(e.target.value ? `${e.target.value}Z` : "")}
          />
        </>
      ) : numeric ? (
        <NumberField
          id={id}
          value={value}
          onValueChange={change}
          pattern="[0-9]*"
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
        />
      ) : control === "json" && !expression ? (
        <JsonEditor
          id={id}
          className="min-h-36 font-mono"
          value={value}
          onValueChange={change}
        />
      ) : multiline ? (
        <Textarea className="min-h-36 font-mono" {...props} />
      ) : (
        <Input {...props} />
      )}
      {help && <small className="text-xs text-muted-foreground">{help}</small>}
      {error && (
        <small id={`${id}-error`} className="text-destructive">
          {error}
        </small>
      )}
    </div>
  );
}

export function utcPickerValue(value: string) {
  if (!value.includes("T") || !/(Z|[+-]\d{2}:\d{2})$/i.test(value)) return "";
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString().slice(0, 19) : "";
}
