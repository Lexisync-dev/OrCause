import { Button, Tooltip, TooltipContent, TooltipTrigger } from "@workflow/ui";
import type { ComponentProps } from "react";

type Props = Omit<ComponentProps<typeof Button>, "title"> & {
  "aria-label": string;
  hint?: string;
  side?: "top" | "bottom";
};

export function CanvasButton({ hint, side = "bottom", ...props }: Props) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button type="button" size="icon-sm" variant="ghost" {...props} />
      </TooltipTrigger>
      <TooltipContent
        side={side}
        sideOffset={7}
        collisionPadding={8}
        className="max-w-64"
      >
        {hint ?? props["aria-label"]}
      </TooltipContent>
    </Tooltip>
  );
}
