/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import messages from "@/messages/en";

vi.mock("next-intl", () => ({
  useTranslations: (namespace: string) => (key: string, params?: Record<string, unknown>) => {
    const value = `${namespace}.${key}`
      .split(".")
      .reduce<any>((node, part) => (node ? node[part] : undefined), messages);
    if (typeof value !== "string") throw new Error(`missing message ${namespace}.${key}`);
    return value.replace(/\{(\w+)\}/g, (_, name) => String(params?.[name] ?? ""));
  },
}));
vi.mock("@/lib/planner-settings-actions", () => ({ saveTopicSelfRatings: vi.fn() }));
vi.mock("@/lib/planner-actions", () => ({ generateStudyPlan: vi.fn() }));

import { SelfRatingForm } from "./self-rating-form";
import type { TopicView } from "@/lib/plan-view";

function topic(id: string, title: string, selfRating: number | null): TopicView {
  return {
    topicId: `t-${id}`,
    syllabusTopicId: id,
    title,
    sectionId: "s1",
    sectionName: "Mechanics",
    selfRating,
    status: "unverified",
    pHat: 0.5,
    answerCount: 0,
    canConfirm: false,
  };
}

describe("SelfRatingForm", () => {
  const html = renderToStaticMarkup(
    <SelfRatingForm
      topics={[topic("kinematics", "Kinematics", 4), topic("energy", "Energy", null)]}
      submitLabel="Generate my plan"
      onDone={() => {}}
    />,
  );

  it("gives every topic five native radios that share one name, so there is one tab stop per topic", () => {
    expect((html.match(/type="radio"/g) ?? []).length).toBe(10);
    expect((html.match(/name="rating-kinematics"/g) ?? []).length).toBe(5);
    expect((html.match(/name="rating-energy"/g) ?? []).length).toBe(5);
  });

  it("marks only the stored rating as checked", () => {
    expect((html.match(/checked=""/g) ?? []).length).toBe(1);
  });

  it("offers a per-section bulk action with a decide-later option", () => {
    expect(html).toContain("Set all to…");
    expect(html).toContain("Decide later (clear)");
  });

  it("shows how many topics are rated as a meter, with the text value", () => {
    expect(html).toContain('role="meter"');
    expect(html).toContain("1 of 2 topics rated");
  });

  it("keeps the submit button in the sticky bar", () => {
    expect(html).toContain("sticky bottom-0");
    expect(html).toContain("Generate my plan");
  });
});
