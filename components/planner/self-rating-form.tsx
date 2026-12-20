"use client";

import { useMemo, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { controlClasses } from "@/components/ui/input";
import { saveTopicSelfRatings } from "@/lib/planner-settings-actions";
import { generateStudyPlan } from "@/lib/planner-actions";
import { SELF_RATING_MAX, SELF_RATING_MIN } from "@/lib/planner-vocab";
import type { TopicView } from "@/lib/plan-view";
import { cardClasses } from "@/components/ui/card";

export interface SelfRatingFormProps {
  topics: TopicView[];
  // Called once the plan has been generated.
  onDone: () => void;
  submitLabel: string;
}

const SCALE = Array.from({ length: SELF_RATING_MAX - SELF_RATING_MIN + 1 }, (_, i) => SELF_RATING_MIN + i);

export function SelfRatingForm({ topics, onDone, submitLabel }: SelfRatingFormProps) {
  const t = useTranslations("planner.ratings");
  const tErr = useTranslations("planner.errors");
  const [ratings, setRatings] = useState<Record<string, number>>(() =>
    Object.fromEntries(topics.filter((x) => x.selfRating !== null).map((x) => [x.syllabusTopicId, x.selfRating!])),
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const sections = useMemo(() => {
    const map = new Map<string, { name: string; topics: TopicView[] }>();
    for (const topic of topics) {
      const entry = map.get(topic.sectionId) ?? { name: topic.sectionName, topics: [] };
      entry.topics.push(topic);
      map.set(topic.sectionId, entry);
    }
    return [...map.values()];
  }, [topics]);

  const ratedCount = Object.keys(ratings).length;

  // "Set all to…" and "Decide later" act on one section at a time, so a long
  // syllabus is not 100 separate taps. An unrated topic stays "no opinion".
  function setSection(section: { topics: TopicView[] }, value: number | null) {
    setRatings((prev) => {
      const next = { ...prev };
      for (const topic of section.topics) {
        if (value === null) delete next[topic.syllabusTopicId];
        else next[topic.syllabusTopicId] = value;
      }
      return next;
    });
  }

  function submit() {
    setError(null);
    startTransition(async () => {
      // Only rated topics are sent; an unrated topic stays "no opinion" (0.5
      // prior) rather than being saved as a made-up middle rating.
      const payload = Object.entries(ratings).map(([syllabusTopicId, rating]) => ({ syllabusTopicId, rating }));
      if (payload.length > 0) {
        let saved: Awaited<ReturnType<typeof saveTopicSelfRatings>>;
        try {
          saved = await saveTopicSelfRatings(payload);
        } catch {
          setError(tErr("save_failed"));
          return;
        }
        if (!saved.ok) {
          switch (saved.reason) {
            case "unauthenticated":
              setError(tErr("unauthenticated"));
              break;
            case "invalid":
              setError(tErr("invalidRatings", { details: saved.message ?? "Unknown validation error." }));
              break;
            case "no_settings":
              setError(tErr("no_settings"));
              break;
            case "topics_not_seeded":
              setError(tErr("topics_not_seeded"));
              break;
            case "save_failed":
              setError(tErr("save_failed"));
              break;
          }
          return;
        }
      }
      let generated: Awaited<ReturnType<typeof generateStudyPlan>>;
      try {
        generated = await generateStudyPlan();
      } catch {
        setError(tErr("generate_failed"));
        return;
      }
      if (!generated.ok) {
        setError(tErr(generated.reason));
        return;
      }
      onDone();
    });
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-foreground/75">{t("scaleHelp")}</p>
      {sections.map((section) => (
        <fieldset key={section.name} className={`ui-rate-set ${cardClasses} p-4`}>
          <legend className="ui-rate-legend px-1 label-caps text-muted-foreground">
            {section.name}
          </legend>
          <div className="mb-2 flex justify-end">
            <select
              aria-label={t("setAllAria", { section: section.name })}
              className={`${controlClasses} w-auto text-xs`}
              value=""
              onChange={(event) => {
                const value = event.target.value;
                if (value === "") return;
                setSection(section, value === "clear" ? null : Number(value));
              }}
            >
              <option value="">{t("setAll")}</option>
              {SCALE.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
              <option value="clear">{t("decideLater")}</option>
            </select>
          </div>
          <ul className="divide-y divide-border">
            {section.topics.map((topic) => (
              <li key={topic.topicId} className="ui-rate-row flex flex-col gap-2 py-2 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-sm text-foreground">{topic.title}</span>
                {/* Native radios: one tab stop per topic and arrow keys come
                    free. The chosen value shows a fill, an ink outline AND a
                    check mark, so it never depends on colour alone. */}
                <div role="radiogroup" aria-label={t("scaleLegend", { topic: topic.title })} className="flex gap-1">
                  {SCALE.map((value) => (
                    <label key={value} className="relative cursor-pointer">
                      <input
                        type="radio"
                        name={`rating-${topic.syllabusTopicId}`}
                        value={value}
                        checked={ratings[topic.syllabusTopicId] === value}
                        onChange={() => setRatings((prev) => ({ ...prev, [topic.syllabusTopicId]: value }))}
                        className="peer sr-only"
                      />
                      <span
                        className="ui-rate relative flex h-11 w-11 items-center justify-center rounded-md border border-border-strong text-sm font-medium text-foreground transition-colors hover:bg-muted peer-checked:border-2 peer-checked:border-cherenkov-ink peer-checked:bg-cherenkov-blue peer-checked:text-cherenkov-ink peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background peer-checked:[&>svg]:block"
                      >
                        {value}
                        <Check aria-hidden className="absolute -right-1 -top-1 hidden h-3.5 w-3.5 rounded-full bg-cherenkov-ink p-0.5 text-cherenkov-white" />
                      </span>
                    </label>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </fieldset>
      ))}
      {/* Sticky, so on a long syllabus the count and the submit button stay in reach. */}
      <div className="ui-rate-bar sticky bottom-0 z-10 -mx-4 space-y-2 border-t border-border bg-background/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:-mx-6 sm:px-6">
        <Progress
          value={ratedCount}
          max={topics.length}
          label={t("progressLabel")}
          valueText={t("progress", { rated: ratedCount, total: topics.length })}
          showValue
        />
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <Button onClick={submit} disabled={pending}>{submitLabel}</Button>
      </div>
    </div>
  );
}
