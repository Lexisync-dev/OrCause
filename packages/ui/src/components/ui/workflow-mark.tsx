export function WorkflowMark() {
  return (
    <svg viewBox="0 0 40 40" width="26" height="26" aria-hidden="true">
      <path
        d="M10 20H14Q20 20 20 14T26 8H32M14 20Q20 20 20 26T26 32H32"
        fill="none"
        stroke="var(--execution-active)"
        strokeWidth="5"
      />
      <rect x="1" y="12" width="16" height="16" rx="5" fill="var(--primary)" />
      <circle cx="32" cy="8" r="8" fill="var(--execution-active)" />
      <circle cx="32" cy="32" r="8" fill="var(--primary)" />
    </svg>
  );
}
