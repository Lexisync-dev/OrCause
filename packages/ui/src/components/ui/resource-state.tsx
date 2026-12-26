import { CircleAlert, Inbox, LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "#lib/utils";

export function ResourceState({
  state,
  title,
  description,
  children,
  className,
}: {
  state: "loading" | "error" | "empty";
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const Icon = { loading: LoaderCircle, error: CircleAlert, empty: Inbox }[
    state
  ];
  return (
    <div
      data-slot="resource-state"
      data-state={state}
      className={cn(
        "flex flex-col items-center gap-3 rounded-lg border bg-card px-4 py-10 text-center text-sm",
        className,
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "size-6 text-muted-foreground",
          state === "error" && "text-destructive",
          state === "loading" && "motion-safe:animate-spin text-primary",
        )}
      />
      <div
        role={state === "error" ? "alert" : "status"}
        className="max-w-md wrap-anywhere"
      >
        <p className="font-medium">{title}</p>
        {description && (
          <p className="mt-1 text-muted-foreground">{description}</p>
        )}
      </div>
      {children}
    </div>
  );
}
