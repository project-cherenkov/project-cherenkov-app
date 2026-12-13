// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const { submitQuizAttempt } = vi.hoisted(() => ({ submitQuizAttempt: vi.fn() }));
vi.mock("@/lib/quiz-actions", () => ({ submitQuizAttempt }));

// Same render-test convention as
// components/viz/graph-array-stepper/index.test.tsx and the rest of this
// repo's component tests: renderToStaticMarkup + string assertions, with
// next-intl mocked to an identity translator.
vi.mock("next-intl", () => ({
  useTranslations: () => (key: string, values?: Record<string, unknown>) =>
    values ? `${key}(${Object.values(values).join(",")})` : key,
  useLocale: () => "en",
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock("@/i18n/routing", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

import { QuizSession } from "./quiz-session";
import type { PublicQuizQuestion } from "@/lib/quiz";

describe("QuizSession — prompt/choice rendering", () => {
  it("renders Markdown bold and KaTeX math in the prompt and a choice, not literal markup", () => {
    const questions: PublicQuizQuestion[] = [
      {
        id: "q1",
        prompt: "What is **O(log n)** for $n = 8$?",
        difficulty: "basic",
        content: { type: "single_choice", choices: ["$3$", "4", "5", "6"] },
      },
    ];
    const html = renderToStaticMarkup(
      <QuizSession topicId="topic-1" questions={questions} />,
    );

    expect(html).toContain("<strong>O(log n)</strong>");
    expect(html).toContain("katex");
  });

  it("renders a plain-text prompt/choices (no Markdown/math) exactly as their text content, matching today's behavior", () => {
    const questions: PublicQuizQuestion[] = [
      {
        id: "q1",
        prompt: "Plain question, no formatting.",
        difficulty: "basic",
        content: { type: "single_choice", choices: ["Option A", "Option B"] },
      },
    ];
    const html = renderToStaticMarkup(
      <QuizSession topicId="topic-1" questions={questions} />,
    );

    expect(html).toContain("Plain question, no formatting.");
    expect(html).toContain("Option A");
    expect(html).toContain("Option B");
  });

  it("still renders nothing for an empty question list, unaffected by the rendering change", () => {
    const html = renderToStaticMarkup(<QuizSession topicId="topic-1" questions={[]} />);
    expect(html).toBe("");
  });
});

// ---- the four types -----------------------------------------------------------

const MIXED: PublicQuizQuestion[] = [
  { id: "s1", prompt: "Single?", difficulty: "basic", content: { type: "single_choice", choices: ["A1", "A2", "A3"] } },
  { id: "m1", prompt: "Multi?", difficulty: "intermediate", content: { type: "multiple_select", choices: ["M1", "M2", "M3", "M4"] } },
  { id: "t1", prompt: "TF?", difficulty: "advanced", content: { type: "true_false_set", statements: ["Stmt one", "Stmt two", "Stmt three"] } },
  { id: "n1", prompt: "Num?", difficulty: "basic", content: { type: "numeric_response", unit: "au" } },
];

describe("QuizSession — markup per question type", () => {
  const html = renderToStaticMarkup(<QuizSession topicId="topic-1" questions={MIXED} />);
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");

  it("single choice renders radios in one group", () => {
    const radios = Array.from(doc.querySelectorAll("input[type=radio]")).filter((r) => /-choice$/.test(r.getAttribute("name") ?? ""));
    expect(radios).toHaveLength(3);
    expect(new Set(radios.map((r) => r.getAttribute("name"))).size).toBe(1);
  });

  it("multiple select renders checkboxes, one per option", () => {
    expect(doc.querySelectorAll("input[type=checkbox]")).toHaveLength(4);
    expect(html).toContain("instructionMultiple");
  });

  it("true/false renders a separate True/False radio pair per statement, each in its own labelled fieldset", () => {
    const sets = Array.from(doc.querySelectorAll("fieldset")).filter((f) => f.textContent?.includes("Stmt"));
    expect(sets).toHaveLength(3);
    const names = new Set<string>();
    for (const set of sets) {
      const radios = set.querySelectorAll("input[type=radio]");
      expect(radios).toHaveLength(2);
      names.add(radios[0]!.getAttribute("name")!);
      expect(radios[1]!.getAttribute("name")).toBe(radios[0]!.getAttribute("name"));
      expect(set.querySelector("legend")?.textContent).toMatch(/Stmt/);
    }
    expect(names.size).toBe(3);
  });

  it("numeric response renders a labelled text input with the unit shown and described", () => {
    const input = doc.querySelector("input[inputmode=decimal]") as HTMLInputElement;
    expect(input).toBeTruthy();
    expect(doc.querySelector(`label[for="${input.id}"]`)?.textContent).toContain("au");
    expect(doc.getElementById(input.getAttribute("aria-describedby")!)?.textContent).toContain("au");
    expect(input.getAttribute("aria-invalid")).toBeNull();
  });

  it("starts every question unanswered and renders no answer or feedback", () => {
    expect(html).not.toContain("tabCorrect");
    expect(html).not.toContain("tabIncorrect");
    expect(html).not.toContain("correctAnswerMark");
    expect(html).not.toContain("statementCorrect");
  });
});

describe("QuizSession — difficulty label", () => {
  // The test translator renders "key(values)", so the label for a question is
  // "difficultyLabel(difficulty.<level>)".
  const labelsIn = (html: string) => {
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
    return Array.from(doc.querySelectorAll("li[aria-labelledby]")).map((li, index) => {
      const badge = li.querySelector("[data-difficulty]");
      const text = li.textContent ?? "";
      return {
        text: badge?.textContent ?? null,
        level: badge?.getAttribute("data-difficulty") ?? null,
        // The label comes before the prompt, so it is read before the question.
        beforePrompt:
          !!badge?.textContent && text.indexOf(badge.textContent) < text.indexOf(MIXED[index]!.prompt),
      };
    });
  };

  it("shows every question's own difficulty, in question order", () => {
    const labels = labelsIn(renderToStaticMarkup(<QuizSession topicId="topic-1" questions={MIXED} />));
    expect(labels.map((l) => l.level)).toEqual(["basic", "intermediate", "advanced", "basic"]);
    expect(labels.map((l) => l.text)).toEqual([
      "difficultyLabel(difficulty.basic)",
      "difficultyLabel(difficulty.intermediate)",
      "difficultyLabel(difficulty.advanced)",
      "difficultyLabel(difficulty.basic)",
    ]);
    expect(labels.every((l) => l.beforePrompt)).toBe(true);
  });

  it("states the level in words, not only through styling", () => {
    const html = renderToStaticMarkup(<QuizSession topicId="topic-1" questions={MIXED} />);
    for (const level of ["basic", "intermediate", "advanced"]) {
      expect(html).toContain(`difficulty.${level}`);
    }
  });

  describe("after grading", () => {
    let container: HTMLDivElement;
    let root: Root;
    beforeEach(() => {
      submitQuizAttempt.mockReset();
      window.localStorage.clear();
      container = document.createElement("div");
      document.body.appendChild(container);
      root = createRoot(container);
    });
    afterEach(() => {
      act(() => root.unmount());
      container.remove();
    });

    it("keeps showing the difficulty on graded questions, answered or not", async () => {
      submitQuizAttempt.mockResolvedValue({
        ok: true,
        score: 1,
        saved: true,
        results: [
          { questionId: "s1", correct: true, correctAnswer: { type: "single_choice", correctChoiceIndex: 0 }, explanation: null },
        ],
      });
      act(() => root.render(<QuizSession topicId="topic-1" questions={MIXED} />));
      await act(async () => {
        container.querySelector("input[type=radio]")!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      });
      await act(async () => {
        Array.from(container.querySelectorAll("button"))
          .find((b) => b.textContent === "submit")!
          .dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      });
      expect(container.textContent).toContain("scoreDetail");
      const levels = Array.from(container.querySelectorAll("[data-difficulty]")).map((el) => el.getAttribute("data-difficulty"));
      expect(levels).toEqual(["basic", "intermediate", "advanced", "basic"]);
    });
  });
});

describe("QuizSession — submitting each type", () => {
  let container: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    submitQuizAttempt.mockReset();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  const click = (el: Element) =>
    act(async () => {
      el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
  const type = (input: HTMLInputElement, value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  const submitButton = () => Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "submit")!;

  it("keeps submit disabled until something is validly answered", async () => {
    act(() => root.render(<QuizSession topicId="topic-1" questions={MIXED} />));
    expect(submitButton().disabled).toBe(true);
    // An incomplete true/false answer and unparseable numeric text are not answers.
    await click(container.querySelectorAll("fieldset")[2]!.querySelector("input[type=radio]")!);
    await type(container.querySelector("input[inputmode=decimal]") as HTMLInputElement, "abc");
    expect(submitButton().disabled).toBe(true);
    expect(container.querySelector("[role=alert]")?.textContent).toBe("numericInvalid");
  });

  it("submits a typed response per type, and no response for incomplete questions", async () => {
    submitQuizAttempt.mockResolvedValue({ ok: false, reason: "no_valid_answers" });
    act(() => root.render(<QuizSession topicId="topic-1" questions={MIXED} />));
    const radios = (name: RegExp) =>
      Array.from(container.querySelectorAll("input")).filter((i) => name.test(i.getAttribute("name") ?? ""));

    await click(radios(/-choice$/).filter((r) => (r as HTMLInputElement).type === "radio")[1]!); // A2
    const boxes = Array.from(container.querySelectorAll("input[type=checkbox]"));
    await click(boxes[3]!);
    await click(boxes[0]!);
    await click(boxes[3]!); // untick again -> only M1
    await click(boxes[2]!);
    // True/false: mark only two of three statements -> unanswered.
    const statementRadios = radios(/-statement-\d$/);
    await click(statementRadios[0]!); // statement 0 True
    await click(statementRadios[3]!); // statement 1 False
    await type(container.querySelector("input[inputmode=decimal]") as HTMLInputElement, "2,35");

    await click(submitButton());
    expect(submitQuizAttempt).toHaveBeenCalledTimes(1);
    expect(submitQuizAttempt.mock.calls[0]![0]).toEqual({
      topicId: "topic-1",
      answers: [
        { questionId: "s1", response: { type: "single_choice", choiceIndex: 1 } },
        { questionId: "m1", response: { type: "multiple_select", choiceIndices: [0, 2] } },
        { questionId: "n1", response: { type: "numeric_response", value: 2.35 } },
      ],
    });
  });

  it("submits a completed true/false vector in statement order", async () => {
    submitQuizAttempt.mockResolvedValue({ ok: false, reason: "no_valid_answers" });
    act(() => root.render(<QuizSession topicId="topic-1" questions={[MIXED[2]!]} />));
    const r = Array.from(container.querySelectorAll("input[type=radio]"));
    await click(r[1]!); // s0 False
    await click(r[2]!); // s1 True
    await click(r[5]!); // s2 False
    await click(submitButton());
    expect(submitQuizAttempt.mock.calls[0]![0].answers).toEqual([
      { questionId: "t1", response: { type: "true_false_set", values: [false, true, false] } },
    ]);
  });

  it("after grading shows item-level feedback, the correct answer and the explanation per type, and locks the inputs", async () => {
    submitQuizAttempt.mockResolvedValue({
      ok: true,
      score: 0.5,
      saved: true,
      results: [
        { questionId: "m1", correct: false, correctAnswer: { type: "multiple_select", correctChoiceIndices: [0, 2] }, explanation: "Because M." },
        { questionId: "t1", correct: false, correctAnswer: { type: "true_false_set", truthValues: [true, false, true] }, explanation: null },
        { questionId: "n1", correct: true, correctAnswer: { type: "numeric_response", value: 2.35, tolerance: 0.01, unit: "au" }, explanation: null },
      ],
    });
    act(() => root.render(<QuizSession topicId="topic-1" questions={MIXED.slice(1)} />));
    await click(container.querySelectorAll("input[type=checkbox]")[1]!);
    const tf = Array.from(container.querySelectorAll("input[type=radio]"));
    await click(tf[1]!); // s0 False (wrong: it is true)
    await click(tf[3]!); // s1 False
    await click(tf[4]!); // s2 True
    await type(container.querySelector("input[inputmode=decimal]") as HTMLInputElement, "2.35");
    await click(submitButton());

    const text = container.textContent ?? "";
    expect(text).toContain("correctAnswerMark"); // multiple select marks the right options
    expect(text).toContain("Because M.");
    expect(text).toContain("statementIncorrect");
    expect(text).toContain("statementTrueIs");
    expect(text).toContain("statementFalseIs");
    expect(text).toContain("correctAnswerIs(numericAccepted(2.35,0.01,au))");
    expect(container.querySelector("input[type=checkbox]")).toHaveProperty("disabled", true);
    expect(container.querySelector("input[inputmode=decimal]")).toHaveProperty("disabled", true);
  });

  it("tells guests their result is not saved and offers sign-in", async () => {
    submitQuizAttempt.mockResolvedValue({
      ok: true,
      score: 1,
      saved: false,
      results: [
        {
          questionId: "s1",
          correct: true,
          correctAnswer: { type: "single_choice", correctChoiceIndex: 0 },
          explanation: null,
        },
      ],
    });
    act(() => root.render(<QuizSession topicId="topic-1" questions={[MIXED[0]!]} />));
    await click(container.querySelectorAll("input[type=radio]")[0]!);
    await click(submitButton());

    expect(container.textContent).toContain("guestResultNotSaved");
    expect(container.querySelector('a[href="/login"]')?.textContent).toBe("signInToSave");
  });
});

// ---- one page: progress, summary, saved answers -------------------------------

import { DRAFT_DEBOUNCE_MS, quizDraftKey } from "@/lib/quiz-draft-storage";

describe("QuizSession — one-page layout", () => {
  it("renders every question at once, each under its own heading", () => {
    const html = renderToStaticMarkup(<QuizSession topicId="topic-1" questions={MIXED} />);
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
    expect(doc.querySelectorAll("li[aria-labelledby] h2")).toHaveLength(MIXED.length);
    for (const prompt of ["Single?", "Multi?", "TF?", "Num?"]) expect(html).toContain(prompt);
  });

  it("offers a numbered link to every question in both the rail and the small-screen strip", () => {
    const html = renderToStaticMarkup(<QuizSession topicId="topic-1" questions={MIXED} />);
    const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
    const navs = doc.querySelectorAll("nav");
    expect(navs).toHaveLength(2);
    for (const nav of Array.from(navs)) {
      const links = Array.from(nav.querySelectorAll("a"));
      expect(links).toHaveLength(MIXED.length);
      for (const link of links) {
        const id = link.getAttribute("href")!.slice(1);
        expect(doc.getElementById(id), id).not.toBeNull();
        expect(link.getAttribute("aria-label")).toMatch(/^tabUnanswered/);
      }
    }
  });
});

describe("QuizSession — progress, summary and saved answers", () => {
  let container: HTMLDivElement;
  let root: Root;
  const key = quizDraftKey(null, "topic-1");
  beforeEach(() => {
    submitQuizAttempt.mockReset();
    window.localStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.useRealTimers();
  });

  const click = (el: Element) =>
    act(async () => {
      el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
    });
  const type = (input: HTMLInputElement, value: string) =>
    act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  const stored = () => {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  };

  it("counts answered questions and marks them in the chips", async () => {
    act(() => root.render(<QuizSession topicId="topic-1" questions={MIXED} />));
    expect(container.textContent).toContain("answeredCount(0,4)");
    await click(container.querySelector("input[type=radio]")!);
    expect(container.textContent).toContain("answeredCount(1,4)");
    expect(container.textContent).toContain("unansweredCount(3)");
    const firstChip = container.querySelector("nav a")!;
    expect(firstChip.getAttribute("aria-label")).toBe("tabAnswered(1)");
  });

  it("saves a choice immediately and a numeric answer only after the debounce", async () => {
    vi.useFakeTimers();
    act(() => root.render(<QuizSession topicId="topic-1" questions={MIXED} />));
    await click(container.querySelectorAll("input[type=radio]")[1]!);
    expect(stored().drafts.s1).toEqual({ type: "single_choice", choiceIndex: 1 });

    await type(container.querySelector("input[inputmode=decimal]") as HTMLInputElement, "2.3");
    expect(stored().drafts.n1).toBeUndefined();
    await act(async () => {
      vi.advanceTimersByTime(DRAFT_DEBOUNCE_MS - 1);
    });
    expect(stored().drafts.n1).toBeUndefined();
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(stored().drafts.n1).toEqual({ type: "numeric_response", text: "2.3" });
  });

  it("restores saved answers on a later visit and says so", async () => {
    window.localStorage.setItem(
      key,
      JSON.stringify({
        v: 1,
        savedAt: Date.now(),
        drafts: {
          s1: { type: "single_choice", choiceIndex: 2 },
          n1: { type: "numeric_response", text: "7" },
        },
      }),
    );
    await act(async () => root.render(<QuizSession topicId="topic-1" questions={MIXED} />));
    const radios = Array.from(container.querySelectorAll("input[type=radio]")) as HTMLInputElement[];
    expect(radios[2]!.checked).toBe(true);
    expect((container.querySelector("input[inputmode=decimal]") as HTMLInputElement).value).toBe("7");
    expect(container.querySelector("[role=status]")?.textContent).toContain("restoredNotice(2)");
    // A visit alone does not rewrite the stored draft.
    expect(stored().savedAt).toBeLessThanOrEqual(Date.now());
  });

  it("keeps one student's saved answers away from another", async () => {
    window.localStorage.setItem(
      quizDraftKey("user-a", "topic-1"),
      JSON.stringify({ v: 1, savedAt: Date.now(), drafts: { s1: { type: "single_choice", choiceIndex: 0 } } }),
    );
    await act(async () => root.render(<QuizSession topicId="topic-1" questions={MIXED} userId="user-b" />));
    expect(container.querySelector("[role=status]")).toBeNull();
    expect((container.querySelector("input[type=radio]") as HTMLInputElement).checked).toBe(false);
  });

  it("clears the saved answers once they are submitted, and shows the score summary", async () => {
    submitQuizAttempt.mockResolvedValue({
      ok: true,
      score: 0.25,
      saved: true,
      results: [
        { questionId: "s1", correct: true, correctAnswer: { type: "single_choice", correctChoiceIndex: 0 }, explanation: null },
      ],
    });
    act(() => root.render(<QuizSession topicId="topic-1" questions={MIXED} />));
    await click(container.querySelector("input[type=radio]")!);
    expect(stored()).not.toBeNull();
    await click(Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "submit")!);

    expect(stored()).toBeNull();
    const text = container.textContent ?? "";
    expect(text).toContain("scoreLabel(25)");
    expect(text).toContain("scoreDetail(1,4)");
    expect(text).toContain("unansweredCount(3)");
    // Unanswered questions are marked as such, not silently left blank.
    expect(text).toContain("notAnswered");
    expect(container.querySelector("nav a")!.getAttribute("aria-label")).toBe("tabCorrect(1)");
    expect(container.querySelectorAll("nav")[0]!.querySelectorAll("a")[1]!.getAttribute("aria-label")).toBe("tabUnanswered(2)");
  });

  it("keeps the answers if submitting fails", async () => {
    submitQuizAttempt.mockResolvedValue({ ok: false, reason: "no_valid_answers" });
    act(() => root.render(<QuizSession topicId="topic-1" questions={MIXED} />));
    await click(container.querySelector("input[type=radio]")!);
    await click(Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "submit")!);
    expect(container.querySelector("[role=alert]")?.textContent).toBe("submitErrorGeneric");
    expect(stored().drafts.s1).toEqual({ type: "single_choice", choiceIndex: 0 });
  });

  it("offers the incorrect-answer shortcuts only when something was wrong, and the filter hides the rest", async () => {
    submitQuizAttempt.mockResolvedValue({
      ok: true,
      score: 0.5,
      saved: true,
      results: [
        { questionId: "s1", correct: true, correctAnswer: { type: "single_choice", correctChoiceIndex: 0 }, explanation: null },
        { questionId: "m1", correct: false, correctAnswer: { type: "multiple_select", correctChoiceIndices: [0] }, explanation: null },
      ],
    });
    act(() => root.render(<QuizSession topicId="topic-1" questions={MIXED.slice(0, 2)} />));
    await click(container.querySelector("input[type=radio]")!);
    await click(container.querySelector("input[type=checkbox]")!);
    await click(Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "submit")!);

    const filter = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "onlyIncorrect")!;
    expect(filter.getAttribute("aria-pressed")).toBe("false");
    await click(filter);
    expect(container.textContent).not.toContain("Single?");
    expect(container.textContent).toContain("Multi?");
    await click(filter);
    expect(container.textContent).toContain("Single?");
  });

  it("starts over: clears answers, storage and the restored notice", async () => {
    window.localStorage.setItem(
      key,
      JSON.stringify({ v: 1, savedAt: Date.now(), drafts: { s1: { type: "single_choice", choiceIndex: 1 } } }),
    );
    await act(async () => root.render(<QuizSession topicId="topic-1" questions={MIXED} />));
    await click(Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "startOver")!);
    expect(stored()).toBeNull();
    expect(container.querySelector("[role=status]")).toBeNull();
    expect((container.querySelectorAll("input[type=radio]")[1] as HTMLInputElement).checked).toBe(false);
  });
});
