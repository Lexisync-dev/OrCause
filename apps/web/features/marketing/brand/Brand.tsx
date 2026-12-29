import Link from "next/link";
import s from "../styles/site.module.css";

export function BranchMark() {
  return (
    <svg
      aria-hidden="true"
      width="36"
      height="36"
      viewBox="0 0 40 40"
      fill="currentColor"
    >
      <path
        d="M10 20H14Q20 20 20 14T26 8H32M14 20Q20 20 20 26T26 32H32"
        fill="none"
        stroke="currentColor"
        strokeWidth="5"
      />
      <rect x="1" y="12" width="16" height="16" rx="5" />
      <circle cx="32" cy="8" r="8" />
      <circle cx="32" cy="32" r="8" />
    </svg>
  );
}

export function Brand({ onClick }: { onClick?: () => void }) {
  return (
    <Link onClick={onClick} className={s.brand} href="/orcause">
      <BranchMark />
      orCause
    </Link>
  );
}
