"use client";
import { motionPresets } from "@workflow/ui";
import { ChevronRight } from "lucide-react";
import { motion } from "motion/react";
import { type ReactNode, useState } from "react";
import { useContentTransition } from "./useContentTransition";

export function WorkspaceDetails({
  label,
  children,
  className,
}: {
  label: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const content = useContentTransition<HTMLDivElement>(
    open ? "expanded" : undefined,
  );
  return (
    <details
      className={className}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-sm [&::-webkit-details-marker]:hidden">
        <motion.span
          aria-hidden
          className="inline-flex shrink-0"
          initial={false}
          animate={{ rotate: open ? 90 : 0 }}
          transition={motionPresets.layout}
        >
          <ChevronRight size={14} />
        </motion.span>
        <span>{label}</span>
      </summary>
      <div ref={content}>{children}</div>
    </details>
  );
}
