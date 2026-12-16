import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { Link } from "@/i18n/routing";
import { PracticeTopics } from "@/components/planner/practice-topics";
import { getCurrentUser } from "@/lib/auth-guard";
import { pageMetadata } from "@/lib/seo-metadata";
import { getAvailableQuizTopics } from "@/lib/quiz";
import { SUBJECTS } from "@/lib/subjects";
import { getPlannerTopicLocation, localize } from "@/lib/syllabus";
import { pageShellClasses } from "@/components/ui/page-shell";
import { cardClasses } from "@/components/ui/card";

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
    path: "/practice",
    title: t("title"),
    description: t("intro"),
  });
}

export default async function PracticePage() {
  const [locale, user, topics] = await Promise.all([
    getLocale(),
    getCurrentUser(),
    getAvailableQuizTopics(),
  ]);
  const [t, tSubjects] = await Promise.all([
    getTranslations("studyTools.practiceHub"),
    getTranslations("syllabus.subjects"),
  ]);

  const groups = SUBJECTS.map((subject) => ({
    subject,
    topics: topics.flatMap((topic) => {
      if (topic.subject !== subject) return [];
      const location = getPlannerTopicLocation(subject, topic.syllabusTopicId);
      if (!location) return [];
      return [
        {
          ...topic,
          questionCountLabel: t("questionCount", { count: topic.questionCount }),
          title: localize(location.subtopic?.name ?? location.topic.name, locale),
          section: localize(location.section.name, locale),
        },
      ];
    }),
  }));
  const initialSubject = groups.find((group) => group.topics.length > 0)?.subject ?? SUBJECTS[0];

  return (
    <main className={pageShellClasses("app") + " space-y-8 py-10"}>
      <header>
        <h1 className="font-pixel text-3xl font-bold text-foreground">{t("title")}</h1>
        <p className="mt-2 text-foreground/75">{t("intro")}</p>
      </header>

      <PracticeTopics
        groups={groups}
        initialSubject={initialSubject}
        labels={{
          heading: t("topicsHeading"),
          subjectLabel: t("subjectLabel"),
          noTopics: t("noTopics"),
          takeQuiz: t("takeQuiz"),
          subjectNames: {
            informatics: tSubjects("informatics"),
            physics: tSubjects("physics"),
            astronomy: tSubjects("astronomy"),
          },
        }}
      />

      {user ? (
        <section
          aria-labelledby="missed-questions-heading"
          className={`${cardClasses} p-4`}
        >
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
      ) : null}
    </main>
  );
}
