"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

// An on/off setting that takes effect immediately. A real <button role="switch">
// with aria-checked, not a styled checkbox. The state is a position change AND
// a fill change, so it does not depend on colour alone.
export type SwitchProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "role"> & {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
};

const Switch = React.forwardRef<HTMLButtonElement, SwitchProps>(
  ({ checked, onCheckedChange, className, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      role="switch"
      aria-checked={checked}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border border-border-strong transition-colors disabled:cursor-not-allowed disabled:opacity-60 [@media(pointer:coarse)]:h-8 [@media(pointer:coarse)]:w-14",
        checked ? "bg-brand" : "bg-muted",
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className={cn(
          "inline-block h-5 w-5 rounded-full bg-background shadow transition-transform motion-reduce:transition-none",
          checked ? "translate-x-6 [@media(pointer:coarse)]:translate-x-7" : "translate-x-1",
        )}
      />
    </button>
  ),
);
Switch.displayName = "Switch";

export { Switch };
