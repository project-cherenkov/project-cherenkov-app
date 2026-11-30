import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";

import { PracticeTopics, type PracticeSubjectGroup } from "./practice-topics";

vi.mock("@/i18n/routing", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

const groups: PracticeSubjectGroup[] = [
  {
    subject: "informatics",
    topics: [],
  },
  {
    subject: "physics",
    topics: [
      {
        topicId: "mechanics",
        subject: "physics",
        title: "Mechanics",
        section: "Motion",
        questionCountLabel: "3 questions",
      },
    ],
  },
  {
    subject: "astronomy",
    topics: [
      {
        topicId: "stars",
        subject: "astronomy",
        title: "Stars",
        section: "Stellar astronomy",
        questionCountLabel: "4 questions",
      },
    ],
  },
];

const labels = {
  heading: "Quiz topics",
  subjectLabel: "Subject",
  noTopics: "No reviewed quizzes are available for this subject.",
  takeQuiz: "Take a quiz",
  subjectNames: {
    informatics: "Informatics",
    physics: "Physics",
    astronomy: "Astronomy",
  },
};

describe("PracticeTopics", () => {
  it("shows only the initially selected subject and offers all three subjects", () => {
    const html = renderToStaticMarkup(
      <PracticeTopics groups={groups} initialSubject="physics" labels={labels} />,
    );

    expect(html).toContain("Mechanics");
    expect(html).toContain('href="/practice/physics/mechanics"');
    expect(html).not.toContain(">Stars<");
    expect(html).toContain('value="informatics"');
    expect(html).toContain('value="physics" selected');
    expect(html).toContain('value="astronomy"');
  });

  it("shows the empty state when the selected subject has no available quizzes", () => {
    const html = renderToStaticMarkup(
      <PracticeTopics groups={groups} initialSubject="informatics" labels={labels} />,
    );

    expect(html).toContain("No reviewed quizzes are available for this subject.");
    expect(html).not.toContain("Mechanics");
  });
});
