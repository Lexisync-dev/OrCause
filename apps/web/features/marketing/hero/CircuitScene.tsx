"use client";

import { motion, useInView, useReducedMotion, useSpring } from "motion/react";
import { useEffect, useRef } from "react";
import h from "./hero.module.css";

// Traces run in pairs. Each angled section ends on the next horizontal bus.
const lanes = [
  [15, 65, 250, 302],
  [42, 70, 247, 306],
  [62, 78, 247, 312],
  [76, 78, 245, 319],
  [104, 34, 206, 295],
  [126, 44, 211, 304],
  [144, 52, 208, 309],
  [188, 50, 180, 251],
  [212, 42, 163, 235],
  [230, 45, 160, 235],
  [248, 48, 152, 230],
  [318, 82, 199, 260],
  [338, 78, 187, 253],
  [365, 96, 168, 271],
  [462, 105, 67, 312],
  [502, 102, 65, 302],
  [517, 106, 60, 300],
  [580, 123, 82, 290],
  [594, 124, 77, 292],
  [660, 100, 133, 265],
].map(([y, x, d, w], i) => {
  const direction = y > 440 ? -1 : 1;
  const a = y + d * direction,
    b = x + d;
  const end = 465 + (i - 10) * 3;
  const corner = Math.max(w, b + 28);
  return {
    y,
    x: b,
    a,
    path: `M-10 ${y} H${x} L${b} ${a} H${corner} l${Math.abs(end - a)} ${end - a} H724`,
  };
});
export function CircuitScene({ closing = false }: { closing?: boolean }) {
  const uid = closing ? "exit" : "intro";
  const svg = useRef<SVGSVGElement>(null);
  const visible = useInView(svg);
  const reduced = useReducedMotion();
  const x = useSpring(0, { stiffness: 90, damping: 22 });
  const y = useSpring(0, { stiffness: 90, damping: 22 });
  useEffect(() => {
    const area = svg.current?.parentElement;
    if (!area || !visible || reduced || closing) return;
    function reset() {
      x.set(0);
      y.set(0);
    }
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const rect = area.getBoundingClientRect();
      x.set(((event.clientX - rect.left) / rect.width - 0.5) * 12);
      y.set(((event.clientY - rect.top) / rect.height - 0.5) * 8);
    };
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerleave", reset);
    return () => {
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerleave", reset);
      x.jump(0);
      y.jump(0);
    };
  }, [visible, reduced, closing, x, y]);
  return (
    <motion.svg
      ref={svg}
      style={{ x, y }}
      data-paused={!visible}
      className={h.circuit}
      viewBox="0 0 1440 700"
      preserveAspectRatio="none"
      aria-hidden="true"
      fill="none"
    >
      <defs>
        <linearGradient id={`${uid}ink`}>
          <stop stopColor="#574bc2" stopOpacity=".08" />
          <stop offset=".32" stopColor="#7367d7" />
          <stop offset=".78" stopColor="#aa8cff" />
          <stop offset="1" stopColor="#7450fa" />
        </linearGradient>
        <g id={`${uid}bus`}>
          {lanes.map(({ y, x, a, path }, i) => (
            <g key={y}>
              <path
                d={path}
                stroke={`url(#${uid}ink)`}
                opacity={i % 4 === 1 ? 0.9 : 0.42}
                strokeWidth={i % 4 === 1 ? 1.6 : 1}
              />
              {i % 3 !== 1 && (
                <circle
                  cx={x}
                  cy={a}
                  r={i % 2 ? 2.6 : 3.8}
                  fill="#161125"
                  stroke="#9986fa"
                  strokeWidth="1.5"
                />
              )}
              {i % 4 === 1 && (
                <path
                  className={h.spark}
                  d={path}
                  pathLength="100"
                  style={{ animationDelay: `-${i * 0.65}s` }}
                />
              )}
            </g>
          ))}
        </g>
      </defs>
      <use href={`#${uid}bus`} />
      <use href={`#${uid}bus`} transform="translate(1440 0) scale(-1 1)" />
    </motion.svg>
  );
}
