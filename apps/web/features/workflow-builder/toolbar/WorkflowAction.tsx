import {
  Button,
  Spinner,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workflow/ui";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";

type Props = Pick<
  ComponentProps<typeof Button>,
  "className" | "variant" | "disabled" | "onClick"
> & {
  label: string;
  hint?: string;
  icon: LucideIcon;
  pending?: boolean;
};

export function WorkflowAction({
  label,
  hint,
  icon: Icon,
  pending = false,
  disabled,
  ...props
}: Props) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          {...props}
          type="button"
          size="icon"
          aria-label={label}
          aria-busy={pending}
          disabled={disabled || pending}
        >
          {pending ? <Spinner /> : <Icon aria-hidden="true" />}
        </Button>
      </TooltipTrigger>
      <TooltipContent
        side="bottom"
        sideOffset={6}
        collisionPadding={10}
        className="max-w-64"
      >
        {hint ?? label}
      </TooltipContent>
    </Tooltip>
  );
}
