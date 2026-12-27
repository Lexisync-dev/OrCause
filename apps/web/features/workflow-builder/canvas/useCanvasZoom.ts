import { useReactFlow, type Viewport } from "@xyflow/react";
import { type RefObject, useEffect } from "react";

export function zoomAt(
  view: Viewport,
  x: number,
  y: number,
  zoom: number,
): Viewport {
  const ratio = zoom / view.zoom;
  return { zoom, x: x - (x - view.x) * ratio, y: y - (y - view.y) * ratio };
}

// Ease mouse wheel notches. Let React Flow handle trackpad pinches and touch.
export function useCanvasZoom(
  root: RefObject<HTMLDivElement | null>,
  min: number,
  max: number,
) {
  const flow = useReactFlow();
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let frame = 0;
    let target = 0;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    function cancel() {
      cancelAnimationFrame(frame);
      frame = 0;
    }
    function wheel(event: WheelEvent) {
      if (
        event.ctrlKey ||
        event.metaKey ||
        event.defaultPrevented ||
        !event.deltaY ||
        !(event.target instanceof Element) ||
        event.target.closest(
          ".nowheel,.react-flow__panel,input,textarea,button,[contenteditable=true]",
        )
      ) {
        cancel();
        return;
      }
      const pane = event.target.closest(".react-flow");
      if (!pane) return;
      event.preventDefault();
      event.stopPropagation();
      const rect = pane.getBoundingClientRect();
      const x = event.clientX - rect.left,
        y = event.clientY - rect.top;
      const dy =
        event.deltaY *
        (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1);
      const current = frame ? target : flow.getZoom();
      target = Math.min(
        max,
        Math.max(
          min,
          current * Math.exp(-Math.max(-300, Math.min(300, dy)) * 0.0015),
        ),
      );
      cancel();
      function step() {
        const view = flow.getViewport();
        const done = motion.matches || Math.abs(target / view.zoom - 1) < 0.002;
        const zoom = done ? target : view.zoom + (target - view.zoom) * 0.35;
        void flow.setViewport(zoomAt(view, x, y, zoom));
        frame = done ? 0 : requestAnimationFrame(step);
      }
      step();
    }
    el.addEventListener("wheel", wheel, { capture: true, passive: false });
    el.addEventListener("pointerdown", cancel, true);
    return () => {
      cancel();
      el.removeEventListener("wheel", wheel, true);
      el.removeEventListener("pointerdown", cancel, true);
    };
  }, [root, flow, min, max]);
}
