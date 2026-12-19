"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Check, Minus, X } from "lucide-react";
import { Link } from "@/i18n/routing";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { submitQuizAttempt, type SubmitQuizResult } from "@/lib/quiz-actions";
import { QuestionInput } from "@/components/quiz/question-input";
import { QuestionChips, type ChipItem, type ChipState } from "@/components/quiz/quiz-progress";
import { useQuizDraftStorage } from "@/components/quiz/use-quiz-draft-storage";
import { draftProgress, draftToResponse, emptyDraft, type AnswerDraft } from "@/lib/quiz-draft";
import { quizDraftKey } from "@/lib/quiz-draft-storage";
import { MarkdownText } from "@/components/viz/shared/markdown-text";
import type { PublicQuizQuestion } from "@/lib/quiz";

export interface QuizSessionProps {
  topicId: string;
  questions: PublicQuizQuestion[];
  // Keys the saved answers, so two students on one device never share a draft.
  // Null (or omitted) is a guest.
  userId?: string | null;
}

type Feedback = Extract<SubmitQuizResult, { ok: true }>["results"];

function scrollToElement(element: HTMLElement) {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  element.scrollIntoView?.({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

// A topic's whole quiz on one page: every question is on screen at once, in a
// reading column, with a progress rail (side column on large screens, a strip
// under the header on small ones) to jump between them and a submit bar that
// stays within reach. Submitting calls lib/quiz-actions.ts's Server Action,
// which is the only place that ever sees `questions` alongside their real
// correct answers.
//
// Answers are kept in the browser as they are given (see
// use-quiz-draft-storage.ts), so a refresh does not lose them.
//
// Rendered within the already-established NextIntlClientProvider tree
// (app/[locale]/layout.tsx), so this uses useTranslations() directly. The page
// that renders it must import "katex/dist/katex.min.css" (MarkdownText's rule).
export function QuizSession({ topicId, questions, userId = null }: QuizSessionProps) {
  const t = useTranslations("quiz");
  const router = useRouter();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  // One draft per question id; a question with no entry is untouched.
  const [drafts, setDrafts] = useState<Record<string, AnswerDraft>>({});
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [score, setScore] = useState<number | null>(null);
  const [submitError, setSubmitError] = useState<"no_valid_answers" | null>(null);
  const [isPending, startTransition] = useTransition();
  const [saved, setSaved] = useState<boolean | null>(null);
  const [onlyIncorrect, setOnlyIncorrect] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLElement>(null);

  const { restoredCount, noteEdit, clear } = useQuizDraftStorage({
    storageKey: quizDraftKey(userId, topicId),
    questions,
    drafts,
    onRestore: setDrafts,
    active: feedback === null,
  });

  // After grading, bring the score summary into view and hand it keyboard focus.
  useEffect(() => {
    if (feedback === null || !summaryRef.current) return;
    scrollToElement(summaryRef.current);
    summaryRef.current.focus({ preventScroll: true });
  }, [feedback]);

  if (questions.length === 0) return null;

  const draftFor = (question: PublicQuizQuestion): AnswerDraft =>
    drafts[question.id] ?? emptyDraft(question.content);

  const resultById = new Map((feedback ?? []).map((result) => [result.questionId, result]));

  // Only complete, valid answers are submitted: a true/false question with an
  // unmarked statement, or a numeric field that is not a number, counts as
  // unanswered (no response row, per the existing partial-submission rules).
  const answeredResponses = questions.flatMap((question) => {
    const response = draftToResponse(draftFor(question));
    return response ? [{ questionId: question.id, response }] : [];
  });
  const total = questions.length;
  const answeredCount = answeredResponses.length;
  const unansweredCount = total - answeredCount;

  const stateOf = (question: PublicQuizQuestion): ChipState => {
    if (feedback !== null) {
      const result = resultById.get(question.id);
      return result ? (result.correct ? "correct" : "incorrect") : "skipped";
    }
    return draftProgress(draftFor(question));
  };

  const chipLabel = (state: ChipState, n: number) => {
    switch (state) {
      case "correct":
        return t("tabCorrect", { n });
      case "incorrect":
        return t("tabIncorrect", { n });
      case "answered":
        return t("tabAnswered", { n });
      case "partial":
        return t("tabPartial", { n });
      default:
        return t("tabUnanswered", { n });
    }
  };

  const questionDomId = (index: number) => `${uid}-q${index}`;
  const chips: ChipItem[] = questions.map((question, index) => {
    const state = stateOf(question);
    return { id: questionDomId(index), number: index + 1, state, label: chipLabel(state, index + 1) };
  });

  const correctCount = (feedback ?? []).filter((result) => result.correct).length;
  const incorrectIndices = questions.flatMap((question, index) =>
    resultById.get(question.id)?.correct === false ? [index] : [],
  );

  function focusQuestion(index: number) {
    const element = document.getElementById(questionDomId(index));
    if (!element) return;
    scrollToElement(element);
    element.focus({ preventScroll: true });
  }

  // A question hidden by the "only incorrect" filter is shown again first.
  function jumpTo(index: number) {
    const hidden = onlyIncorrect && chips[index]?.state !== "incorrect";
    if (hidden) {
      setOnlyIncorrect(false);
      requestAnimationFrame(() => requestAnimationFrame(() => focusQuestion(index)));
    } else {
      focusQuestion(index);
    }
  }

  function updateDraft(questionId: string, draft: AnswerDraft) {
    noteEdit(draft);
    setDrafts((prev) => ({ ...prev, [questionId]: draft }));
  }

  function handleSubmit() {
    setSubmitError(null);
    startTransition(async () => {
      const result = await submitQuizAttempt({ topicId, answers: answeredResponses });
      if (result.ok) {
        clear();
        setFeedback(result.results);
        setScore(result.score);
        setSaved(result.saved);
        router.refresh();
      } else {
        // `unauthenticated` (a real scenario if the session expires mid-quiz)
        // and any other reason fall back to one retry prompt; the answers stay
        // on the page and in storage, so nothing is lost.
        setSubmitError(result.reason);
      }
    });
  }

  function handleRetake() {
    clear();
    setDrafts({});
    setFeedback(null);
    setScore(null);
    setSaved(null);
    setSubmitError(null);
    setOnlyIncorrect(false);
    if (topRef.current) scrollToElement(topRef.current);
  }

  const visible = questions.flatMap((question, index) =>
    !onlyIncorrect || chips[index]!.state === "incorrect" ? [{ question, index }] : [],
  );

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_11rem] lg:gap-10">
      {/* Small screens: a strip pinned under the site header (--header-h). */}
      <div className="sticky top-[var(--header-h)] z-30 -mx-4 border-b border-border bg-background/95 px-4 pb-1 pt-2 backdrop-blur sm:-mx-6 sm:px-6 lg:hidden">
        <p className="label-mono mb-1.5">
          {t("answeredCount", { answered: answeredCount, total })}
        </p>
        <nav aria-label={t("progressLabel")}>
          <QuestionChips items={chips} onJump={jumpTo} layout="strip" />
        </nav>
      </div>

      {/* Large screens: the same shortcuts as a side rail. It comes first in
          the source so keyboard users meet it before the questions, and sits
          on the right so the questions line up with the page title. */}
      <div className="hidden lg:col-start-2 lg:row-start-1 lg:block">
        <div className="sticky top-[calc(var(--header-h)+1.5rem)]">
          <p className="label-mono mb-2">
            {t("answeredCount", { answered: answeredCount, total })}
          </p>
          <nav aria-label={t("progressLabel")}>
            <QuestionChips items={chips} onJump={jumpTo} layout="grid" />
          </nav>
        </div>
      </div>

      <div ref={topRef} className="min-w-0 scroll-mt-16 lg:col-start-1 lg:row-start-1">
        {feedback === null ? (
          <div className="mb-2 mt-4 lg:mt-0">
            <p className="label-mono">{t("draftHint")}</p>
            {restoredCount > 0 ? (
              <div
                role="status"
                className="mt-3 flex flex-wrap items-center gap-x-3 rounded-md bg-muted px-3 py-1 text-sm"
              >
                <span>{t("restoredNotice", { count: restoredCount })}</span>
                <button
                  type="button"
                  onClick={handleRetake}
                  className="min-h-11 font-medium text-brand underline underline-offset-4"
                >
                  {t("startOver")}
                </button>
              </div>
            ) : null}
          </div>
        ) : score !== null ? (
          <section
            ref={summaryRef}
            tabIndex={-1}
            aria-label={t("scoreLabel", { score: Math.round(score * 100) })}
            className="ui-card ui-unit ui-summary mb-6 mt-4 scroll-mt-40 rounded-md border border-border bg-card p-5 focus:outline-none lg:mt-0 lg:scroll-mt-20"
          >
            {/* The score is a large readout: the heading face in classic, the
                console mono in console (.ui-score). The pixel face is
                Neutrino's alone. */}
            <p className="ui-score font-heading text-5xl leading-none text-foreground">
              <span aria-hidden>{Math.round(score * 100)}%</span>
              <span className="sr-only">{t("scoreLabel", { score: Math.round(score * 100) })}</span>
            </p>
            <p className="mt-3 text-sm text-foreground/80">
              {t("scoreDetail", { correct: correctCount, total })}
              {unansweredCount > 0 ? ` ${t("unansweredCount", { count: unansweredCount })}` : ""}
            </p>
            {saved === false ? (
              <p role="status" className="mt-3 text-sm text-muted-foreground">
                {t("guestResultNotSaved")}{" "}
                <Link href="/login" className="font-medium text-brand underline underline-offset-2">
                  {t("signInToSave")}
                </Link>
              </p>
            ) : null}
            {incorrectIndices.length > 0 ? (
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => jumpTo(incorrectIndices[0]!)}>
                  {t("firstIncorrect")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  aria-pressed={onlyIncorrect}
                  onClick={() => setOnlyIncorrect((value) => !value)}
                >
                  {t("onlyIncorrect")}
                </Button>
              </div>
            ) : null}
          </section>
        ) : null}

        <ol className="ui-bays">
          {visible.map(({ question, index }) => {
            const result = resultById.get(question.id);
            const state = chips[index]!.state;
            const headingId = `${questionDomId(index)}-heading`;
            return (
              <li
                key={question.id}
                id={questionDomId(index)}
                tabIndex={-1}
                aria-labelledby={headingId}
                data-state={state}
                className="ui-bay ui-unit scroll-mt-40 border-t border-border py-8 first:border-t-0 first:pt-3 focus:outline-none lg:scroll-mt-20"
              >
                {/* Console (Bays): each question is a bay with a header strip.
                    Decoration only (the number is derived from the position,
                    and the difficulty is repeated from the chip below, which
                    stays the real text). Hidden in classic. */}
                <div aria-hidden="true" className="ui-strip ui-strip-top ui-caps hidden ui-show-flex">
                  <span className="ui-id inline-flex items-center gap-2">
                    <i className="ui-led" />
                    {`Q-${String(index + 1).padStart(2, "0")} / ${String(total).padStart(2, "0")}`}
                  </span>
                  <span>{t("difficultyLabel", { level: t(`difficulty.${question.difficulty}` as never) })}</span>
                </div>
                <div className="ui-bay-body grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[3rem_minmax(0,1fr)] sm:gap-x-4">
                  <span
                    aria-hidden
                    className="ui-qnum font-heading text-2xl leading-none text-muted-foreground sm:text-3xl"
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <h2 id={headingId} className="sr-only">
                      {t("questionCounter", { current: index + 1, total })}
                    </h2>
                    {/* Shown on every question, before and after grading. The
                        wording ("Difficulty: Basic") carries the meaning, so
                        it never depends on colour. What the levels mean is in
                        the Study planner docs. */}
                    <p className="ui-vh-chip mb-2">
                      <Chip variant="outline" data-difficulty={question.difficulty}>
                        {t("difficultyLabel", {
                          level: t(`difficulty.${question.difficulty}` as never),
                        })}
                      </Chip>
                    </p>
                    <MarkdownText
                      text={question.prompt}
                      className="mb-4 text-base font-medium leading-7 sm:text-lg"
                    />
                    <QuestionInput
                      content={question.content}
                      draft={draftFor(question)}
                      onChange={(draft) => updateDraft(question.id, draft)}
                      disabled={feedback !== null}
                      revealed={result?.correctAnswer ?? null}
                      submitted={result ? draftToResponse(draftFor(question)) : null}
                    />
                    {feedback !== null ? (
                      <p
                        className={
                          state === "correct"
                            ? "mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-success"
                            : state === "incorrect"
                              ? "mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-danger"
                              : "mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground"
                        }
                      >
                        {state === "correct" ? (
                          <Check className="h-4 w-4" aria-hidden />
                        ) : state === "incorrect" ? (
                          <X className="h-4 w-4" aria-hidden />
                        ) : (
                          <Minus className="h-4 w-4" aria-hidden />
                        )}
                        {state === "correct"
                          ? t("correct")
                          : state === "incorrect"
                            ? t("incorrect")
                            : t("notAnswered")}
                      </p>
                    ) : null}
                    {result?.explanation ? (
                      <div className="ui-expl mt-3 rounded-md bg-muted p-3 text-sm">
                        <p className="label-code mb-1">{t("explanation")}</p>
                        <MarkdownText text={result.explanation} />
                      </div>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>

        {/* The action stays in view while any question is on screen. The
            button is on the left because the Neutrino dock sits at the right
            edge of the viewport and must not cover it. */}
        <div className="sticky bottom-0 z-20 -mx-4 mt-2 border-t border-border bg-background/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
          {submitError ? (
            <p role="alert" className="mb-2 text-sm text-danger">
              {t("submitErrorGeneric")}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {feedback === null ? (
              <Button
                size="lg"
                onClick={handleSubmit}
                loading={isPending}
                disabled={answeredCount === 0}
              >
                {t("submit")}
              </Button>
            ) : (
              <Button size="lg" onClick={handleRetake}>
                {t("retake")}
              </Button>
            )}
            {feedback === null && answeredCount > 0 && unansweredCount > 0 ? (
              <p className="text-sm text-muted-foreground">
                {t("unansweredCount", { count: unansweredCount })}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
