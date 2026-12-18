"use client";

import { Select } from "@/components/ui/select";
import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/routing";
import { useSearchParams } from "next/navigation";
import { humanizeSlug } from "@/lib/utils";

interface ArchiveFiltersProps {
  subjects: string[];
  principles: string[];
  errorTypes: string[];
}

const SUBJECT_KEYS = ["informatics", "physics", "astronomy"];
function isKnownSubject(value: string): value is "informatics" | "physics" | "astronomy" {
  return SUBJECT_KEYS.includes(value);
}

const FILTER_KEYS = ["subject", "principle", "errorType", "tag", "sort"] as const;

export function ArchiveFilters({
  subjects,
  principles,
  errorTypes,
}: ArchiveFiltersProps) {
  const t = useTranslations("archive.filters");
  const tSubjects = useTranslations("syllabus.subjects");
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function setFilter(key: (typeof FILTER_KEYS)[number], value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value) {
      params.set(key, value);
    } else {
      params.delete(key);
    }
    router.push(`${pathname}?${params.toString()}`, { scroll: false });
  }

  // Sort is a view setting, not a filter: it does not light up "Clear".
  const hasActiveFilters = FILTER_KEYS.some((key) => key !== "sort" && searchParams.get(key));

  return (
    <div className="flex flex-wrap items-end gap-3">
      <FilterSelect
        label={t("subject")}
        allLabel={t("allSubjects")}
        value={searchParams.get("subject") ?? ""}
        options={subjects}
        labelFor={(value) => (isKnownSubject(value) ? tSubjects(value) : value)}
        onChange={(v) => setFilter("subject", v)}
      />
      <FilterSelect
        label={t("principle")}
        allLabel={t("allPrinciples")}
        value={searchParams.get("principle") ?? ""}
        options={principles}
        labelFor={humanizeSlug}
        help={t("principleHelp")}
        onChange={(v) => setFilter("principle", v)}
      />
      <FilterSelect
        label={t("errorType")}
        allLabel={t("allErrorTypes")}
        value={searchParams.get("errorType") ?? ""}
        options={errorTypes}
        labelFor={humanizeSlug}
        help={t("errorTypeHelp")}
        onChange={(v) => setFilter("errorType", v)}
      />
      <label className="flex w-full min-w-0 flex-col gap-1 sm:w-auto">
        <span className="label-code ui-caps">{t("sort")}</span>
        <Select
          value={searchParams.get("sort") === "oldest" ? "oldest" : "newest"}
          onChange={(event) => setFilter("sort", event.target.value === "newest" ? "" : event.target.value)}
          className="sm:w-auto sm:min-w-[9rem]"
        >
          <option value="newest">{t("newest")}</option>
          <option value="oldest">{t("oldest")}</option>
        </Select>
      </label>

      {searchParams.get("tag") && (
        // The active tag is removable on its own, without clearing the rest.
        <button
          type="button"
          onClick={() => setFilter("tag", "")}
          aria-label={t("removeTag", { tag: humanizeSlug(searchParams.get("tag") ?? "") })}
          className="ui-pill label-mono inline-flex min-h-11 items-center gap-2 rounded-full bg-cherenkov-pink/40 px-3 text-foreground hover:bg-cherenkov-pink/60 dark:bg-cherenkov-pink/25"
        >
          {t("tag")}: {humanizeSlug(searchParams.get("tag") ?? "")}
          <span aria-hidden="true">✕</span>
        </button>
      )}

      {hasActiveFilters && (
        <button
          type="button"
          onClick={() => router.push(pathname, { scroll: false })}
          className="ui-key label-code inline-flex min-h-11 items-center rounded-md border border-border-strong px-3 hover:bg-muted"
        >
          {t("clear")}
        </button>
      )}
    </div>
  );
}

function FilterSelect({
  label,
  allLabel,
  value,
  options,
  labelFor,
  help,
  onChange,
}: {
  help?: string;
  label: string;
  allLabel: string;
  value: string;
  options: string[];
  labelFor?: (value: string) => string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex w-full min-w-0 flex-col gap-1 sm:w-auto">
      <span className="label-code ui-caps">{label}</span>
      {help ? <span className="text-xs text-muted-foreground">{help}</span> : null}
      {/* Native <select> on purpose — best touch target + keyboard support
          on mobile for free, no custom listbox to maintain (mobile-first, touch-friendly, keyboard-operable). */}
      <Select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="sm:w-auto sm:min-w-[9rem] sm:max-w-full"
      >
        <option value="">{allLabel}</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {labelFor ? labelFor(opt) : opt}
          </option>
        ))}
      </Select>
    </label>
  );
}
