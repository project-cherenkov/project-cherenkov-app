import type { Metadata } from "next";
import { getTranslations, getLocale } from "next-intl/server";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth-guard";
import { getTopicBySubjectAndId, getTopicStatus } from "@/lib/planner";
import { getQuizQuestionsForTopic } from "@/lib/quiz";
import { ChapterView } from "@/components/planner/chapter-view";
import { buttonVariants } from "@/components/ui/button";

// Per-user study pages: never offered to search engines, whatever the
// site-wide indexing switch says.
export const metadata: Metadata = { robots: { index: false, follow: false } };

// Route shape reserved since Phase 1 (see the prior placeholder's
// own comment, now replaced) — resolves against lib/planner.ts's
// The `[chapter]` segment is retained for URL compatibility, but contains a
// topic id so duplicate display chapters remain independently reachable.
export default async function PlannerChapterPage({
  params,
}: {
  params: Promise<{ subject: string; chapter: string }>;
}) {
  const { subject, chapter: topicId } = await params;

  const [t, tQuiz, locale, user] = await Promise.all([
    getTranslations("planner.chapter"),
    getTranslations("quiz"),
    getLocale(),
    getCurrentUser(),
  ]);

  // Defensive fallback only — middleware.ts already blocks this route for
  // unauthenticated requests (defense-in-depth).
  if (!user) {
    redirect(`/${locale}/login`);
  }

  const topic = await getTopicBySubjectAndId(subject, topicId);
  if (!topic) {
    notFound();
  }

  const [status, questions] = await Promise.all([
    getTopicStatus(user.id, topic.id),
    getQuizQuestionsForTopic(topic.id),
  ]);

  return (
    <ChapterView
      labels={{
        backToPlanner: t("backToPlanner"),
        openEditorial: t("openEditorial"),
        noEditorial: t("noEditorial"),
        statusDone: t("statusDone"),
        statusInProgress: t("statusInProgress"),
        statusNotStarted: t("statusNotStarted"),
      }}
      title={topic.title}
      status={status}
      editorialHref={
        topic.editorialSlug
          ? `/${locale}/archive/${topic.subject}/${topic.editorialSlug}`
          : null
      }
      plannerHref={`/${locale}/planner`}
      // The quiz has its own full-page home on the practice route (one place
      // to maintain, and room for long questions); this page links to it.
      quizLink={
        questions.length > 0 ? (
          <a
            href={`/${locale}/practice/${topic.subject}/${topic.id}`}
            className={buttonVariants({ size: "lg" })}
          >
            {tQuiz("startButton")}
          </a>
        ) : null
      }
    />
  );
}
