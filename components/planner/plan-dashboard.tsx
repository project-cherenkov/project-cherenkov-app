"use client";

import { useState, useTransition } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CalendarExport } from "@/components/planner/calendar-export";
import { Link, useRouter } from "@/i18n/routing";
import { Button, buttonVariants } from "@/components/ui/button";
import { PageShell } from "@/components/ui/page-shell";
import { Progress } from "@/components/ui/progress";
import { generateStudyPlan, setPlanItemDone } from "@/lib/planner-actions";
import { STAGES } from "@/lib/osn-stages";
import { buildTodayList, groupItemsByWeek, type ItemView, type PlannerPageData } from "@/lib/plan-view";
import { SettingsForm } from "./settings-form";
import { SelfRatingForm } from "./self-rating-form";
import { cardClasses } from "@/components/ui/card";

type PlanData = Extract<PlannerPageData, { state: "plan" }>;

function formatDay(date: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

const hoursLabel = (minutes: number) => `${Math.round((minutes / 60) * 10) / 10}`;

export function PlanDashboard({ data }: { data: PlanData }) {
  const t = useTranslations("planner.plan");
  const tErr = useTranslations("planner.errors");
  const tCal = useTranslations("account.calendar");
  const tSubjects = useTranslations("syllabus.subjects");
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const stage = STAGES[data.settings.stage];
  const { summary } = data;
  const todayList = buildTodayList(data.items, data.today);
  const weeks = groupItemsByWeek(data.items, data.today);
  // The first open item that has something to start: a quiz item goes to its
  // quiz, anything else goes to the timer already pointed at that item.
  const nextItem = [...todayList.overdue, ...todayList.today, ...todayList.upNext].find((item) => !item.done) ?? null;
  const currentWeek = weeks[0] ?? null;
  const subjectName =
    data.settings.subject === "informatics" || data.settings.subject === "physics" || data.settings.subject === "astronomy"
      ? tSubjects(data.settings.subject)
      : data.settings.subject;
  const topicTitle = new Map(data.topics.map((x) => [x.topicId, x.title]));

  function regenerate() {
    setError(null);
    startTransition(async () => {
      const result = await generateStudyPlan();
      if (!result.ok) setError(tErr(result.reason));
      else router.refresh();
    });
  }

  return (
    <PageShell width="app" className="space-y-8 py-10">
      <header>
        <h1 className="text-3xl font-bold text-foreground">{t("title")}</h1>
        <p className="ui-register mt-2 text-foreground/75">
          {stage.label[locale as "en" | "id"]} · {subjectName} ·{" "}
          {t("daysLeft", { days: data.daysLeft })} · {t("hoursPerWeek", { hours: data.settings.hoursPerWeek })}
        </p>
        {data.stageDates?.status === "projected" ? (
          <p className="mt-1 text-sm font-medium text-warning">{t("projectedDates")}</p>
        ) : null}
        {/* Shown only when a person recorded checking the dates (SCHEDULE_VERIFIED_ON). */}
        {data.stageDates?.verifiedOn ? (
          <p className="mt-1 text-sm text-muted-foreground">
            {t("datesVerified", { date: data.stageDates.verifiedOn })}
          </p>
        ) : null}
      </header>

      {/* The one thing to do next, with a single obvious action. */}
      <section aria-labelledby="next-heading" className="ui-frame ui-unit rounded-lg border border-border-strong bg-card">
        <h2
          id="next-heading"
          className="ui-strip ui-strip-top ui-strip-frame ui-caps px-4 pt-4 label-caps text-muted-foreground"
        >
          {t("todayCardTitle")}
        </h2>
        <div className="ui-frame-body px-4 pb-4">
        {nextItem ? (
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-lg font-semibold text-foreground">{nextItem.title}</p>
              <p className="text-sm text-muted-foreground">
                {t(`kind.${nextItem.kind}`)}
                {nextItem.minutes !== null ? ` · ${t("todayCardMinutes", { minutes: nextItem.minutes })}` : ""}
              </p>
            </div>
            {nextItem.kind === "confirm" ? (
              <Link
                href={`/planner/${data.settings.subject}/${nextItem.topicId}`}
                className={buttonVariants({ size: "lg" })}
              >
                {t("takeQuiz")}
              </Link>
            ) : (
              <Link
                href={`/timer?planItem=${encodeURIComponent(nextItem.id)}`}
                aria-label={t("startAria", { title: nextItem.title })}
                className={buttonVariants({ size: "lg" })}
              >
                {t("start")}
              </Link>
            )}
          </div>
        ) : (
          <p className="mt-2 text-foreground/75">{t("allDoneToday")}</p>
        )}
        {currentWeek ? (
          <Progress
            className="mt-4"
            value={currentWeek.doneCount}
            max={currentWeek.itemCount}
            label={t("weekProgress")}
            valueText={t("weekProgressText", { done: currentWeek.doneCount, total: currentWeek.itemCount })}
            showValue
          />
        ) : null}
        </div>
      </section>

      <details className="ui-details rounded-lg border border-border">
        <summary className="ui-summary min-h-11 cursor-pointer px-4 py-3 text-sm font-medium">{tCal("addToCalendar")}</summary>
        <div className="p-4 pt-0">
          <CalendarExport variant="plan" />
        </div>
      </details>

      {!summary.feasible ? (
        <div role="status" className="rounded-lg border border-warning-border bg-warning-bg p-4 text-sm text-foreground">
          <p className="font-semibold">{t("infeasibleTitle")}</p>
          <p className="mt-1">
            {t("infeasibleBody", {
              needed: hoursLabel(summary.requiredMinutes),
              available: hoursLabel(summary.availableMinutes),
              short: hoursLabel(summary.shortfallMinutes),
            })}
          </p>
          {summary.droppedTopicIds.length > 0 ? (
            <p className="mt-2">
              {t("infeasibleDropped")}{" "}
              {summary.droppedTopicIds.slice(0, 8).map((id) => topicTitle.get(id) ?? id).join(", ")}
              {summary.droppedTopicIds.length > 8 ? "…" : ""}
            </p>
          ) : null}
        </div>
      ) : null}

      {data.staleSinceQuiz || data.settingsChanged ? (
        <div role="status" className={`flex flex-wrap items-center justify-between gap-3 ${cardClasses} p-4 text-sm`}>
          <p>{data.settingsChanged ? t("staleSettings") : t("staleQuiz")}</p>
          <Button size="sm" onClick={regenerate} disabled={pending}>{t("regenerate")}</Button>
        </div>
      ) : null}
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}

      <section aria-labelledby="today-heading">
        <h2 id="today-heading" className="text-xl font-semibold text-foreground">{t("today")}</h2>
        {todayList.overdue.length === 0 && todayList.today.length === 0 && todayList.upNext.length === 0 ? (
          <p className="mt-2 text-foreground/75">{t("nothingToday")}</p>
        ) : null}
        {todayList.overdue.length > 0 ? (
          <div className="mt-3">
            <h3 className="label-caps text-danger">{t("overdue")}</h3>
            <ItemList items={todayList.overdue} locale={locale} subject={data.settings.subject} showDate />
          </div>
        ) : null}
        {todayList.today.length > 0 ? <ItemList items={todayList.today} locale={locale} subject={data.settings.subject} /> : null}
        {todayList.upNext.length > 0 ? (
          <div className="mt-3">
            <h3 className="label-caps text-muted-foreground">{t("upNext")}</h3>
            <ItemList items={todayList.upNext} locale={locale} subject={data.settings.subject} showDate />
          </div>
        ) : null}
      </section>

      <section aria-labelledby="upcoming-heading">
        <h2 id="upcoming-heading" className="text-xl font-semibold text-foreground">{t("upcoming")}</h2>
        <div className="mt-3 space-y-3">
          {weeks.map((week, index) => (
            <details key={week.weekStart} open={index === 0} className={`ui-details ${cardClasses}`}>
              <summary className="ui-summary min-h-11 cursor-pointer px-4 py-3 text-sm font-medium text-foreground">
                {t("weekOf", { date: formatDay(week.weekStart, locale) })} ·{" "}
                {t("weekSummary", { hours: hoursLabel(week.minutes), done: week.doneCount, total: week.itemCount })}
              </summary>
              <div className="space-y-3 px-4 pb-4">
                {week.days.map((day) => (
                  <div key={day.date}>
                    <h3 className="label-caps text-muted-foreground">
                      {formatDay(day.date, locale)} · {day.minutes} {t("min")}
                    </h3>
                    <ItemList items={day.items} locale={locale} subject={data.settings.subject} />
                  </div>
                ))}
              </div>
            </details>
          ))}
          {weeks.length === 0 ? <p className="text-foreground/75">{t("nothingUpcoming")}</p> : null}
        </div>
      </section>

      <section aria-labelledby="topics-heading">
        <h2 id="topics-heading" className="text-xl font-semibold text-foreground">{t("topics")}</h2>
        <MasteryBar
          label={t("masteryBarLabel")}
          summary={t("masterySummary", {
            known: data.masteryCounts.known,
            uncertain: data.masteryCounts.uncertain,
            notKnown: data.masteryCounts.not_known,
            unverified: data.masteryCounts.unverified,
          })}
          segments={[
            { key: "known", label: t("status.known"), count: data.masteryCounts.known, className: "bg-success" },
            { key: "uncertain", label: t("status.uncertain"), count: data.masteryCounts.uncertain, className: "bg-warning" },
            { key: "not_known", label: t("status.not_known"), count: data.masteryCounts.not_known, className: "bg-danger" },
            { key: "unverified", label: t("status.unverified"), count: data.masteryCounts.unverified, className: "bg-border-strong" },
          ]}
        />
        <div className="mt-3 overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-card label-caps text-muted-foreground">
              <tr>
                <th className="px-3 py-2">{t("colTopic")}</th>
                <th className="px-3 py-2">{t("colRating")}</th>
                <th className="px-3 py-2">{t("colResult")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.topics.map((topic) => (
                <tr key={topic.topicId}>
                  <td className="px-3 py-2">
                    <Link href={`/planner/${data.settings.subject}/${topic.topicId}`} className="underline-offset-2 hover:underline">
                      {topic.title}
                    </Link>
                    <span className="block text-xs text-muted-foreground">{topic.sectionName}</span>
                  </td>
                  <td className="px-3 py-2">{topic.selfRating ?? "—"}</td>
                  <td className="px-3 py-2">
                    {topic.status === "unverified" ? (
                      <span className="text-muted-foreground">
                        {t("status.unverified")}
                        {!topic.canConfirm ? ` · ${t("noQuizYet")}` : ""}
                      </span>
                    ) : (
                      <span>
                        {t("resultDetail", {
                          status: t(`status.${topic.status}`),
                          percent: Math.round(topic.pHat * 100),
                          count: topic.answerCount,
                        })}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {summary.topicsWithoutQuiz > 0 ? (
          <p className="mt-2 text-xs text-muted-foreground">{t("noQuizNote", { count: summary.topicsWithoutQuiz })}</p>
        ) : null}
      </section>

      <section className="space-y-3">
        <details className={`ui-details ${cardClasses}`}>
          <summary className="ui-summary min-h-11 cursor-pointer px-4 py-3 text-sm font-medium text-foreground">{t("editRatings")}</summary>
          <div className="px-4 pb-4">
            <SelfRatingForm topics={data.topics} submitLabel={t("saveAndRegenerate")} onDone={() => router.refresh()} />
          </div>
        </details>
        <details className={`ui-details ${cardClasses}`}>
          <summary className="ui-summary min-h-11 cursor-pointer px-4 py-3 text-sm font-medium text-foreground">{t("editSettings")}</summary>
          <div className="px-4 pb-4">
            <SettingsForm
              initial={data.settings}
              submitLabel={t("saveAndRegenerate")}
              onSaved={({ subjectChanged }) => {
                if (subjectChanged) return router.refresh();
                regenerate();
              }}
            />
          </div>
        </details>
        <Button variant="outline" onClick={regenerate} disabled={pending}>{t("regenerate")}</Button>
      </section>
    </PageShell>
  );
}

// A stacked bar of how many topics are known, uncertain, not known or not yet
// checked. Colour is never the only cue: each segment has a text legend with
// its count, and the whole bar carries the original sentence as its text
// alternative.
function MasteryBar({
  label,
  summary,
  segments,
}: {
  label: string;
  summary: string;
  segments: { key: string; label: string; count: number; className: string }[];
}) {
  const total = segments.reduce((sum, segment) => sum + segment.count, 0);
  return (
    <div className="mt-3 space-y-2">
      <div
        role="img"
        aria-label={`${label}: ${summary}`}
        className="ui-mastery flex h-3 overflow-hidden rounded-full border border-border-strong bg-muted"
      >
        {total > 0
          ? segments
              .filter((segment) => segment.count > 0)
              .map((segment) => (
                <span
                  key={segment.key}
                  data-status={segment.key}
                  className={`ui-mastery-seg h-full ${segment.className}`}
                  style={{ width: `${(segment.count / total) * 100}%` }}
                />
              ))
          : null}
      </div>
      <ul aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-foreground">
        {segments.map((segment) => (
          <li key={segment.key} className="inline-flex items-center gap-1.5">
            <span data-status={segment.key} className={`ui-mastery-seg h-2.5 w-2.5 rounded-sm ${segment.className}`} />
            <span className="tabular-nums">{segment.count}</span> {segment.label}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ItemList({
  items,
  locale,
  subject,
  showDate = false,
}: {
  items: ItemView[];
  locale: string;
  subject: string;
  showDate?: boolean;
}) {
  const t = useTranslations("planner.plan");
  const tReason = useTranslations("planner.reason");
  const [pending, startTransition] = useTransition();
  const [doneOverride, setDoneOverride] = useState<Record<string, boolean>>({});
  const router = useRouter();

  function toggle(item: ItemView, done: boolean) {
    startTransition(async () => {
      const result = await setPlanItemDone(item.id, done);
      if (result.ok) {
        setDoneOverride((prev) => ({ ...prev, [item.id]: done }));
        router.refresh();
      }
    });
  }

  return (
    <ul className={`ui-log mt-2 divide-y divide-border ${cardClasses}`}>
      {items.map((item) => {
        const done = doneOverride[item.id] ?? item.done;
        const manual = item.kind !== "confirm";
        return (
          <li key={item.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
            <div className="min-w-0 flex-1">
              <p className={["text-sm font-medium", done ? "text-muted-foreground line-through" : "text-foreground"].join(" ")}>
                <span className="ui-tag mr-2 rounded bg-muted px-1.5 py-0.5 label-caps">
                  {t(`kind.${item.kind}`)}
                </span>
                <Link href={`/planner/${subject}/${item.topicId}`} className="underline-offset-2 hover:underline">
                  {item.title}
                </Link>
              </p>
              <p className="text-xs text-muted-foreground">
                {showDate ? `${formatDay(item.scheduledFor, locale)} · ` : ""}
                {item.minutes !== null ? `${item.minutes} ${t("min")} · ` : ""}
                {item.reason ? tReason(item.reason) : ""}
              </p>
            </div>
            {manual ? (
              <Button size="sm" variant="outline" disabled={pending} aria-pressed={done} onClick={() => toggle(item, !done)}>
                {done ? t("undo") : t("markDone")}
              </Button>
            ) : done ? (
              <span className="text-xs text-success">{t("quizTaken")}</span>
            ) : (
              <Link href={`/planner/${subject}/${item.topicId}`} className={buttonVariants({ size: "sm" })}>
                {t("takeQuiz")}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}
