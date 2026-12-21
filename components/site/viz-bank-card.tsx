import { useTranslations } from "next-intl";

import { EngineGlyph } from "@/components/site/engine-glyph";
import { Chip } from "@/components/ui/chip";
import { cardClasses, interactiveCardClasses, unitClasses } from "@/components/ui/card";
import { Link } from "@/i18n/routing";
import { usagePreview, type VizBankEntry } from "@/lib/viz-bank";

// One visualization in the bank, in the console card anatomy (see
// docs/design/console-ui.md, "Cards"): a header strip, the engine's glyph, a
// body, and no footer strip. In classic the strip is the chip row it would be
// on an editorial card and the glyph is not drawn.
//
// The strip carries the engine's real id, as the visualization frame's
// nameplate does, so nothing is numbered or invented. The pages that use the
// visualization are listed in a recessed readout at the bottom of the body:
// at most VIZ_BANK_PREVIEW rows, then "+N more" (the entry's own page has
// them all). The decorative kind tag ("ED", "MAT") sits beside the full word,
// which stays in the accessibility tree.
export function VizBankCard({ entry, locale }: { entry: VizBankEntry; locale: string }) {
  const t = useTranslations("visualizations");
  const tSubjects = useTranslations("syllabus.subjects");
  const { shown, more } = usagePreview(entry);
  const other = (lang: string | undefined) => (lang === undefined || lang === locale ? undefined : lang);

  return (
    <Link
      href={`/visualizations/${entry.id}`}
      className={`group flex h-full min-w-0 flex-col p-5 ${cardClasses} ${interactiveCardClasses} ${unitClasses} ui-unit-card`}
    >
      <div className="ui-strip ui-strip-top flex flex-wrap items-center gap-2">
        <span aria-hidden="true" className="ui-id ui-caps hidden ui-show-inline-flex items-center gap-2">
          <i className="ui-led" />
          {entry.engine}
        </span>
        {entry.subject ? (
          <Chip variant="subject" className="label-code text-brand">
            {tSubjects(entry.subject)}
          </Chip>
        ) : null}
      </div>
      <EngineGlyph engine={entry.engine} />
      <div className="ui-unit-body flex flex-1 flex-col">
        <h2
          lang={other(entry.titleLang)}
          className="ui-title mt-3 text-lg font-semibold text-foreground group-hover:underline"
        >
          {entry.title}
        </h2>
        <p className="label-mono mt-1">{t(`engines.${entry.engine}` as never)}</p>
        {entry.description ? (
          <p lang={other(entry.descriptionLang)} className="mt-2 line-clamp-3 text-sm text-foreground/80">
            {entry.description}
          </p>
        ) : null}

        <div className="mt-auto pt-4">
        <div className="ui-uses">
          <p className="ui-uses-head ui-caps text-sm font-medium text-foreground">
            {t("usedIn", { count: entry.usedIn.length })}
          </p>
          <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
            {shown.map((usage) => (
              <li key={`${usage.kind}-${usage.subject}-${usage.slug}`} className="ui-uses-row">
                <span className="ui-uses-kind">
                  <span className="ui-vh">{t(usage.kind)}: </span>
                  <span aria-hidden="true" className="ui-uses-tag hidden ui-show-inline">
                    {t(usage.kind === "editorial" ? "editorialShort" : "materialShort")}
                  </span>
                </span>
                <span lang={other(usage.titleLang)} className="ui-uses-title truncate">
                  {usage.title}
                </span>
              </li>
            ))}
            {more > 0 ? <li className="ui-uses-row ui-uses-more">{t("more", { count: more })}</li> : null}
          </ul>
        </div>
        </div>
      </div>
    </Link>
  );
}
