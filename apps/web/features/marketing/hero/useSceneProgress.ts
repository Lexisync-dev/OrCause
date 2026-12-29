"use client";

import {
  useMotionValue,
  useMotionValueEvent,
  useTransform,
} from "motion/react";
import { useEffect, useRef, useState } from "react";

export function useSceneProgress() {
  const scene = useRef<HTMLElement>(null);
  const scrollYProgress = useMotionValue(0);
  const phase = useTransform(scrollYProgress, (t) =>
    t < 0.2 ? 0 : t < 0.45 ? 1 : t < 0.75 ? 2 : 3,
  );
  const [index, setIndex] = useState(0);
  useMotionValueEvent(phase, "change", setIndex);

  useEffect(() => {
    const element = scene.current;
    if (!element) return;
    // The browser can restore a scroll position or follow #demo before hydration.
    // Read the actual section position on mount as well as on native scroll.
    let travel = 0;
    let inset = 0;
    const update = () => {
      if (!travel) return;
      const offset = inset - element.getBoundingClientRect().top;
      scrollYProgress.set(Math.max(0, Math.min(1, offset / travel)));
    };
    const measure = () => {
      const style = getComputedStyle(element);
      travel = Number.parseFloat(style.getPropertyValue("--travel"));
      inset = Number.parseFloat(style.getPropertyValue("--sticky-top"));
      if (travel) update();
      else scrollYProgress.set(1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    if (element.previousElementSibling)
      observer.observe(element.previousElementSibling);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("pageshow", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("pageshow", measure);
    };
  }, [scrollYProgress]);

  return { scene, index, scrollYProgress };
}
