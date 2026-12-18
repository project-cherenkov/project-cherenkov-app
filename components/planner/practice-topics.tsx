"use client";

import { useState } from "react";

import { Link } from "@/i18n/routing";
import { isKnownSubject, SUBJECTS, type Subject } from "@/lib/subjects";
import { controlClasses } from "@/components/ui/input";
import { cardClasses } from "@/components/ui/card";

export interface PracticeTopic {
  topicId: string;
  subject: Subject;
  title: string;
  section: string;
  questionCountLabel: string;
}

export interface PracticeSubjectGroup {
  subject: Subject;
  topics: PracticeTopic[];
}

interface PracticeTopicsProps {
  groups: PracticeSubjectGroup[];
  initialSubject: Subject;
  labels: {
    heading: string;
    subjectLabel: string;
    noTopics: string;
    takeQuiz: string;
    subjectNames: Record<Subject, string>;
  };
}

export function PracticeTopics({ groups, initialSubject, labels }: PracticeTopicsProps) {
  const [subject, setSubject] = useState(initialSubject);
  const selectedGroup = groups.find((group) => group.subject === subject);
  const topics = selectedGroup?.topics ?? [];

  return (
    <section aria-labelledby="quiz-topics-heading" className="space-y-4">
      <h2 id="quiz-topics-heading" className="text-xl font-semibold text-foreground">
        {labels.heading}
      </h2>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-foreground">{labels.subjectNames[subject]}</h3>
        <label>
          <span className="sr-only">{labels.subjectLabel}</span>
          <select
            aria-label={labels.subjectLabel}
            className={`${controlClasses} w-auto min-w-44`}
            value={subject}
            onChange={(event) => {
              if (isKnownSubject(event.target.value)) setSubject(event.target.value);
            }}
          >
            {SUBJECTS.map((option) => (
              <option key={option} value={option}>
                {labels.subjectNames[option]}
              </option>
            ))}
          </select>
        </label>
      </div>
      {topics.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-muted-foreground">
          {labels.noTopics}
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {topics.map((topic) => (
            <li key={topic.topicId}>
              <Link
                href={`/practice/${topic.subject}/${topic.topicId}`}
                className={`ui-topic ui-card-link flex min-h-16 items-center justify-between gap-3 ${cardClasses} p-3 hover:bg-muted`}
              >
                {/* Console: a quiz bay in miniature. The strip repeats the
                    section and the question count as decoration (the real text
                    is below, visually hidden in console); no offset shadow,
                    because these sit in a dense list. */}
                <div aria-hidden="true" className="ui-strip ui-strip-top ui-caps hidden ui-show-flex">
                  <span className="ui-id inline-flex min-w-0 items-center gap-2">
                    <i className="ui-led" />
                    <span className="truncate">{topic.section}</span>
                  </span>
                  <span className="shrink-0">{topic.questionCountLabel}</span>
                </div>
                <span className="ui-topic-main">
                  <span className="block text-sm font-medium text-foreground">{topic.title}</span>
                  <span className="ui-vh block text-xs text-muted-foreground">{topic.section}</span>
                </span>
                <span className="ui-topic-side flex shrink-0 flex-col items-end gap-1 text-xs text-muted-foreground">
                  <span className="ui-vh">{topic.questionCountLabel}</span>
                  <span className="ui-action font-medium text-brand">{labels.takeQuiz} →</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
