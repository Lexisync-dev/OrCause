import { ImageResponse } from "next/og";

export function socialPreview(title: string) {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        background: "#101718",
        color: "#f7f5eb",
        height: "100%",
        width: "100%",
        padding: "62px 76px",
        fontWeight: 700,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          fontSize: 44,
          letterSpacing: -2,
        }}
      >
        <svg aria-hidden="true" width="66" height="55" viewBox="0 0 50 40">
          <path
            d="M8 20H14Q20 20 20 14T26 8H34M14 20Q20 20 20 26T26 32H34"
            fill="none"
            stroke="#f7c255"
            strokeWidth="5"
          />
          <rect x="0" y="12" width="16" height="16" rx="4" fill="#f7c255" />
          <circle cx="33" cy="8" r="8" fill="#f7c255" />
          <circle cx="33" cy="32" r="8" fill="#f7c255" />
        </svg>
        orCause
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 88,
          letterSpacing: -4,
          lineHeight: 1.04,
          width: 940,
          marginTop: 55,
        }}
      >
        {title}
      </div>
      <svg
        aria-hidden="true"
        width="1200"
        height="222"
        viewBox="0 0 1200 222"
        style={{ position: "absolute", bottom: 0, left: 0 }}
      >
        {Array.from({ length: 12 }, (_, i) => 202 - i * 8).map((y, i) => (
          <path
            key={y}
            d={`M0 ${y} H${275 + i * 5} l96 -96 H${710 - i * 4} l104 104 H1200`}
            stroke={i === 5 ? "#f7c255" : "#527276"}
            fill="none"
            strokeWidth={i === 5 ? 5 : 2}
          />
        ))}
        <rect
          x="469"
          y="8"
          width="112"
          height="112"
          rx="19"
          fill="#1d292b"
          stroke="#86d3ae"
          strokeWidth="3"
        />
        <path
          d="M498 64 l19 19 l36 -40"
          stroke="#86d3ae"
          strokeWidth="9"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>,
    { width: 1200, height: 630 },
  );
}
