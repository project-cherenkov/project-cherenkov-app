"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

// One wiring for label, hint and error. It generates the ids, then hands the
// control `id`, `aria-describedby` (hint, then error) and `aria-invalid`, so a
// form no longer has to repeat the label-plus-span pattern by hand (the
// codebase had a single `aria-invalid`).
//
// The error is announced with role="alert" only when the caller says it
// appeared after a user action (`announceError`, the default). Pass
// `announceError={false}` for an error that is already on screen at load.
//
// Usage:
//   <Field label="Email" hint="We never share it." error={errors.email}>
//     {(control) => <Input type="email" {...control} />}
//   </Field>
export type FieldControlProps = {
  id: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
};

export type FieldProps = {
  label: React.ReactNode;
  /** Always-visible help, e.g. password rules. Read by assistive technology with the control. */
  hint?: React.ReactNode;
  /** Error text. Its presence marks the control invalid. */
  error?: React.ReactNode;
  announceError?: boolean;
  className?: string;
  /** An explicit id, if the control is also referenced elsewhere. */
  id?: string;
  children: (control: FieldControlProps) => React.ReactNode;
};

export function Field({
  label,
  hint,
  error,
  announceError = true,
  className,
  id,
  children,
}: FieldProps) {
  const generated = React.useId();
  const controlId = id ?? `field-${generated}`;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  const control: FieldControlProps = {
    id: controlId,
    ...(describedBy ? { "aria-describedby": describedBy } : {}),
    ...(error ? { "aria-invalid": true as const } : {}),
  };

  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={controlId} className="block text-sm font-medium text-foreground">
        {label}
      </label>
      {children(control)}
      {hint ? (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p
          id={errorId}
          role={announceError ? "alert" : undefined}
          className="text-xs font-medium text-danger"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}
