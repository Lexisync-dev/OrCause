import type { PlaygroundKind } from "@workflow/contracts";
import type { ReactElement } from "react";
import s from "./node.module.css";

// Icon colors belong to the operation. Execution state and port colors stay
// independent. Both theme variants use the same geometry and transparent gaps.
const githubIcon = {
  ink: "blue",
  art: (
    <g fill="var(--foreground)" stroke="none">
      <path d="M16 1a15 15 0 0 0-4.7 29.25c.75.14 1-.32 1-.72v-2.8c-4.1.9-5-1.8-5-1.8-.7-1.7-1.65-2.1-1.65-2.1-1.35-.93.1-.91.1-.91 1.5.1 2.3 1.54 2.3 1.54 1.35 2.3 3.52 1.64 4.38 1.25.14-.98.53-1.65.96-2.03C10 22.3 6.5 21 6.5 15.3c0-1.65.58-3 1.55-4.05-.15-.38-.67-1.92.15-4 0 0 1.28-.41 4.16 1.54a14 14 0 0 1 7.28 0c2.88-1.95 4.16-1.54 4.16-1.54.82 2.08.3 3.62.15 4 .97 1.05 1.55 2.4 1.55 4.05 0 5.7-3.5 7-6.9 7.38.55.47 1.09 1.4 1.09 2.84v4.01c0 .4.26.87 1 .72A15 15 0 0 0 16 1Z" />
    </g>
  ),
} as const;
const inks = {
  coral: "light-dark(#dc492f, #ff8068)",
  rose: "light-dark(#d32d60, #ff759e)",
  violet: "light-dark(#7950ce, #b69aff)",
  blue: "light-dark(#3465d9, #88acff)",
  cyan: "light-dark(#007fac, #57ccf3)",
  teal: "light-dark(#008378, #48d6bd)",
  green: "light-dark(#238640, #67d98a)",
  orange: "light-dark(#c35d0b, #ffa65c)",
};

