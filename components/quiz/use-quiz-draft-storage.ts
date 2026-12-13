"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { AnswerDraft } from "@/lib/quiz-draft";
import {
  DRAFT_DEBOUNCE_MS,
  restoreDrafts,
  serialiseDrafts,
  type DraftMap,
} from "@/lib/quiz-draft-storage";
import type { PublicQuizQuestion } from "@/lib/quiz";

interface Options {
  storageKey: string;
  questions: PublicQuizQuestion[];
  drafts: DraftMap;
  // Called once on mount with whatever could be restored.
  onRestore: (drafts: DraftMap) => void;
  // False once the quiz is graded: a graded quiz is never written back.
  active: boolean;
}

type EditKind = "none" | "immediate" | "debounced";

// Keeps a quiz's in-progress answers in localStorage.
//   - choice questions are written on every change (a few hundred bytes);
//   - numeric fields wait DRAFT_DEBOUNCE_MS after the last keystroke, so typing
//     "1.2e3" is one write, not five;
//   - whatever is still waiting is written when the tab is hidden or closed.
// Nothing is written until the student has edited something, so merely
// visiting a page does not refresh a stored draft's age. Storage can be
// unavailable (private mode, quota, blocked): every access is guarded and a
// failure only means answers are not kept.
export function useQuizDraftStorage({ storageKey, questions, drafts, onRestore, active }: Options) {
  const [restoredCount, setRestoredCount] = useState(0);
  const edit = useRef<EditKind>("none");
  const ready = useRef(false);
  const draftsRef = useRef(drafts);
  const activeRef = useRef(active);
  const questionsRef = useRef(questions);
  const onRestoreRef = useRef(onRestore);

  useEffect(() => {
    draftsRef.current = drafts;
    activeRef.current = active;
    onRestoreRef.current = onRestore;
  });

  const write = useCallback(
    (value: DraftMap) => {
      try {
        const payload = serialiseDrafts(value, Date.now());
        if (payload === null) window.localStorage.removeItem(storageKey);
        else window.localStorage.setItem(storageKey, payload);
      } catch {
        // Storage unavailable or full: the answers just are not kept.
      }
    },
    [storageKey],
  );

  // Restore once per key. `questions` is read from a ref so that a server
  // refresh (which hands down a new array) cannot overwrite answers typed since.
  useEffect(() => {
    ready.current = false;
    edit.current = "none";
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const restored = restoreDrafts(raw, questionsRef.current, Date.now());
        if (restored.count > 0) {
          onRestoreRef.current(restored.drafts);
          setRestoredCount(restored.count);
        } else {
          window.localStorage.removeItem(storageKey);
        }
      }
    } catch {
      // Unreadable storage: start empty.
    }
    ready.current = true;
  }, [storageKey]);

  useEffect(() => {
    if (!ready.current || !active || edit.current === "none") return;
    if (edit.current === "immediate") {
      write(drafts);
      return;
    }
    const timer = window.setTimeout(() => write(drafts), DRAFT_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [drafts, active, write]);

  useEffect(() => {
    const flush = () => {
      if (ready.current && activeRef.current && edit.current !== "none") write(draftsRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
    };
  }, [write]);

  // Call before applying a change, so the saver knows how urgent it is.
  const noteEdit = useCallback((draft: AnswerDraft) => {
    edit.current = draft.type === "numeric_response" ? "debounced" : "immediate";
  }, []);

  // After a successful submit or a retake: forget the saved answers.
  const clear = useCallback(() => {
    edit.current = "none";
    setRestoredCount(0);
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      // Nothing to clear if storage is unavailable.
    }
  }, [storageKey]);

  return { restoredCount, noteEdit, clear };
}
