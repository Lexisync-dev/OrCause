import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workflow/ui";
import { useViewport } from "@xyflow/react";
import {
  AlignHorizontalSpaceBetween,
  AlignVerticalSpaceBetween,
  Columns3,
  LayoutGrid,
  Rows3,
} from "lucide-react";
import s from "../builder.module.css";
import { useBuilderStore } from "../stores/useBuilderStore";

export function AlignmentGuides() {
  const guides = useBuilderStore((state) => state.guides);
  const { x, y, zoom } = useViewport();
  if (!guides.length) return null;
  return (
    <div className={s.guides} aria-hidden="true">
      {guides.map(({ axis, at, start, end, distance }) => {
        const extra = distance ? 0 : 12;
        const length = (end - start) * zoom + extra * 2;
        return (
          <span
            key={`${axis}-${at}-${start}-${end}`}
            style={
              axis === "x"
                ? {
                    left: x + at * zoom,
                    top: y + start * zoom - extra,
                    height: length,
                    borderLeft: "1px dashed",
                  }
                : {
                    left: x + start * zoom - extra,
                    top: y + at * zoom,
                    width: length,
                    borderTop: "1px dashed",
                  }
            }
          >
            {distance !== undefined && distance * zoom > 26 && (
              <small
                style={{
                  top: axis === "x" ? "50%" : 0,
                  left: axis === "y" ? "50%" : 0,
                }}
              >
                {Math.round(distance)}
              </small>
            )}
          </span>
        );
      })}
    </div>
  );
}

export function ArrangeItems({ count }: { count: number }) {
  const arrange = useBuilderStore((state) => state.actions.arrange);
  return (
    <>
      <DropdownMenuItem onSelect={() => arrange("row")}>
        <Columns3 />
        Arrange in a row
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => arrange("column")}>
        <Rows3 />
        Arrange in a column
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        disabled={count < 3}
        onSelect={() => arrange("horizontal")}
      >
        <AlignHorizontalSpaceBetween />
        Distribute horizontally
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={count < 3}
        onSelect={() => arrange("vertical")}
      >
        <AlignVerticalSpaceBetween />
        Distribute vertically
      </DropdownMenuItem>
    </>
  );
}

export function ArrangeMenu({
  count,
  disabled,
}: {
  count: number;
  disabled: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="icon-sm"
          variant="ghost"
          title="Arrange selected nodes"
          aria-label="Arrange selected nodes"
          disabled={disabled}
        >
          <LayoutGrid />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <ArrangeItems count={count} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
