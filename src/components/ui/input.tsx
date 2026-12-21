import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

export function Input({
  className,
  type = "text",
  ...props
}: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/20 disabled:bg-muted flex h-8 w-full min-w-0 rounded-md border px-2.5 py-1 text-xs shadow-xs transition-colors outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-60",
        className
      )}
      data-slot="input"
      type={type}
      {...props}
    />
  );
}
