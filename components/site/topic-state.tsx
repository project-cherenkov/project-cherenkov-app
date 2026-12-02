"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";

import { Chip } from "@/components/ui/chip";
import { useSession } from "@/lib/auth-client";
import { getTopicStates } from "@/lib/study-session-actions";

type States = Record<string, "known" | "uncertain" | "not_known">;

const TopicStateContext = createContext<States>({});

// One request for the whole syllabus page, only for a signed-in student, made
// after the page has loaded, so the page itself stays static and public.
// Signed-out visitors, and signed-in students planning for another subject,
// see nothing extra.
export function TopicStateProvider({ subject, children }: { subject: string; children: ReactNode }) {
  const { data: session } = useSession();
  const signedIn = Boolean(session);
  const [states, setStates] = useState<States>({});

  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    getTopicStates(subject).then((result) => {
      if (!cancelled && result.ok) setStates(result.states);
    });
    return () => {
      cancelled = true;
    };
  }, [signedIn, subject]);

  return <TopicStateContext.Provider value={states}>{children}</TopicStateContext.Provider>;
}

// A quiet text chip beside a topic title: where the student stands on it, in
// words. It is mastery display only: no streak, no score, no nudge.
export function TopicStateChip({ topicId }: { topicId: string }) {
  const t = useTranslations("planner.plan.status");
  const status = useContext(TopicStateContext)[topicId];
  if (!status) return null;
  return (
    <Chip variant="outline" className="ml-2 align-middle">
      {t(status)}
    </Chip>
  );
}
