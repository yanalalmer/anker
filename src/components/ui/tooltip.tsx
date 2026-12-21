import {
  Content,
  Portal,
  Provider,
  Root,
  Trigger,
} from "@radix-ui/react-tooltip";
import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

export function TooltipProvider({
  delayDuration = 150,
  ...props
}: ComponentProps<typeof Provider>) {
  return <Provider delayDuration={delayDuration} {...props} />;
}

export function Tooltip(props: ComponentProps<typeof Root>) {
  return <Root data-slot="tooltip" {...props} />;
}

export function TooltipTrigger(props: ComponentProps<typeof Trigger>) {
  return <Trigger data-slot="tooltip-trigger" {...props} />;
}

export function TooltipContent({
  className,
  sideOffset = 6,
  children,
  ...props
}: ComponentProps<typeof Content>) {
  return (
    <Portal>
      <Content
        className={cn(
          "border-border bg-popover text-popover-foreground z-50 max-w-xs rounded-md border px-2.5 py-1.5 text-[11px] shadow-md",
          className
        )}
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        {...props}
      >
        {children}
      </Content>
    </Portal>
  );
}
