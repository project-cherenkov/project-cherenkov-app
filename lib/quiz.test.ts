import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const fixture = vi.hoisted(() => ({
  rows: [] as unknown[],
  selectedColumns: null as Record<string, unknown> | null,
}));

vi.mock("@/lib/db", () => ({
  db: {
    select: (columns: Record<string, unknown>) => {
      fixture.selectedColumns = columns;
      const builder = {
        from: () => builder,
        innerJoin: () => builder,
        where: () => Promise.resolve(fixture.rows),
      };
      return builder;
    },
  },
}));

import { getAvailableQuizTopics, getQuizQuestionsForTopic } from "./quiz";
import { quizQuestions } from "./db/schema";
import { getPlannerTopicIds } from "./syllabus";

beforeEach(() => {
  fixture.selectedColumns = null;
  fixture.rows = [
    { id: "s", prompt: "P1", difficulty: "basic", content: { type: "single_choice", choices: ["a", "b"] } },
    { id: "m", prompt: "P2", difficulty: "intermediate", content: { type: "multiple_select", choices: ["a", "b", "c"] } },
    { id: "t", prompt: "P3", difficulty: "advanced", content: { type: "true_false_set", statements: ["x", "y", "z"] } },
    { id: "n", prompt: "P4", difficulty: "basic", content: { type: "numeric_response", unit: "au" } },
    { id: "bad", prompt: "P5", difficulty: "basic", content: { type: "essay" } },
  ];
});

describe("public quiz question read (answer-key privacy)", () => {
  it("never selects the answer-key column or the deprecated correct-index column", async () => {
    await getQuizQuestionsForTopic("topic-1");
    expect(Object.values(fixture.selectedColumns ?? {})).not.toContain(quizQuestions.answerKey);
    expect(Object.values(fixture.selectedColumns ?? {})).not.toContain(quizQuestions.correctChoiceIndex);
    expect(Object.keys(fixture.selectedColumns ?? {}).sort()).toEqual(["content", "difficulty", "id", "prompt"]);
  });

  it("selects the difficulty column and passes each question's label through to the client", async () => {
    const questions = await getQuizQuestionsForTopic("topic-1");
    expect(Object.values(fixture.selectedColumns ?? {})).toContain(quizQuestions.difficulty);
    expect(questions.map((q) => [q.id, q.difficulty])).toEqual([
      ["s", "basic"],
      ["m", "intermediate"],
      ["t", "advanced"],
      ["n", "basic"],
    ]);
  });

  it("returns only the type, prompt and display content for each of the four types, skipping corrupt rows", async () => {
    const questions = await getQuizQuestionsForTopic("topic-1");
    expect(questions.map((q) => q.id)).toEqual(["s", "m", "t", "n"]);
    expect(questions.map((q) => q.content.type)).toEqual(["single_choice", "multiple_select", "true_false_set", "numeric_response"]);
    const json = JSON.stringify(questions);
    for (const secret of ["correct", "isTrue", "truthValues", "tolerance", "answerKey", "value"]) {
      expect(json, secret).not.toContain(secret);
    }
  });

  it("even a row that wrongly carried key fields in its content would expose nothing extra", async () => {
    fixture.rows = [{ id: "n", prompt: "P", difficulty: "basic", content: { type: "numeric_response", unit: "au", value: 2.35, tolerance: 0.01 } }];
    const [q] = await getQuizQuestionsForTopic("topic-1");
    expect(q?.content).toEqual({ type: "numeric_response", unit: "au" });
  });
});

describe("available quiz topic discovery", () => {
  it("counts only parseable questions on quiz-catalogue topics and exposes no question content", async () => {
    const astronomySyllabusTopicId = getPlannerTopicIds("astronomy")[0]!;
    const physicsSyllabusTopicId = getPlannerTopicIds("physics")[0]!;
    fixture.rows = [
      {
        topicId: "astronomy-topic",
        subject: "astronomy",
        syllabusTopicId: astronomySyllabusTopicId,
        order: 2,
        content: { type: "single_choice", choices: ["a", "b"] },
      },
      {
        topicId: "astronomy-topic",
        subject: "astronomy",
        syllabusTopicId: astronomySyllabusTopicId,
        order: 2,
        content: { type: "numeric_response", unit: "au" },
      },
      {
        topicId: "astronomy-topic",
        subject: "astronomy",
        syllabusTopicId: astronomySyllabusTopicId,
        order: 2,
        content: { type: "essay" },
      },
      {
        topicId: "legacy-topic",
        subject: "astronomy",
        syllabusTopicId: "not-in-the-primary-syllabus",
        order: 1,
        content: { type: "single_choice", choices: ["a", "b"] },
      },
      {
        topicId: "physics-topic",
        subject: "physics",
        syllabusTopicId: physicsSyllabusTopicId,
        order: 1,
        content: { type: "true_false_set", statements: ["a", "b", "c"] },
      },
    ];

    const topics = await getAvailableQuizTopics();
    expect(topics).toEqual([
      {
        subject: "physics",
        topicId: "physics-topic",
        syllabusTopicId: physicsSyllabusTopicId,
        order: 1,
        questionCount: 1,
      },
      {
        subject: "astronomy",
        topicId: "astronomy-topic",
        syllabusTopicId: astronomySyllabusTopicId,
        order: 2,
        questionCount: 2,
      },
    ]);
    expect(Object.values(fixture.selectedColumns ?? {})).not.toContain(quizQuestions.answerKey);
    expect(Object.keys(fixture.selectedColumns ?? {}).sort()).toEqual([
      "content",
      "order",
      "subject",
      "syllabusTopicId",
      "topicId",
    ]);
    expect(JSON.stringify(topics)).not.toContain("content");
  });

  it("serves a quiz-only (IPhO) physics topic, but never a practical section", async () => {
    const row = { subject: "physics", order: 20, content: { type: "numeric_response", unit: "m" } };
    fixture.rows = [
      { ...row, topicId: "rel", syllabusTopicId: "relativity" },
      { ...row, topicId: "lab", syllabusTopicId: "practical-mechanics" },
    ];
    expect((await getAvailableQuizTopics()).map((t) => t.topicId)).toEqual(["rel"]);
  });

  it("returns no quiz choices when there are no eligible questions", async () => {
    fixture.rows = [];
    await expect(getAvailableQuizTopics()).resolves.toEqual([]);
  });
});

// Static guard: the client-side quiz components and the public read module must
// never mention the server-only answer key.
describe("client quiz code does not touch answer-key material", () => {
  const root = join(__dirname, "..");
  const files = [
    join(root, "lib/quiz.ts"),
    ...readdirSync(join(root, "components/quiz"))
      .filter((f) => /\.tsx?$/.test(f) && !f.includes(".test."))
      .map((f) => join(root, "components/quiz", f)),
  ];
  it.each(files)("%s", (file) => {
    const code = readFileSync(file, "utf8").replace(/\/\/.*$/gm, "");
    // (RevealedAnswer fields such as truthValues are fine in components: they
    // only ever hold a value the server returned AFTER submission.)
    expect(code).not.toMatch(/answerKey|answer_key/);
    if (file !== join(root, "lib/quiz.ts")) expect(code).not.toMatch(/@\/lib\/db/);
  });
});
