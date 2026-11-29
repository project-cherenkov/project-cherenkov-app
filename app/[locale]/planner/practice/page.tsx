import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { getCurrentUser } from "@/lib/auth-guard";
import { getAvailableQuizTopics } from "@/lib/quiz";
import { pageMetadata } from "@/lib/seo-metadata";
import { SUBJECTS } from "@/lib/subjects";
import { getPlannerTopicLocation, localize } from "@/lib/syllabus";
import { Link } from "@/i18n/routing";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "studyTools.practiceHub" });
  return pageMetadata({
    locale,
    path: "/planner/practice",
    title: t("title"),
    description: t("intro"),
    noindex: true,
  });
}

export default async function PracticePage() {
  const [locale, user] = await Promise.all([getLocale(), getCurrentUser()]);
  if (!user) redirect(`/${locale}/login`);

  const [t, tSubjects, topics] = await Promise.all([
    getTranslations("studyTools.practiceHub"),
    getTranslations("syllabus.subjects"),
    getAvailableQuizTopics(),
  ]);

  const groups = SUBJECTS.map((subject) => ({
    subject,
    topics: topics.flatMap((topic) => {
      if (topic.subject !== subject) return [];
      const location = getPlannerTopicLocation(subject, topic.syllabusTopicId);
      if (!location) return [];
      return [{
        ...topic,
        title: localize(location.subtopic?.name ?? location.topic.name, locale),
        section: localize(location.section.name, locale),
      }];
    }),
  })).filter((group) => group.topics.length > 0);

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6">
      <header>
        <h1 className="font-pixel text-3xl font-bold text-foreground">{t("title")}</h1>
        <p className="mt-2 text-foreground/75">{t("intro")}</p>
      </header>

      <section aria-labelledby="quiz-topics-heading" className="space-y-5">
        <h2 id="quiz-topics-heading" className="text-xl font-semibold text-foreground">
          {t("topicsHeading")}
        </h2>
        {groups.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">
            {t("noTopics")}
          </p>
        ) : (
          groups.map((group) => (
            <section key={group.subject} aria-labelledby={`subject-${group.subject}`}>
              <h3 id={`subject-${group.subject}`} className="mb-2 text-sm font-semibold text-foreground">
                {tSubjects(group.subject)}
              </h3>
              <ul className="grid gap-2 sm:grid-cols-2">
                {group.topics.map((topic) => (
                  <li key={topic.topicId}>
                    <Link
                      href={`/planner/${topic.subject}/${topic.topicId}`}
                      className="flex min-h-16 items-center justify-between gap-3 rounded-lg border border-border bg-card p-3 hover:bg-muted"
                    >
                      <span>
                        <span className="block text-sm font-medium text-foreground">{topic.title}</span>
                        <span className="block text-xs text-muted-foreground">{topic.section}</span>
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {t("questionCount", { count: topic.questionCount })}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </section>

      <section aria-labelledby="missed-questions-heading" className="rounded-lg border border-border bg-card p-4">
        <h2 id="missed-questions-heading" className="text-lg font-semibold text-foreground">
          {t("missedHeading")}
        </h2>
        <p className="mt-1 text-sm text-foreground/75">{t("missedIntro")}</p>
        <Link
          href="/planner/review"
          className="mt-3 inline-flex min-h-10 items-center rounded-md bg-foreground px-4 text-sm font-medium text-background hover:opacity-90"
        >
          {t("openMissed")}
        </Link>
      </section>
    </main>
  );
}
