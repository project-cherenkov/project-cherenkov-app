"use client";

import { useId } from "react";
import { useTranslations } from "next-intl";

import { ToggleChip } from "@/components/ui/toggle-chip";
import { useInterfaceStyle } from "@/components/site/use-interface-style";
import { ParticleSpeedSetting } from "@/components/site/particle-speed-setting";
import type { InterfaceStyle } from "@/lib/interface-style";

const CHOICES: InterfaceStyle[] = ["console", "classic"];

/**
 * "Interface style": Console or Classic (smooth). One component, mounted on the
 * account page (Appearance) and in the footer's Display settings dialog, so
 * signed-out visitors can reach it too. Not in the navbar by decision.
 */
export function InterfaceStyleSetting({ className = "" }: { className?: string }) {
  const t = useTranslations("displaySettings.interfaceStyle");
  const { choice, setStyle } = useInterfaceStyle();
  const helpId = useId();

  return (
    <div role="group" aria-label={t("label")} aria-describedby={helpId} className={className}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold text-foreground">{t("label")}</span>
        {CHOICES.map((value) => (
          <ToggleChip key={value} selected={choice === value} onClick={() => setStyle(value)}>
            {t(value)}
          </ToggleChip>
        ))}
      </div>
      <p id={helpId} className="mt-2 text-sm text-muted-foreground">
        {t("help")}
      </p>
      {/* Console only: the particles are part of that style. */}
      {choice === "console" ? <ParticleSpeedSetting className="mt-5" /> : null}
    </div>
  );
}
