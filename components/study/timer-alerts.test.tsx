// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

import { TIMER_STORAGE_KEY, startTimer, type TimerState } from "@/lib/study-timer";
import { ALERTS_STORAGE_KEY, TimerAlertWatcher, alertBlockComplete, blockKey, claimBlockAlert } from "./timer-alerts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const target = { subject: null, syllabusTopicId: null, planItemId: null };
const message = (phase: "focus" | "break") => phase;

function completed(startedAt: number): TimerState {
  const running = startTimer(startedAt, { focusMin: 1, breakMin: 1 }, target);
  return { ...running, runStartedAt: null, phaseAccruedMs: 60_000, phaseComplete: true };
}

const notifications: { title: string; tag?: string }[] = [];

beforeEach(() => {
  window.localStorage.clear();
  notifications.length = 0;
  class FakeNotification {
    static permission = "granted";
    constructor(title: string, options?: { tag?: string }) {
      notifications.push({ title, tag: options?.tag });
    }
  }
  (globalThis as { Notification?: unknown }).Notification = FakeNotification;
});
afterEach(() => {
  vi.useRealTimers();
});

describe("blockKey and claimBlockAlert", () => {
  it("names only a finished block", () => {
    expect(blockKey({ status: "idle" })).toBeNull();
    expect(blockKey(startTimer(1000, { focusMin: 1, breakMin: 1 }, target))).toBeNull();
    expect(blockKey(completed(1000))).toBe("1000:focus:0");
  });

  it("lets a block ring once, however many times it is claimed", () => {
    expect(claimBlockAlert("claim-test:focus:0")).toBe(true);
    expect(claimBlockAlert("claim-test:focus:0")).toBe(false);
    expect(claimBlockAlert("claim-test:break:60000")).toBe(true);
  });
});

describe("alertBlockComplete", () => {
  it("stays silent while alerts are off, and does not use up the block", () => {
    const state = completed(2000);
    alertBlockComplete(state, message);
    expect(notifications).toHaveLength(0);
    window.localStorage.setItem(ALERTS_STORAGE_KEY, "on");
    alertBlockComplete(state, message);
    expect(notifications).toEqual([{ title: "focus", tag: "cherenkov-timer-2000:focus:0" }]);
  });

  it("does not repeat when called again for the same block (a remount or a second tab)", () => {
    window.localStorage.setItem(ALERTS_STORAGE_KEY, "on");
    const state = completed(3000);
    alertBlockComplete(state, message);
    alertBlockComplete(state, message);
    alertBlockComplete(state, message);
    expect(notifications).toHaveLength(1);
  });
});

describe("TimerAlertWatcher", () => {
  let host: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("rings once when the running block ends, with no timer component on screen", () => {
    vi.useFakeTimers();
    const t0 = new Date("2026-12-17T08:00:00Z").getTime();
    vi.setSystemTime(t0);
    window.localStorage.setItem(ALERTS_STORAGE_KEY, "on");
    window.localStorage.setItem(
      TIMER_STORAGE_KEY,
      JSON.stringify(startTimer(t0, { focusMin: 1, breakMin: 1 }, target)),
    );

    act(() => root.render(<TimerAlertWatcher />));
    expect(notifications).toHaveLength(0);

    act(() => void vi.advanceTimersByTime(30_000));
    expect(notifications).toHaveLength(0);

    act(() => void vi.advanceTimersByTime(31_000));
    expect(notifications).toHaveLength(1);

    // Switching tabs, remounting, or waiting longer never rings it again.
    act(() => root.unmount());
    root = createRoot(host);
    act(() => root.render(<TimerAlertWatcher />));
    act(() => void vi.advanceTimersByTime(120_000));
    expect(notifications).toHaveLength(1);
  });

  it("does not ring a paused timer", () => {
    vi.useFakeTimers();
    const t0 = new Date("2026-12-17T09:00:00Z").getTime();
    vi.setSystemTime(t0);
    window.localStorage.setItem(ALERTS_STORAGE_KEY, "on");
    const running = startTimer(t0, { focusMin: 1, breakMin: 1 }, target);
    window.localStorage.setItem(
      TIMER_STORAGE_KEY,
      JSON.stringify({ ...running, runStartedAt: null, phaseAccruedMs: 10_000 }),
    );
    act(() => root.render(<TimerAlertWatcher />));
    act(() => void vi.advanceTimersByTime(300_000));
    expect(notifications).toHaveLength(0);
  });
});
