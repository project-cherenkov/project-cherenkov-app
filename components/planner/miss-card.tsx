"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/routing";
import { retryMissedQuestion, revealMissedAnswer } from "@/lib/misses-actions";
import { MarkdownText } from "@/components/viz/shared/markdown-text";
import { QuestionInput } from "@/components/quiz/question-input";
import { draftToResponse, emptyDraft, type AnswerDraft } from "@/lib/quiz-draft";
import type { QuestionContent, RevealedAnswer, SubmittedResponse } from "@/lib/quiz-types";
import { cardClasses } from "@/components/ui/card";

export interface MissCardData {
  questionId: string;
  prompt: string;
  // Public display data for the question's type; never the answer key.
  content: QuestionContent;
  difficulty: string;
  topicLabel: string;
  resolved: boolean;
  wrongCount: number;
  retryCount: number;
  // What the student submitted on the latest wrong answer; null if it was not
  // recorded. Rows from before the four question types are converted by
  // storedResponse() on the server.
  lastWrongResponse: SubmittedResponse | null;
  materialHref: string | null;
  editorials: { href: string; title: string }[];
}

type Answer = { correctAnswer: RevealedAnswer; explanation: string | null };

// One missed question. The correct answer is NOT in the page's HTML or props:
// it only arrives after the student retries or explicitly asks to see it
// (otherwise "try again" would be pointless). Retrying records a practice
// answer that can resolve the miss but does not touch the mastery estimate or
// the plan.
export function MissCard({ data }: { data: MissCardData }) {
  const t = useTranslations("review");
  const [draft, setDraft] = useState<AnswerDraft>(() => emptyDraft(data.content));
  const response = draftToResponse(draft);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [resolved, setResolved] = useState(data.resolved);
  const [retryResult, setRetryResult] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function check() {
    if (response === null) return;
    setError(null);
    startTransition(async () => {
      const result = await retryMissedQuestion({ questionId: data.questionId, response });
      if (!result.ok) {
        setError(t("error"));
        return;
      }
      setAnswer({ correctAnswer: result.correctAnswer, explanation: result.explanation });
      setRetryResult(result.correct);
      setResolved(result.correct);
    });
  }

  function reveal() {
    setError(null);
    startTransition(async () => {
      const result = await revealMissedAnswer(data.questionId);
      if (!result.ok) {
        setError(t("error"));
        return;
      }
      setAnswer({ correctAnswer: result.correctAnswer, explanation: result.explanation });
    });
  }

  return (
    <li className={`${cardClasses} p-5`}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="label-code">{data.topicLabel}</span>
        <span className="rounded border border-border px-1.5 py-0.5 text-muted-foreground">
          {t(`difficulty.${data.difficulty}` as never)}
        </span>
        <span
          className={
            resolved
              ? "rounded bg-success-bg px-1.5 py-0.5 font-medium text-success"
              : "rounded bg-warning-bg px-1.5 py-0.5 font-medium text-warning"
          }
        >
          {resolved ? t("resolved") : t("open")}
        </span>
        <span className="text-muted-foreground">
          {t("missedCount", { count: data.wrongCount })}
          {data.retryCount > 0 ? ` · ${t("retriedCount", { count: data.retryCount })}` : ""}
        </span>
      </div>

      <MarkdownText text={data.prompt} className="mt-3 text-foreground" />

      <div className="mt-4">
        <QuestionInput
          content={data.content}
          draft={draft}
          onChange={setDraft}
          disabled={pending || retryResult !== null}
          revealed={answer?.correctAnswer ?? null}
          submitted={data.lastWrongResponse}
          submittedMark={t("yourEarlierAnswer")}
        />
      </div>

      {retryResult !== null ? (
        <p role="status" className="mt-3 text-sm font-medium text-foreground">
          {retryResult ? t("retryCorrect") : t("retryWrong")}
        </p>
      ) : null}

      {answer?.explanation ? (
        <div className="mt-3 rounded-md bg-muted p-3 text-sm">
          <p className="label-code mb-1">{t("explanation")}</p>
          <MarkdownText text={answer.explanation} />
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {retryResult === null ? (
          <Button size="sm" onClick={check} disabled={pending || response === null}>
            {t("check")}
          </Button>
        ) : null}
        {answer === null ? (
          <Button size="sm" variant="outline" onClick={reveal} disabled={pending}>
            {t("showAnswer")}
          </Button>
        ) : null}
      </div>

      {data.materialHref || data.editorials.length > 0 ? (
        <div className="mt-4 border-t border-border pt-3 text-sm">
          <p className="label-code mb-1">{t("learnIt")}</p>
          <ul className="space-y-1">
            {data.materialHref ? (
              <li>
                <Link
                  href={data.materialHref}
                  className="text-cherenkov-blue-800 underline-offset-4 hover:underline dark:text-cherenkov-blue-pastel"
                >
                  {t("material")}
                </Link>
              </li>
            ) : null}
            {data.editorials.map((editorial) => (
              <li key={editorial.href}>
                <Link
                  href={editorial.href}
                  className="text-cherenkov-blue-800 underline-offset-4 hover:underline dark:text-cherenkov-blue-pastel"
                >
                  {editorial.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </li>
  );
}
