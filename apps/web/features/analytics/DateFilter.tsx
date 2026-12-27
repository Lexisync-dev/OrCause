import {
  Button,
  DateTimeField,
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@workflow/ui";
import { CalendarDays, ChevronDown } from "lucide-react";
import { useEffect, useState } from "react";
import { interval, type Period, rangeText, recentDays } from "./report";

export function DateFilter({
  value,
  onApply,
}: {
  value: Period;
  onApply: (period: Period) => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  const [mounted, ready] = useState(false);
  // The statically built page must not contain the date of the build.
  useEffect(() => ready(true), []);
  const valid = !!interval(draft.start, draft.end);
  function apply(next: Period) {
    onApply(next);
    setOpen(false);
  }
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setDraft(value);
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          aria-label="Choose date range"
          className="min-w-0 text-xs max-sm:flex-1"
        >
          <CalendarDays />
          <span className="truncate">
            {mounted ? rangeText(value) : "Last 7 days"}
          </span>
          <span className="text-muted-foreground">UTC</span>
          <ChevronDown />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[min(20rem,calc(100vw-24px))]"
        aria-label="Date range"
      >
        <PopoverTitle>Queue dates · UTC</PopoverTitle>
        <div className="flex flex-wrap gap-1.5 my-3">
          {[7, 30, 90].map((count) => (
            <Button
              variant="outline"
              className="grow text-xs"
              size="sm"
              key={count}
              aria-label={`Last ${count} days`}
              onClick={() => apply(recentDays(count))}
            >
              {count} days
            </Button>
          ))}
        </div>
        <form
          className="grid gap-3 text-xs"
          onSubmit={(e) => {
            e.preventDefault();
            if (valid) apply(draft);
          }}
        >
          {(["start", "end"] as const).map((key) => (
            <label htmlFor={`report-${key}`} key={key} className="grid gap-1">
              {key === "start" ? "From" : "Through"}
              <DateTimeField
                id={`report-${key}`}
                type="date"
                required
                value={draft[key]}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
              />
            </label>
          ))}
          {!valid && (
            <p role="alert" className="text-destructive">
              Choose 1–93 consecutive days.
            </p>
          )}
          <Button disabled={!valid} type="submit">
            Apply range
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
