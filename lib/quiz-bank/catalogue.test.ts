// The quiz catalogue (every physics theory topic) versus the planner catalogue
// (OSN topics only).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { validateQuizBank } from "./index";
import { quizFilePath, serializeQuizFile } from "./files";
import { loadQuizBank } from "./load";
import { planQuizSync, type QuizTopicRow } from "./sync";
import { NUMERIC } from "./test-fixtures";
import type { BankQuestion } from "./types";
import { gradeResponse } from "../quiz-types";
import {
  SYLLABI,
  getPlannerTopicIds,
  getQuizTopicIds,
  getQuizTopicLocation,
  isQuizOnlyTopic,
  quizTopicSelectOptions,
} from "../syllabus";

const all = getQuizTopicIds("physics");
const planner = new Set(getPlannerTopicIds("physics"));
const iphoOnly = all.filter((id) => !planner.has(id));
const practical = SYLLABI.physics.sections.filter((s) => s.part === "practical").map((s) => s.id);

const question = (topicId: string): BankQuestion => ({
  ...NUMERIC,
  topicId,
  key: `physics.${topicId}.basic.1`,
});

describe("physics quiz catalogue", () => {
  it("has 33 theory topics: 17 planner and 16 quiz-only", () => {
    expect(all).toHaveLength(33);
    expect(planner.size).toBe(17);
    expect(iphoOnly).toHaveLength(16);
  });

  it("accepts a question on every theory topic and offers each in Keystatic", () => {
    expect(validateQuizBank(all.map(question))).toEqual([]);
    expect(quizTopicSelectOptions("physics").map((o) => o.value)).toEqual(all);
  });

  it("rejects practical sections as topics", () => {
    expect(practical).toHaveLength(5);
    for (const id of practical) {
      expect(getQuizTopicLocation("physics", id), id).toBeUndefined();
      expect(validateQuizBank([question(id)]).join(), id).toContain("no quiz topic");
    }
  });

  it("keeps quiz-only topics out of the planner", () => {
    for (const id of iphoOnly) {
      expect(isQuizOnlyTopic("physics", id), id).toBe(true);
      expect(planner.has(id), id).toBe(false);
    }
    expect(isQuizOnlyTopic("physics", "vectors")).toBe(false);
    expect(isQuizOnlyTopic("physics", null)).toBe(false);
    expect(isQuizOnlyTopic("physics", "unknown-id")).toBe(false);
  });

  it("loads, grades and syncs a question on every quiz-only topic", async () => {
    const root = mkdtempSync(join(tmpdir(), "quiz-catalogue-"));
    try {
      mkdirSync(join(root, "content/quiz/physics"), { recursive: true });
      for (const id of iphoOnly) {
        writeFileSync(join(root, quizFilePath("physics", question(id).key)), serializeQuizFile(question(id)));
      }
      const { bank, problems } = await loadQuizBank(root);
      expect([...problems, ...validateQuizBank(bank)]).toEqual([]);
      expect(bank.map((q) => q.topicId).sort()).toEqual([...iphoOnly].sort());
      expect(
        gradeResponse(
          { type: "numeric_response", value: 2.35, tolerance: 0.01 },
          { type: "numeric_response", value: 2.35 },
        ),
      ).toBe(true);
      const rows: QuizTopicRow[] = iphoOnly.map((id) => ({
        id: `row-${id}`,
        subject: "physics",
        syllabusTopicId: id,
      }));
      const plan = planQuizSync(bank, [], rows);
      expect(plan.skippedNoTopic).toEqual([]);
      expect(plan.inserts).toHaveLength(16);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
