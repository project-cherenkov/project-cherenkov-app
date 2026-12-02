import * as React from "react";

import { controlClasses } from "@/components/ui/input";
import { cn } from "@/lib/utils";

// Same border, target size and invalid styling as `Input`, so a text area is
// not a one-off. Pair it with `Field` for the label, hint and error wiring.
export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(({ className, rows = 4, ...props }, ref) => (
  <textarea ref={ref} rows={rows} className={cn(controlClasses, "min-h-24 resize-y", className)} {...props} />
));
Textarea.displayName = "Textarea";

export { Textarea };
