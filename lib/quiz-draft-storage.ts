// Browser-side saving of in-progress quiz answers, so a refresh, a crash or an
// accidentally closed tab does not throw away a long quiz. Pure (no React, no
// window access): the hook in components/quiz/use-quiz-draft-storage.ts does
// the reading and writing, and this file decides what is worth saving and what
// is safe to restore, so those rules are unit-tested.
//
// Only the student's own unsent answers are stored. Answer keys never reach
// the browser, so none can end up here.
import { draftProgress, type AnswerDraft } from "./quiz-draft";
import type { PublicQuizQuestion } from "./quiz";

export const DRAFT_VERSION = 1;
// A draft older than this is discarded rather than restored.
export const DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
// Numeric fields are saved this long after the last keystroke.
export const DRAFT_DEBOUNCE_MS = 500;
const MAX_NUMERIC_TEXT_LENGTH = 64;

export type DraftMap = Record<string, AnswerDraft>;

// One key per signed-in user and topic, so a second student on a shared device
// never sees the first one's answers. Guests share the "guest" slot.
export function quizDraftKey(userId: string | null | undefined, topicId: string): string {
  return `cherenkov:quiz-draft:v${DRAFT_VERSION}:${userId ?? "guest"}:${topicId}`;
}

// The text to store, or null when nothing is worth keeping (so the caller
// removes the entry instead of storing an empty one).
export function serialiseDrafts(drafts: DraftMap, now: number): string | null {
  const kept: DraftMap = {};
  for (const [questionId, draft] of Object.entries(drafts)) {
    if (draftProgress(draft) !== "unanswered") kept[questionId] = draft;
  }
  if (Object.keys(kept).length === 0) return null;
  return JSON.stringify({ v: DRAFT_VERSION, savedAt: now, drafts: kept });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isIndexBelow(value: unknown, length: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value < length;
}

// A stored draft is trusted only if it still fits the question as it is today:
// the same type, indices that exist, and one slot per statement. Anything else
// is dropped, because the bank can change between visits.
function validDraft(candidate: unknown, question: PublicQuizQuestion): AnswerDraft | null {
  if (!isRecord(candidate)) return null;
  const content = question.content;
  switch (content.type) {
    case "single_choice": {
      if (candidate.type !== "single_choice") return null;
      const index = candidate.choiceIndex;
      if (index === null) return { type: "single_choice", choiceIndex: null };
      return isIndexBelow(index, content.choices.length)
        ? { type: "single_choice", choiceIndex: index }
        : null;
    }
    case "multiple_select": {
      if (candidate.type !== "multiple_select" || !Array.isArray(candidate.choiceIndices)) return null;
      const indices: unknown[] = candidate.choiceIndices;
      if (!indices.every((index) => isIndexBelow(index, content.choices.length))) return null;
      const unique = [...new Set(indices as number[])].sort((a, b) => a - b);
      return { type: "multiple_select", choiceIndices: unique };
    }
    case "true_false_set": {
      if (candidate.type !== "true_false_set" || !Array.isArray(candidate.values)) return null;
      const values: unknown[] = candidate.values;
      if (values.length !== content.statements.length) return null;
      if (!values.every((value) => value === null || typeof value === "boolean")) return null;
      return { type: "true_false_set", values: values as (boolean | null)[] };
    }
    case "numeric_response": {
      if (candidate.type !== "numeric_response" || typeof candidate.text !== "string") return null;
      if (candidate.text.length > MAX_NUMERIC_TEXT_LENGTH) return null;
      return { type: "numeric_response", text: candidate.text };
    }
  }
}

export interface RestoredDrafts {
  drafts: DraftMap;
  // How many restored questions have something entered.
  count: number;
}

// Never throws: stored text is outside our control (another version of the
// app, a hand edit, a truncated write), so any problem simply restores nothing.
export function restoreDrafts(
  raw: string,
  questions: PublicQuizQuestion[],
  now: number,
): RestoredDrafts {
  const none: RestoredDrafts = { drafts: {}, count: 0 };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return none;
  }
  if (!isRecord(parsed) || parsed.v !== DRAFT_VERSION) return none;
  if (typeof parsed.savedAt !== "number" || !Number.isFinite(parsed.savedAt)) return none;
  if (now - parsed.savedAt > DRAFT_MAX_AGE_MS) return none;
  if (!isRecord(parsed.drafts)) return none;

  const drafts: DraftMap = {};
  for (const question of questions) {
    if (!Object.prototype.hasOwnProperty.call(parsed.drafts, question.id)) continue;
    const draft = validDraft(parsed.drafts[question.id], question);
    if (draft && draftProgress(draft) !== "unanswered") drafts[question.id] = draft;
  }
  return { drafts, count: Object.keys(drafts).length };
}
