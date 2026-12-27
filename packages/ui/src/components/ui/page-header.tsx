import type { ReactNode } from "react";
import { cn } from "#lib/utils";
import { ActionToolbar } from "./action-toolbar";

export function PageHeader({
  title,
  description,
  children,
  className,
  headingClassName,
  actionsClassName,
  heading: Heading = "h1",
}: {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
  headingClassName?: string;
  actionsClassName?: string;
  heading?: "h1" | "h2" | "h3";
}) {
  return (
    <header
      data-slot="page-header"
      className={cn(
        "mb-section flex flex-wrap items-center gap-x-5 gap-y-3",
        className,
      )}
    >
      <div className="mr-auto min-w-0 max-w-full flex-auto">
        <Heading
          className={cn(
            "text-page font-semibold tracking-[-0.045em] wrap-anywhere",
            headingClassName,
          )}
        >
          {title}
        </Heading>
        {description && (
          <p className="mt-1.5 max-w-2xl text-[13px] leading-5 text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {children && (
        <ActionToolbar className={actionsClassName}>{children}</ActionToolbar>
      )}
    </header>
  );
}
