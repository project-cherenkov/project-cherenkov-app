"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { useTranslations } from "next-intl";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToggleChip } from "@/components/ui/toggle-chip";

// Pure so it can be unit-tested directly, without rendering ThemeToggle
// (which needs a real React render pass for its hooks — see
// theme-toggle.test.tsx).
export function nextTheme(current: string | undefined) {
  return current === "dark" ? "light" : "dark";
}

function useThemeToggle() {
  const { setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return {
    isDark: mounted && resolvedTheme === "dark",
    toggle: () => setTheme(nextTheme(resolvedTheme)),
  };
}

export function ThemeToggle({ className = "" }: { className?: string }) {
  const t = useTranslations("nav");
  const { isDark, toggle } = useThemeToggle();

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={toggle}
      aria-label={t("toggleTheme")}
      className={`h-10 w-10 rounded-md text-muted-foreground hover:bg-card hover:text-foreground sm:h-11 sm:w-11 ${className}`}
    >
      {isDark ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
    </Button>
  );
}

/** Full-width drawer row for the header's mobile menu. Leaves the drawer open so the change is visible. */
export function ThemeToggleRow({ className = "" }: { className?: string }) {
  const t = useTranslations("nav");
  const { isDark, toggle } = useThemeToggle();

  return (
    <button
      type="button"
      onClick={toggle}
      className={`flex min-h-12 w-full items-center gap-2 rounded-md px-3 text-left font-semibold text-foreground transition-colors hover:bg-muted ${className}`}
    >
      {isDark ? <Sun className="h-4 w-4" aria-hidden /> : <Moon className="h-4 w-4" aria-hidden />}
      {t("toggleTheme")}
    </button>
  );
}

const THEME_CHOICES = [
  { value: "system", key: "themeSystem" },
  { value: "light", key: "themeLight" },
  { value: "dark", key: "themeDark" },
] as const;

/**
 * System / Light / Dark. The icon button above only flips between light and
 * dark, so once it had been used there was no way back to "follow my device".
 * This reads the stored setting (`theme`), not the resolved one.
 */
export function ThemeChoice({ className = "" }: { className?: string }) {
  const t = useTranslations("nav");
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Until mounted the stored setting is unknown, so nothing is shown selected.
  const current = mounted ? (theme ?? "system") : null;

  return (
    <div role="group" aria-label={t("themeLabel")} className={`flex flex-wrap items-center gap-2 ${className}`}>
      <span className="text-sm font-semibold text-foreground">{t("themeLabel")}</span>
      {THEME_CHOICES.map((choice) => (
        <ToggleChip
          key={choice.value}
          selected={current === choice.value}
          onClick={() => setTheme(choice.value)}
        >
          {t(choice.key)}
        </ToggleChip>
      ))}
    </div>
  );
}
