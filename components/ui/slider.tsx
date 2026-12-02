"use client";

import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";

import { cn } from "@/lib/utils";

// Touch-friendly by default via Radix (pointer events, not hover) — meets
// the "nothing that depends on hover" rule in spec §7 for the viz sliders.
const Slider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root> & {
    /** Spoken value with its unit ("20 m/s"). Keeps the name stable, so a screen reader does not say the number twice. */
    valueText?: string;
  }
>(({ className, "aria-label": ariaLabel, "aria-labelledby": ariaLabelledBy, valueText, ...props }, ref) => (
  // The slider's accessible name has to sit on the THUMB (the element with
  // role="slider"), not on Radix's root wrapper. This used to hard-code
  // aria-label="value" on the thumb, which overrode every caller's own label —
  // so every slider in every visualization was announced as just "value".
  <SliderPrimitive.Root
    ref={ref}
    className={cn(
      "relative flex w-full touch-none select-none items-center py-3",
      className,
    )}
    {...props}
  >
    <SliderPrimitive.Track data-slider-part="track" className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-border-strong/40">
      <SliderPrimitive.Range data-slider-part="range" className="absolute h-full bg-cherenkov-blue-700 dark:bg-cherenkov-blue-pastel" />
    </SliderPrimitive.Track>
    <SliderPrimitive.Thumb
      data-slider-part="thumb"
      className="block h-6 w-6 rounded-full border-2 border-cherenkov-blue-700 bg-card shadow transition-colors focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 dark:border-cherenkov-blue-pastel"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-valuetext={valueText}
    />
  </SliderPrimitive.Root>
));
Slider.displayName = SliderPrimitive.Root.displayName;

export { Slider };
