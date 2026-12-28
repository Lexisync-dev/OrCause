"use client";

import { cva, type VariantProps } from "class-variance-authority";
import { animate, motion, useReducedMotion } from "motion/react";
import { Tabs as TabsPrimitive } from "radix-ui";
import * as React from "react";
import { cn } from "#lib/utils";
import { motionPresets } from "../../motion";

const TabMotion = React.createContext<{ id: string; active?: string } | null>(
  null,
);

function Tabs({
  animated = false,
  onValueChange,
  className,
  orientation = "horizontal",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Root> & { animated?: boolean }) {
  const id = React.useId();
  const reduced = useReducedMotion();
  const [selected, setSelected] = React.useState(props.defaultValue);
  const active = props.value ?? selected;
  return (
    <TabMotion.Provider value={animated && !reduced ? { id, active } : null}>
      <TabsPrimitive.Root
        onValueChange={(value) => {
          if (animated && props.value === undefined) setSelected(value);
          onValueChange?.(value);
        }}
        data-slot="tabs"
        data-orientation={orientation}
        orientation={orientation}
        className={cn(
          "group/tabs flex gap-2 data-[orientation=horizontal]:flex-col",
          className,
        )}
        {...props}
      />
    </TabMotion.Provider>
  );
}

const tabsListVariants = cva(
  "group/tabs-list inline-flex w-fit items-center justify-center rounded-lg p-[3px] text-muted-foreground group-data-[orientation=horizontal]/tabs:h-9 group-data-[orientation=vertical]/tabs:h-fit group-data-[orientation=vertical]/tabs:flex-col data-[variant=line]:rounded-none",
  {
    variants: {
      variant: {
        default: "bg-muted",
        line: "gap-2 bg-transparent border-b border-border px-0",
      },
    },
    defaultVariants: {
      variant: "line",
    },
  },
);

function TabsList({
  className,
  variant = "line",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.List> &
  VariantProps<typeof tabsListVariants>) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    />
  );
}

// Collection filters keep button semantics because they filter one shared list.
export function CollectionButton({
  active,
  indicator,
  children,
  ...props
}: React.ComponentProps<"button"> & { active: boolean; indicator: string }) {
  const reduced = useReducedMotion();
  return (
    <button
      type="button"
      data-slot="collection-button"
      aria-pressed={active}
      {...props}
    >
      {active && (
        <motion.span
          aria-hidden
          data-slot="collection-line"
          layoutId={reduced ? undefined : indicator}
          transition={motionPresets.layout}
        />
      )}
      {children}
    </button>
  );
}

function TabsTrigger({
  className,
  children,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  const motionGroup = React.useContext(TabMotion);
  const group = props.asChild ? null : motionGroup;
  return (
    <TabsPrimitive.Trigger
      data-animated={group ? "" : undefined}
      data-slot="tabs-trigger"
      className={cn(
        "relative inline-flex h-[calc(100%-1px)] flex-1 items-center justify-center gap-1.5 rounded-md border border-transparent px-2 py-1 text-sm font-medium whitespace-nowrap text-foreground/60 transition-all group-data-[orientation=vertical]/tabs:w-full group-data-[orientation=vertical]/tabs:justify-start hover:text-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50 group-data-[variant=default]/tabs-list:data-[state=active]:shadow-sm group-data-[variant=line]/tabs-list:data-[state=active]:shadow-none dark:text-muted-foreground dark:hover:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        "group-data-[variant=line]/tabs-list:bg-transparent group-data-[variant=line]/tabs-list:data-[state=active]:bg-transparent dark:group-data-[variant=line]/tabs-list:data-[state=active]:border-transparent dark:group-data-[variant=line]/tabs-list:data-[state=active]:bg-transparent",
        "data-[state=active]:bg-background data-[state=active]:text-foreground dark:data-[state=active]:border-input dark:data-[state=active]:bg-input/30 dark:data-[state=active]:text-foreground",
        "after:absolute after:bg-foreground after:opacity-0 after:transition-opacity group-data-[orientation=horizontal]/tabs:after:inset-x-0 group-data-[orientation=horizontal]/tabs:after:bottom-[-5px] group-data-[orientation=horizontal]/tabs:after:h-0.5 group-data-[orientation=vertical]/tabs:after:inset-y-0 group-data-[orientation=vertical]/tabs:after:-right-1 group-data-[orientation=vertical]/tabs:after:w-0.5 group-data-[variant=line]/tabs-list:data-[state=active]:after:opacity-100",
        className,
      )}
      {...props}
    >
      {group && group.active === props.value ? (
        <>
          <motion.span
            aria-hidden
            data-slot="tab-indicator"
            layoutId={`tab-${group.id}`}
            transition={motionPresets.layout}
          />
          {children}
        </>
      ) : (
        children
      )}
    </TabsPrimitive.Trigger>
  );
}

function TabsContent({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.Content>) {
  const group = React.useContext(TabMotion);
  const panel = React.useRef<HTMLDivElement>(null);
  const active = group?.active;
  React.useLayoutEffect(() => {
    if (active !== props.value || !panel.current) return;
    const transition = animate(
      panel.current,
      { opacity: [0.55, 1] },
      motionPresets.enter,
    );
    return () => transition.cancel();
  }, [active, props.value]);
  return (
    <TabsPrimitive.Content
      ref={panel}
      data-slot="tabs-content"
      className={cn("flex-1 outline-none", className)}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger, tabsListVariants };
