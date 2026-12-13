import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/lib/db";
import { quizQuestions, topics } from "@/lib/db/schema";
import { SUBJECTS, type Subject } from "@/lib/subjects";
import { getPlannerTopicIds } from "@/lib/syllabus";
import { parseQuestionContent, type QuestionContent } from "@/lib/quiz-types";
import type { QuestionDifficulty } from "@/lib/planner-vocab";

// What the browser may receive BEFORE submission: the question type, the
// prompt, the display content for that type (choices, statements, or the
// numeric unit) and the question's difficulty label. Never an answer key.
//
// The difficulty label is not secret (it says nothing about which answer is
// right) and is shown to students on every question. What each level means is
// defined in docs/engineering/osn-stage-calibration.md.
export interface PublicQuizQuestion {
  id: string;
  prompt: string;
  content: QuestionContent;
  difficulty: QuestionDifficulty;
}

export interface AvailableQuizTopic {
  subject: Subject;
  topicId: string;
  syllabusTopicId: string;
  order: number;
  questionCount: number;
}

const PLANNER_TOPIC_IDS_BY_SUBJECT = new Map(
  SUBJECTS.map((subject) => [subject, new Set(getPlannerTopicIds(subject))] as const),
);
const PLANNER_TOPIC_IDS = [...new Set(SUBJECTS.flatMap(getPlannerTopicIds))];

// Topic discovery only reads public question content, never answer keys.
export async function getAvailableQuizTopics(): Promise<AvailableQuizTopic[]> {
  const rows = await db
    .select({
      topicId: topics.id,
      subject: topics.subject,
      syllabusTopicId: topics.syllabusTopicId,
      order: topics.order,
      content: quizQuestions.content,
    })
    .from(quizQuestions)
    .innerJoin(topics, eq(quizQuestions.topicId, topics.id))
    .where(
      and(
        inArray(topics.subject, SUBJECTS),
        inArray(topics.syllabusTopicId, PLANNER_TOPIC_IDS),
        eq(quizQuestions.status, "reviewed"),
        eq(quizQuestions.archived, false),
      ),
    );

  const available = new Map<string, AvailableQuizTopic>();
  for (const row of rows) {
    const syllabusTopicId = row.syllabusTopicId;
    if (
      !syllabusTopicId ||
      !PLANNER_TOPIC_IDS_BY_SUBJECT.get(row.subject)?.has(syllabusTopicId) ||
      !parseQuestionContent(row.content)
    ) {
      continue;
    }

    const topic = available.get(row.topicId);
    if (topic) {
      topic.questionCount++;
    } else {
      available.set(row.topicId, {
        subject: row.subject,
        topicId: row.topicId,
        syllabusTopicId,
        order: row.order,
        questionCount: 1,
      });
    }
  }

  return [...available.values()].sort(
    (a, b) =>
      SUBJECTS.indexOf(a.subject) - SUBJECTS.indexOf(b.subject) ||
      a.order - b.order ||
      a.topicId.localeCompare(b.topicId),
  );
}

// Constraint: quiz_questions.answer_key (correct indices, truth
// values, expected numeric value and tolerance) must never be sent to the
// client before submission. This is the only place in the app that reads
// quiz_questions for display purposes, and it deliberately never selects that
// column — components/quiz/* only ever sees this shape.
export async function getQuizQuestionsForTopic(
  topicId: string,
): Promise<PublicQuizQuestion[]> {
  const rows = await db
    .select({
      id: quizQuestions.id,
      prompt: quizQuestions.prompt,
      content: quizQuestions.content,
      difficulty: quizQuestions.difficulty,
    })
    .from(quizQuestions)
    .where(
      and(
        eq(quizQuestions.topicId, topicId),
        eq(quizQuestions.status, "reviewed"),
        eq(quizQuestions.archived, false),
      ),
    );

  const questions: PublicQuizQuestion[] = [];
  for (const row of rows) {
    // A malformed content column is skipped, matching the scoring read.
    const content = parseQuestionContent(row.content);
    if (content) {
      questions.push({ id: row.id, prompt: row.prompt, content, difficulty: row.difficulty });
    }
  }
  return questions;
}
