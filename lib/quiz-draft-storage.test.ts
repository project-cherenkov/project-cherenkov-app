import { describe, expect, it } from "vitest";
import {
  DRAFT_MAX_AGE_MS,
  quizDraftKey,
  restoreDrafts,
  serialiseDrafts,
  type DraftMap,
} from "./quiz-draft-storage";
import type { PublicQuizQuestion } from "./quiz";

const QUESTIONS: PublicQuizQuestion[] = [
  { id: "s1", prompt: "Single?", difficulty: "basic", content: { type: "single_choice", choices: ["A", "B", "C"] } },
  { id: "m1", prompt: "Multi?", difficulty: "intermediate", content: { type: "multiple_select", choices: ["A", "B", "C", "D"] } },
  { id: "t1", prompt: "TF?", difficulty: "advanced", content: { type: "true_false_set", statements: ["x", "y"] } },
  { id: "n1", prompt: "Num?", difficulty: "basic", content: { type: "numeric_response", unit: "au" } },
];

const NOW = 1_800_000_000_000;

const FULL: DraftMap = {
  s1: { type: "single_choice", choiceIndex: 2 },
  m1: { type: "multiple_select", choiceIndices: [0, 3] },
  t1: { type: "true_false_set", values: [true, null] },
  n1: { type: "numeric_response", text: "2,35" },
};

describe("quizDraftKey", () => {
  it("separates users and topics, and gives guests their own slot", () => {
    expect(quizDraftKey("u1", "topic-a")).not.toBe(quizDraftKey("u2", "topic-a"));
    expect(quizDraftKey("u1", "topic-a")).not.toBe(quizDraftKey("u1", "topic-b"));
    expect(quizDraftKey(null, "topic-a")).toContain("guest");
    expect(quizDraftKey(undefined, "topic-a")).toBe(quizDraftKey(null, "topic-a"));
  });
});

describe("serialiseDrafts", () => {
  it("returns null when nothing has been entered, so the entry gets removed", () => {
    expect(serialiseDrafts({}, NOW)).toBeNull();
    expect(
      serialiseDrafts(
        {
          s1: { type: "single_choice", choiceIndex: null },
          m1: { type: "multiple_select", choiceIndices: [] },
          t1: { type: "true_false_set", values: [null, null] },
          n1: { type: "numeric_response", text: "   " },
        },
        NOW,
      ),
    ).toBeNull();
  });

  it("keeps partly answered drafts but drops untouched ones", () => {
    const text = serialiseDrafts({ ...FULL, s1: { type: "single_choice", choiceIndex: null } }, NOW)!;
    const stored = JSON.parse(text);
    expect(Object.keys(stored.drafts).sort()).toEqual(["m1", "n1", "t1"]);
    expect(stored.savedAt).toBe(NOW);
  });
});

describe("restoreDrafts", () => {
  it("round-trips every question type", () => {
    const restored = restoreDrafts(serialiseDrafts(FULL, NOW)!, QUESTIONS, NOW + 1000);
    expect(restored.drafts).toEqual(FULL);
    expect(restored.count).toBe(4);
  });

  it("restores nothing from garbage, the wrong version or a wrong shape", () => {
    for (const raw of ["", "not json", "null", "[]", '{"v":2,"savedAt":1,"drafts":{}}', '{"v":1,"drafts":{}}', '{"v":1,"savedAt":1}']) {
      expect(restoreDrafts(raw, QUESTIONS, NOW).count, raw).toBe(0);
    }
  });

  it("discards drafts older than seven days", () => {
    const raw = serialiseDrafts(FULL, NOW)!;
    expect(restoreDrafts(raw, QUESTIONS, NOW + DRAFT_MAX_AGE_MS).count).toBe(4);
    expect(restoreDrafts(raw, QUESTIONS, NOW + DRAFT_MAX_AGE_MS + 1).count).toBe(0);
  });

  it("ignores answers for questions that are no longer in the quiz", () => {
    const raw = serialiseDrafts(FULL, NOW)!;
    const restored = restoreDrafts(raw, QUESTIONS.filter((q) => q.id !== "m1"), NOW);
    expect(Object.keys(restored.drafts).sort()).toEqual(["n1", "s1", "t1"]);
  });

  it("ignores a draft whose type no longer matches the question", () => {
    const raw = serialiseDrafts(FULL, NOW)!;
    const changed: PublicQuizQuestion[] = QUESTIONS.map((q) =>
      q.id === "s1"
        ? { ...q, content: { type: "multiple_select", choices: ["A", "B", "C"] } }
        : q,
    );
    expect(restoreDrafts(raw, changed, NOW).drafts.s1).toBeUndefined();
  });

  it("ignores indices that are out of range for the question as it is now", () => {
    const raw = serialiseDrafts(FULL, NOW)!;
    const shrunk: PublicQuizQuestion[] = QUESTIONS.map((q) =>
      q.id === "s1" ? { ...q, content: { type: "single_choice", choices: ["A", "B"] } } : q,
    );
    expect(restoreDrafts(raw, shrunk, NOW).drafts.s1).toBeUndefined();
  });

  it("ignores true/false drafts whose length no longer matches the statements", () => {
    const raw = serialiseDrafts(FULL, NOW)!;
    const longer: PublicQuizQuestion[] = QUESTIONS.map((q) =>
      q.id === "t1" ? { ...q, content: { type: "true_false_set", statements: ["x", "y", "z"] } } : q,
    );
    expect(restoreDrafts(raw, longer, NOW).drafts.t1).toBeUndefined();
  });

  it("de-duplicates and sorts multiple-select indices and rejects non-integers", () => {
    const dup = JSON.stringify({ v: 1, savedAt: NOW, drafts: { m1: { type: "multiple_select", choiceIndices: [3, 1, 3] } } });
    expect(restoreDrafts(dup, QUESTIONS, NOW).drafts.m1).toEqual({ type: "multiple_select", choiceIndices: [1, 3] });
    const bad = JSON.stringify({ v: 1, savedAt: NOW, drafts: { m1: { type: "multiple_select", choiceIndices: [1.5] } } });
    expect(restoreDrafts(bad, QUESTIONS, NOW).count).toBe(0);
  });

  it("rejects non-string or very long numeric text", () => {
    const long = JSON.stringify({ v: 1, savedAt: NOW, drafts: { n1: { type: "numeric_response", text: "1".repeat(65) } } });
    expect(restoreDrafts(long, QUESTIONS, NOW).count).toBe(0);
    const num = JSON.stringify({ v: 1, savedAt: NOW, drafts: { n1: { type: "numeric_response", text: 5 } } });
    expect(restoreDrafts(num, QUESTIONS, NOW).count).toBe(0);
  });

  it("does not read inherited properties as answers", () => {
    const raw = JSON.stringify({ v: 1, savedAt: NOW, drafts: {} });
    const odd: PublicQuizQuestion[] = [
      { id: "constructor", prompt: "?", difficulty: "basic", content: { type: "single_choice", choices: ["A", "B"] } },
    ];
    expect(restoreDrafts(raw, odd, NOW).count).toBe(0);
  });
});
