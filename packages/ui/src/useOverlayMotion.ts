"use client";

import { animate, useReducedMotion } from "motion/react";
import { useCallback, useRef } from "react";
import { motionPresets } from "./motion";

// The owning component is conditionally mounted. Keep Radix's focus trap and
// scroll lock until the exit finishes, then let the owner unmount it.
export function useOverlayMotion(kind: "sheet" | "dialog", close: () => void) {
  const reduced = useReducedMotion();
  const content = useRef<HTMLDivElement | null>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const exiting = useRef(false);
  const ref = useCallback(
    (element: HTMLDivElement | null) => {
      content.current = element;
      if (!element) return;
      previous.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      if (reduced) return;
      const animation =
        kind === "sheet"
          ? animate(element, { x: ["100%", "0%"] }, motionPresets.enter)
          : animate(
              element,
              { opacity: [0, 1], scale: [0.97, 1], y: [8, 0] },
              motionPresets.enter,
            );
      return () => {
        animation.stop();
        content.current = null;
      };
    },
    [kind, reduced],
  );
  function dismiss(commit?: () => void) {
    const element = content.current;
    if (!element || exiting.current) return;
    exiting.current = true;
    function finish() {
      if (content.current !== element) return;
      commit?.();
      close();
    }
    if (reduced) return finish();
    element.style.pointerEvents = "none";
    if (scrim.current)
      animate(scrim.current, { opacity: 0 }, motionPresets.exit);
    const exit =
      kind === "sheet"
        ? animate(element, { x: "100%" }, motionPresets.exit)
        : animate(
            element,
            { opacity: 0, scale: 0.97, y: 6 },
            motionPresets.exit,
          );
    void exit.then(finish);
  }
  return {
    dismiss,
    contentProps: {
      overlayRef: scrim,
      ref,
      style: { animation: "none", transition: "none" },
      onCloseAutoFocus(event: Event) {
        event.preventDefault();
        previous.current?.focus({ preventScroll: true });
      },
    },
  };
}
