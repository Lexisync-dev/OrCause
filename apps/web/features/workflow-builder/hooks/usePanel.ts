import { motionPresets, usePanelRef } from "@workflow/ui";
import { type HTMLMotionProps, useReducedMotion } from "motion/react";
import { useState } from "react";

const offsets = {
  left: { x: -16 },
  right: { x: 16 },
  bottom: { y: 14 },
};

export function usePanel(side: keyof typeof offsets) {
  const ref = usePanelRef();
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<"open" | "closing" | "closed">("open");

  function expand() {
    if (phase === "closing") setPhase("open");
    ref.current?.expand();
  }

  function collapse() {
    if (reduced) ref.current?.collapse();
    else if (phase === "open") setPhase("closing");
  }

  return {
    open: phase !== "closed",
    expand,
    collapse,
    toggle: phase === "open" ? collapse : expand,
    props: {
      panelRef: ref,
      collapsible: true,
      onResize: ({ inPixels }: { inPixels: number }) => {
        setPhase(inPixels > 0 ? "open" : "closed");
      },
    },
    content: {
      className: "h-full",
      initial: false,
      animate: phase === "open" ? "shown" : "hidden",
      variants: {
        shown: { x: 0, y: 0, opacity: 1 },
        hidden: { ...offsets[side], opacity: 0 },
      },
      transition: reduced
        ? motionPresets.instant
        : phase === "closing"
          ? motionPresets.exit
          : motionPresets.enter,
      onAnimationComplete: (state) => {
        if (phase === "closing" && state === "hidden") ref.current?.collapse();
      },
    } satisfies HTMLMotionProps<"div">,
  };
}
