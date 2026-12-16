import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "ui-key inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 aria-pressed:bg-muted aria-pressed:ring-1 aria-pressed:ring-border-strong",
  {
    variants: {
      variant: {
        default:
          // Hover used to go to the lighter pastel, which reads as less
          // feedback; it now darkens a little, and darker again when pressed.
          "ui-key-primary bg-cherenkov-blue text-cherenkov-ink hover:brightness-95 active:brightness-90",
        outline:
          "border border-border-strong bg-transparent hover:bg-muted text-foreground",
        ghost:
          "ui-key-ghost bg-transparent hover:bg-muted text-foreground",
        link: "ui-key-link bg-transparent underline-offset-4 hover:underline p-0 h-auto text-foreground",
        // For actions that cannot be undone (delete account, discard). Outlined
        // in the danger colour, so it never competes with the primary button.
        destructive:
          "ui-key-destructive border border-danger bg-transparent text-danger hover:bg-danger hover:text-background",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "ui-key-sm h-9 rounded-md px-3 text-xs",
        lg: "h-11 rounded-md px-6",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  /** Shows a spinner, disables the button and sets aria-busy. Keep the label: it says what is happening. */
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, loading = false, disabled, children, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none"
        />
      ) : null}
      {children}
    </button>
  ),
);
Button.displayName = "Button";

export { Button, buttonVariants };
