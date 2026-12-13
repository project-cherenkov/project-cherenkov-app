import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { Link } from "@/i18n/routing";
import { QuizSession } from "@/components/quiz/quiz-session";
import { getCurrentUser } from "@/lib/auth-guard";
import { getAvailableQuizTopics, getQuizQuestionsForTopic } from "@/lib/quiz";
import { getPlannerTopicLocation, localize } from "@/lib/syllabus";
import { pageMetadata } from "@/lib/seo-metadata";
import { pageShellClasses } from "@/components/ui/page-shell";
// The quiz renders prompts and choices through MarkdownText, which needs the
// KaTeX stylesheet on the page. Without it the maths shows twice (the visual
// layout plus KaTeX's hidden accessibility copy), e.g. "MV = 4.85MV = 4.85".
import "katex/dist/katex.min.css";

export const dynamic = "force-dynamic";

async function findPracticeTopic(subject: string, topicId: string) {
  const availableTopics = await getAvailableQuizTopics();
  const available = availableTopics.find(
    (topic) => topic.subject === subject && topic.topicId === topicId,
  );
  if (!available) return null;

  const location = getPlannerTopicLocation(subject, available.syllabusTopicId);
  return location ? { available, location } : null;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; subject: string; topicId: string }>;
}): Promise<Metadata> {
  const { locale, subject, topicId } = await params;
  const t = await getTranslations({ locale, namespace: "studyTools.practiceHub" });
  const topic = await findPracticeTopic(subject, topicId);
  const title = topic
    ? localize(topic.location.subtopic?.name ?? topic.location.topic.name, locale)
    : t("title");

  return pageMetadata({
    locale,
    path: `/practice/${subject}/${topicId}`,
    title,
    description: t("intro"),
  });
}

export default async function PracticeQuizPage({
  params,
}: {
  params: Promise<{ locale: string; subject: string; topicId: string }>;
}) {
  const { locale, subject, topicId } = await params;
  const topic = await findPracticeTopic(subject, topicId);
  if (!topic) notFound();

  const questions = await getQuizQuestionsForTopic(topicId);
  if (questions.length === 0) notFound();

  const [t, tSubjects, user] = await Promise.all([
    getTranslations("studyTools.practiceHub"),
    getTranslations("syllabus.subjects"),
    getCurrentUser(),
  ]);
  const title = localize(
    topic.location.subtopic?.name ?? topic.location.topic.name,
    locale,
  );
  const section = localize(topic.location.section.name, locale);
  const subjectName = tSubjects(topic.available.subject);

  return (
    <main className={pageShellClasses("app") + " space-y-6 py-10"}>
      <Link
        href="/practice"
        className="inline-flex min-h-11 items-center text-sm font-medium text-brand underline-offset-4 hover:underline"
      >
        {t("backToPractice")}
      </Link>
      <header>
        <p className="label-mono text-muted-foreground">{subjectName} · {section}</p>
        <h1 className="mt-2 font-pixel text-3xl font-bold text-foreground">{title}</h1>
        <p className="mt-2 text-foreground/75">{t("quizIntro")}</p>
      </header>
      <QuizSession topicId={topicId} questions={questions} userId={user?.id ?? null} />
    </main>
  );
}
