"use client";

import { motionPresets } from "@workflow/ui";
import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

const transition = { layout: motionPresets.layout };
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={transition}>
      {children}
    </MotionConfig>
  );
}
