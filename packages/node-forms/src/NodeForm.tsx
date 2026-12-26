"use client";
import type { NodeProperty } from "@workflow/node-definitions";
import {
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
  idPrefix?: string;
  properties: readonly NodeProperty[];
  config: Config;
  onChange: (next: Config) => void;
  slots?: Slots;
};

export function NodeForm({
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
  idPrefix,
  property,
  config,
  slots,
  change,
}: {
  idPrefix?: string;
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
  if (collection || control === "webhookCredential" || control === "headers") {
    const render = collection
      ? slots?.collections?.[collection]
      : control === "headers"
        ? slots?.headers
        : slots?.webhookCredential;
    return render ? (
      render(args)
    ) : (
      <p role="status">{label} needs a specialized editor.</p>
    );
  }
  const expression = expressionMode && config[expressionMode] === "expression";
  const numeric = control === "integer";
  const error =
    numeric && !/^\d+$/.test(value)
      ? "Enter a non-negative whole number."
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
      <Label htmlFor={id}>{label}</Label>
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
          <Input {...props} placeholder="2030-01-01T12:00:00Z" />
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
