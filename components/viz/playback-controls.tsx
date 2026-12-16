"use client";

import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";

interface PlaybackControlsProps {
  /** Current position — a step index for discrete engines, or a 0–1000
   *  normalized time for continuous ones (see trajectory/orbital engines). */
  current: number;
  total: number;
  isPlaying: boolean;
  onPlayPause: () => void;
  onStep: (direction: -1 | 1) => void;
  onScrub: (value: number) => void;
  onReset: () => void;
  /** e.g. "Step 3 of 8" vs "t = 1.4s" — engine-specific formatting. */
  label: string;
  /** Optional overrides for engines whose position is not a "step" (the
   *  celestial-sphere explorer scrubs a sidereal time). Defaults are unchanged. */
  scrubLabel?: string;
  stepBackLabel?: string;
  stepForwardLabel?: string;
  resetLabel?: string;
  /** Turns Play off (reduced motion), with the reason shown as its tooltip. */
  playDisabled?: boolean;
  playDisabledReason?: string;
}

// Shared by all three viz engines ("playback controls
// (play/pause/step/scrub)") so the control surface feels identical whether
// you're stepping through a DP table or scrubbing a projectile's flight.
export function PlaybackControls({
  current,
  total,
  isPlaying,
  onPlayPause,
  onStep,
  onScrub,
  onReset,
  label,
  scrubLabel,
  stepBackLabel,
  stepForwardLabel,
  resetLabel,
  playDisabled = false,
  playDisabledReason,
}: PlaybackControlsProps) {
  const t = useTranslations("viz");

  return (
    <div className="mt-auto flex flex-col gap-2 border-t border-border pt-3 print:hidden">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label={stepBackLabel ?? t("stepBack")}
            onClick={() => onStep(-1)}
          >
            <SkipBack className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            variant="default"
            size="icon"
            aria-label={isPlaying ? t("pause") : t("play")}
            onClick={onPlayPause}
            disabled={playDisabled}
            title={playDisabled ? playDisabledReason : undefined}
          >
            {isPlaying ? (
              <Pause className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label={stepForwardLabel ?? t("stepForward")}
            onClick={() => onStep(1)}
          >
            <SkipForward className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={resetLabel ?? t("reset")}
            onClick={onReset}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
        {/* Announced politely when the reader steps or scrubs. While the
            visualization is auto-playing the label changes every frame, which
            would make a screen reader read out "t = 1.42s … 1.43s …"
            continuously — so the region goes quiet during playback. */}
        <div className="ui-status flex items-center">
          {/* Console style only: a square lamp with its own text, driven by
              the real play state. Not in the live region above, so it never
              adds announcements. */}
          <span className="ui-lamp hidden ui-show-inline-flex label-mono" data-on={isPlaying ? "true" : "false"}>
            <span aria-hidden="true" className="ui-lamp-box" />
            {isPlaying ? t("playing") : t("paused")}
          </span>
          <span className="label-mono" role="status" aria-live={isPlaying ? "off" : "polite"}>
            {label}
          </span>
        </div>
      </div>

      <Slider
        aria-label={scrubLabel ?? t("scrub")}
        min={0}
        max={total}
        step={1}
        value={[current]}
        onValueChange={([v]) => onScrub(v ?? 0)}
      />
    </div>
  );
}
