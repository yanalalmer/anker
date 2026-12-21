import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "#/lib/utils";

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap transition-colors [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-3",
  {
    defaultVariants: {
      variant: "secondary",
    },
    variants: {
      variant: {
        aiProposed: "border-ai-border bg-ai-surface text-ai-text",
        aiTrace:
          "border-ai-trace-border bg-ai-trace-surface text-ai-trace-text",
        default: "bg-primary text-primary-foreground border-transparent",
        highSeverity:
          "border-severity-high-border bg-severity-high-surface text-severity-high-text",
        humanVerified:
          "border-verified-border bg-verified-surface text-verified-text",
        outline: "border-border bg-background text-foreground",
        secondary: "border-border bg-muted text-foreground",
      },
    },
  }
);

export type BadgeProps = ComponentProps<"span"> &
  VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span
      className={cn(badgeVariants({ variant }), className)}
      data-slot="badge"
      {...props}
    />
  );
}

export { badgeVariants };
