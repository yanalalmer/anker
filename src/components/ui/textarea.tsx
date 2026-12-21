import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea
      className={cn(
        "border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/20 disabled:bg-muted flex min-h-[76px] w-full rounded-md border px-2.5 py-2 text-xs shadow-xs transition-colors outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-60",
        className
      )}
      data-slot="textarea"
      {...props}
    />
  );
}
