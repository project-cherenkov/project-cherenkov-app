import * as React from "react";

import { cn } from "@/lib/utils";

// A native checkbox, so keyboard, form submission and assistive technology
// work as the browser provides. `accent-color` themes the tick; the box is
// 20px with a 44px hit area from the wrapping label (pass the label as
// `children`), and the control border token keeps the box visible at 3:1.
export type CheckboxProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type"> & {
  children?: React.ReactNode;
};

const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(({ className, children, ...props }, ref) => (
  <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 text-sm text-foreground">
    <input
      ref={ref}
      type="checkbox"
      className={cn(
        "h-5 w-5 shrink-0 rounded border-border-strong accent-[hsl(var(--brand))] disabled:cursor-not-allowed disabled:opacity-60 aria-[invalid=true]:outline aria-[invalid=true]:outline-2 aria-[invalid=true]:outline-danger",
        className,
      )}
      {...props}
    />
    {children}
  </label>
));
Checkbox.displayName = "Checkbox";

export { Checkbox };