// A 32-unit grid leaves room for the round stroke caps even in small menus.
const icons = {
  manual: {
    ink: "coral",
    art: (
      <>
        <path d="M10 3v3M3 10h3M5 5l2 2m9-1 2-2M6 16l-2 2" strokeWidth="2.6" />
        <path
          d="m10 10 5.5 17 3.2-6 7 7 2.3-2.3-7-7 6-3.2Z"
          fill="currentColor"
          strokeWidth="2.4"
        />
      </>
    ),
  },
  schedule: {
    ink: "green",
    art: (
      <>
        <circle cx="16" cy="16" r="13" />
        <path d="M16 8v8l5 3" />
      </>
    ),
  },
  errorTrigger: {
    ink: "rose",
    art: (
      <path
        stroke="none"
        fill="currentColor"
        fillRule="evenodd"
        d="M13.5 4.5a2.9 2.9 0 0 1 5 0l12 21a2.8 2.8 0 0 1-2.5 4H4a2.8 2.8 0 0 1-2.5-4Zm4 5.5-7 10H15l-1 6 7.5-10.5H17Z"
      />
    ),
  },
  webhook: {
    ink: "rose",
    art: (
      <>
        <path
          d="M21 11a6 6 0 1 0-8 2L8 23m-5-3a6 6 0 1 0 11 3h10m-2 5.7a6 6 0 1 0-1-11L16 8"
          strokeWidth="3"
        />
        <g fill="currentColor" stroke="none">
          <circle cx="16" cy="8" r="2.4" />
          <circle cx="8" cy="23" r="2.4" />
          <circle cx="24" cy="23" r="2.4" />
        </g>
      </>
    ),
  },
  github: githubIcon,
  githubTrigger: {
    ink: "orange",
    art: (
      <>
        <g transform="scale(.78)">{githubIcon.art}</g>
        <path
          fill="currentColor"
          stroke="none"
          d="M27 13 17 25h6l-1 7 10-13h-6z"
        />
      </>
    ),
  },
  notionTrigger: {
    ink: "violet",
    art: (
      <path d="M4 3h22l2 4v13M4 3l3 5h21M7 8v20H4V3M11 23V13l10 10V13M26 19l-4 6h5l-2 6 7-8h-5l2-4z" />
    ),
  },
  slackTrigger: {
    ink: "violet",
    art: (
      <g stroke="none">
        <rect fill="#36c5f0" x="2" y="9" width="13" height="6" rx="3" />
        <rect fill="#2eb67d" x="16" y="2" width="6" height="13" rx="3" />
        <rect fill="#e01e5a" x="9" y="16" width="6" height="13" rx="3" />
        <path fill="#e9a820" d="M26 11 16 24h6l-1 8 11-14h-7z" />
      </g>
    ),
  },
  redisTrigger: {
    ink: "coral",
    art: (
      <>
        <path d="M3 7l13-5 13 5-13 5zM3 14l10 4M3 21l10 4" />
        <path fill="currentColor" d="M21 13h7l-5 7h7L17 31l3-8h-6z" />
      </>
    ),
  },
  rabbitmqTrigger: {
    ink: "orange",
    art: (
      <>
        <path d="M2 3h5v10h4V3h5v10h3M2 3v24h10" />
        <path fill="currentColor" d="M21 13h7l-5 7h7L17 31l3-8h-6z" />
      </>
    ),
  },
  kafkaTrigger: {
    ink: "violet",
    art: (
      <>
        <path d="M10 12V6m0 16v-5m3-5 7-6M10 2a2 2 0 1 0 .01 0M10 11a4 4 0 1 0 .01 0M10 22a3 3 0 1 0 .01 0M22 2a3 3 0 1 0 .01 0" />
        <path fill="currentColor" d="M21 13h7l-5 7h7L17 31l3-8h-6z" />
      </>
    ),
  },
  telegramTrigger: {
    ink: "blue",
    art: (
      <>
        <path d="M2 14L30 3l-1 7M2 14l7 3 1 9 3-4M9 17L24 9" />
        <path fill="currentColor" d="M21 13h7l-5 7h7L17 31l3-8h-6z" />
      </>
    ),
  },
  s3Trigger: {
    ink: "teal",
    art: (
      <>
        <path d="M4 6Q16 -1 28 6L27 10M4 6Q16 14 28 6M4 6L7 26L13 28" />
        <path fill="currentColor" d="M21 13h7l-5 7h7L17 31l3-8h-6z" />
      </>
    ),
  },
  mongodbTrigger: {
    ink: "green",
    art: (
      <>
        <path
          fill="currentColor"
          stroke="none"
          d="M13 1C2 11 4 21 13 26C22 21 23 12 13 1Z"
        />
        <path d="M13 10V29" stroke="var(--background)" strokeWidth="1.6" />
        <path
          d="m26 14-7 9h6l-2 7 8-10h-6z"
          fill="currentColor"
          strokeWidth="1.2"
        />
      </>
    ),
  },
  mysqlTrigger: {
    ink: "cyan",
    art: (
      <>
        <ellipse cx="13" cy="7" rx="10" ry="4" />
        <path d="M3 7v16q0 4 10 4M23 7v4M3 15q0 4 9 4" />
        <circle cx="23" cy="22" r="8" />
        <path d="M23 18v4l3 2" />
      </>
    ),
  },
  postgresTrigger: {
    ink: "blue",
    art: (
      <>
        <ellipse cx="14" cy="7" rx="11" ry="4" />
        <path d="M3 7v17q0 5 12 5M25 7v6M3 16q0 4 13 4" />
        <path
          fill="currentColor"
          stroke="none"
          d="M23 13h6l-5 7h7L19 32l3-9h-6z"
        />
      </>
    ),
  },
  rabbitmq: {
    ink: "orange",
    art: <path d="M4 3h5v10h5V3h5v10h9v15H4ZM18 18v5h5v-5Z" />,
  },
  kafka: {
    ink: "violet",
    art: (
      <path d="M14 11V7m0 18v-4m5-8 5-4m-5 10 5 4M14 2a3 3 0 1 0 .1 0M14 11a5 5 0 1 0 .1 0M14 25a3 3 0 1 0 .1 0M26 4a3 3 0 1 0 .1 0M26 22a3 3 0 1 0 .1 0" />
    ),
  },
  s3: {
    ink: "teal",
    art: (
      <path d="M5 6Q16 -1 27 6L24 26Q16 32 8 26ZM5 6Q16 13 27 6M10 14v5q6 8 12 0v-5" />
    ),
  },
  discord: {
    ink: "violet",
    art: (
      <path d="M5 8l7-3 1 3h6l1-3 7 3 3 15-7 4-3-4H12l-3 4-7-4zM10 14a2 2 0 1 0 .01 0M22 14a2 2 0 1 0 .01 0" />
    ),
  },
  notion: {
    ink: "violet",
    art: (
      <path d="M4 3h22l2 4v22H6L4 25zM4 3l3 5h21M7 8v20M11 23V13l10 10V13M9 13h3M19 13h4" />
    ),
  },
  telegram: {
    ink: "blue",
    art: <path d="M2 14L30 3l-5 26-10-8-5 5-1-9zM9 17L24 9 15 21" />,
  },
  redis: {
    ink: "coral",
    art: (
      <>
        <path d="m2 9 14-6 14 6-14 6Z" fill="currentColor" />
        <path d="m2 15 14 6 14-6M2 21l14 6 14-6" strokeWidth="3.5" />
      </>
    ),
  },
  mongodb: {
    ink: "green",
    art: (
      <>
        <path
          d="M16 2C3 15 9 24 16 27 24 22 28 15 16 2Z"
          fill="currentColor"
          stroke="none"
        />
        <path d="M16 11v16" stroke="var(--background)" strokeWidth="1.3" />
        <path d="M16 27v3" strokeWidth="2" />
      </>
    ),
  },
  mysql: {
    ink: "blue",
    art: (
      <>
        <ellipse cx="15" cy="7" rx="11" ry="4" />
        <path d="M4 7v17q1 5 12 5M26 7v7M4 15q2 4 11 4M19 28V17l5 6 5-6v11" />
      </>
    ),
  },
  postgres: {
    ink: "blue",
    art: (
      <>
        <ellipse cx="16" cy="7" rx="12" ry="4" />
        <path d="M4 7v18a12 4 0 0 0 24 0V7M4 16a12 4 0 0 0 24 0" />
      </>
    ),
  },
  driveTrigger: {
    ink: "blue",
    art: (
      <path d="M3 21 12 4h8l9 16M12 4l8 15M20 4 7 28l-4-7h12M7 28h9M24 16l-5 8h5l-2 7 8-11h-6z" />
    ),
  },
  gmailTrigger: {
    ink: "coral",
    art: (
      <path d="M16 26H3V6h26v10M3 7l13 10L29 7M24 16l-5 8h5l-2 7 8-11h-6z" />
    ),
  },
  sheetsTrigger: {
    ink: "green",
    art: (
      <path d="M16 29H5V3h15l7 7v5M20 3v7h7M10 14h10M10 19h7M10 24h5M24 16l-5 8h5l-2 7 8-11h-6z" />
    ),
  },
  googleDrive: {
    ink: "blue",
    art: (
      <g stroke="none">
        <path fill="#34a853" d="M11 3h10L10 23H0z" />
        <path fill="#fbbc04" d="M11 3h10l11 20H22z" />
        <path fill="#4285f4" d="M0 23h32l-5 7H5z" />
      </g>
    ),
  },
  googleSheets: {
    ink: "green",
    art: (
      <g stroke="none">
        <path
          fill="#16a466"
          d="M6 1h13l8 8v20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V3a2 2 0 0 1 2-2z"
        />
        <path fill="#96ecc6" d="M19 1v8h8z" />
        <path
          stroke="white"
          strokeWidth="1.7"
          fill="none"
          d="M9 14h13v11H9zM9 19h13M15 14v11"
        />
      </g>
    ),
  },
  gmailSend: {
    ink: "violet",
    art: (
      <g fill="none" strokeWidth="5" strokeLinejoin="round">
        <path stroke="#4285f4" d="M4 27V8" />
        <path stroke="#34a853" d="M28 27V8" />
        <path stroke="#ea4335" d="M3 7l13 10L29 7" />
      </g>
    ),
  },
  slackSend: {
    ink: "violet",
    art: (
      <g stroke="none">
        {["#36c5f0", "#2eb67d", "#ecb22e", "#e01e5a"].map((fill, i) => (
          <g key={fill} fill={fill} transform={`rotate(${90 * i} 16 16)`}>
            <rect x="1" y="9" width="14" height="6" rx="3" />
            <path d="M15 7h-3a3 3 0 1 1 3-3Z" />
          </g>
        ))}
      </g>
    ),
  },
  httpRequest: {
    ink: "violet",
    art: (
      <>
        <circle cx="16" cy="16" r="13.5" strokeWidth="2.8" />
        <ellipse cx="16" cy="16" rx="6" ry="13.5" strokeWidth="2.4" />
        <path d="M4 11h24M4 21h24" strokeWidth="2.4" />
      </>
    ),
  },
  set: {
    ink: "blue",
    art: (
      <path
        fill="currentColor"
        stroke="none"
        d="M3 22 19 6l7 7L10 29l-8 1Zm18-18 1.5-1.5a3 3 0 0 1 4.2 0l2.8 2.8a3 3 0 0 1 0 4.2L28 11Z"
      />
    ),
  },
  math: {
    ink: "orange",
    art: <path d="M4 9h10M9 4v10m10-5h9M5 20l8 8m0-8-8 8m14-8h9m-9 7h9" />,
  },
  splitOut: {
    ink: "teal",
    art: (
      <path d="M3 16h9L25 4m-9 0h9v9M12 16l13 12m-9 0h9v-9" strokeWidth="3.5" />
    ),
  },
  filter: {
    ink: "cyan",
    art: (
      <path
        d="M3 5h26L19 17v8l-6 3V17Z"
        fill="currentColor"
        strokeWidth="2.5"
      />
    ),
  },
  sort: {
    ink: "blue",
    art: <path d="M8 4v24l-5-5m5 5 5-5M16 6h13M16 13h9m-9 7h5" />,
  },
  limit: {
    ink: "orange",
    art: <path d="M9 4H4v24h5M23 4h5v24h-5M11 11h10m-10 5h10m-10 5h6" />,
  },
  removeDuplicates: {
    ink: "teal",
    art: (
      <>
        <path d="M5 18V6a3 3 0 0 1 3-3h12" />
        <rect x="10" y="9" width="19" height="20" rx="3.5" />
        <path d="m15 19 3 3 6-6" strokeWidth="2.8" />
      </>
    ),
  },
  groupBy: {
    ink: "violet",
    art: (
      <path d="M8 3H4v10h4M8 19H4v10h4M13 5h15m-15 6h10m-10 10h15m-15 6h10" />
    ),
  },
  flatten: {
    ink: "cyan",
    art: (
      <>
        <path d="m3 10 13-7 13 7-13 7Z" fill="currentColor" strokeWidth="2" />
        <path d="m3 16 13 7 13-7M3 22l13 7 13-7" />
      </>
    ),
  },
  dateTime: {
    ink: "orange",
    art: (
      <>
        <path d="M11 26H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h17a2 2 0 0 1 2 2v2M10 3v6m9-6v6M4 13h10" />
        <circle cx="22" cy="22" r="8" strokeWidth="2.8" />
        <path d="M22 18v4l3 1.5" strokeWidth="2.4" />
      </>
    ),
  },
  text: {
    ink: "blue",
    art: <path d="M4 10V5h24v5M16 5v22m-5 0h10" strokeWidth="4" />,
  },
  aggregate: {
    ink: "violet",
    art: <path d="M26 9V5H6l11 11L6 27h20v-4" strokeWidth="4" />,
  },
  loopOverItems: {
    ink: "green",
    art: (
      <path d="M4 14v-3a3 3 0 0 1 3-3h20l-5-5m5 5-5 5m6 5v3a3 3 0 0 1-3 3H5l5 5m-5-5 5-5" />
    ),
  },
  subWorkflow: {
    ink: "blue",
    art: (
      <>
        <rect x="3" y="4" width="17" height="14" rx="3" />
        <path d="M7 10h5v4m-3-3 6 6" />
        <rect
          x="13"
          y="14"
          width="16"
          height="14"
          rx="3"
          fill="var(--background)"
        />
        <path d="M20 18l5 3-5 3Z" fill="currentColor" />
      </>
    ),
  },
  code: {
    ink: "orange",
    art: <path d="m10 8-8 8 8 8m12-16 8 8-8 8M19 4l-6 24" strokeWidth="3" />,
  },
  humanApproval: {
    ink: "blue",
    art: (
      <>
        <circle cx="11" cy="9" r="5" />
        <path d="M2 26v-3a8 7 0 0 1 8-6h2a8 7 0 0 1 4 1M17 23l4 4 9-11" />
      </>
    ),
  },
  waitForWebhook: {
    ink: "violet",
    art: (
      <>
        <path d="M3 7h14m-5-5 5 5-5 5M3 17v7h7" />
        <circle cx="21" cy="20" r="9.5" />
        <path d="M21 14v6l4 2" />
      </>
    ),
  },
  wait: {
    ink: "violet",
    art: (
      <>
        <circle cx="16" cy="16" r="13" />
        <path d="M12.5 11v10m7-10v10" strokeWidth="4" />
      </>
    ),
  },
  condition: {
    ink: "green",
    art: (
      <>
        <path d="M3 16h8c6 0 3-10 10-10h6M11 16c6 0 3 10 10 10h6" />
        <g fill="currentColor" stroke="none">
          <rect x="1" y="12.5" width="7" height="7" rx="1.5" />
          <rect x="23" y="2" width="8" height="8" rx="1.5" />
          <rect x="23" y="22" width="8" height="8" rx="1.5" />
        </g>
      </>
    ),
  },
  switch: {
    ink: "cyan",
    art: (
      <path
        d="M3 16h25m-4-4 4 4-4 4M7 16c6 0 6-11 12-11h4m-3-3 3 3-3 3M7 16c6 0 6 11 12 11h4m-3-3 3 3-3 3"
        strokeWidth="2.8"
      />
    ),
  },
  join: {
    ink: "blue",
    art: (
      <>
        <circle cx="11" cy="16" r="9" />
        <circle cx="21" cy="16" r="9" />
        <path
          d="M16 8.5a9 9 0 0 1 0 15 9 9 0 0 1 0-15"
          stroke="none"
          fill="currentColor"
        />
      </>
    ),
  },
  append: {
    ink: "teal",
    art: <path d="M4 6h23M4 13h23M4 20h10M4 27h10m10-9v10m-5-5h10" />,
  },
  merge: {
    ink: "green",
    art: (
      <path
        d="M3 6h3c7 0 6 10 13 10h9m-6-6 6 6-6 6M3 26h3c7 0 6-10 13-10"
        strokeWidth="3.8"
      />
    ),
  },
  stopAndError: {
    ink: "coral",
    art: (
      <path
        d="M11 2h10l9 9v10l-9 9H11l-9-9V11Zm3 6 0.5 11h3L18 8Zm2 13a2 2 0 1 0 0 4 2 2 0 1 0 0-4"
        fillRule="evenodd"
        fill="currentColor"
        stroke="none"
      />
    ),
  },
  respondToWebhook: {
    ink: "rose",
    art: (
      <path
        d="M3 14 14 4v6c10 0 15 6 15 17-3-6-8-9-15-9v6Z"
        fill="currentColor"
        strokeWidth="2.3"
      />
    ),
  },
  output: {
    ink: "teal",
    art: (
      <path d="M16 3v16m-6-6 6 6 6-6M4 18v7a3 3 0 0 0 3 3h18a3 3 0 0 0 3-3v-7" />
    ),
  },
} satisfies Record<
  PlaygroundKind,
  { ink: keyof typeof inks; art: ReactElement }
>;

export function Glyph({ kind }: { kind: PlaygroundKind }) {
  const { ink, art } = icons[kind];
  return (
    <svg
      aria-hidden="true"
      className={s.mark}
      width="32"
      height="32"
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ color: inks[ink] }}
      data-kind={kind}
    >
      {art}
    </svg>
  );
}
