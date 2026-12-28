"use client";
import { motionPresets } from "@workflow/ui";
import { useAnimate, useReducedMotion } from "motion/react";
import { useLayoutEffect, useRef } from "react";

export function useContentTransition<T extends HTMLElement>(
  selection: string | undefined,
  onMount = false,
) {
  const [scope, animate] = useAnimate<T>();
  const reduced = useReducedMotion();
  const previous = useRef(onMount ? undefined : selection);
  useLayoutEffect(() => {
    const changed = previous.current !== selection;
    previous.current = selection;
    if (!changed || selection === undefined || !scope.current || reduced)
      return;
    const transition = animate(
      scope.current,
      { opacity: [0.72, 1], y: [5, 0] },
      motionPresets.enter,
    );
    return () => transition.cancel();
  }, [animate, reduced, scope, selection]);
  return scope;
}
