"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";

import {
  TIMER_STORAGE_KEY,
  parseTimerState,
  phaseElapsedMs,
  plannedMs,
  type TimerState,
} from "@/lib/study-timer";

export const ALERTS_STORAGE_KEY = "cherenkov-timer-alerts-v1";
// The block that last rang, so it rings once however many places are watching.
const FIRED_STORAGE_KEY = "cherenkov-timer-alert-fired-v1";

// A short two-tone chime from the Web Audio API, so no audio file is shipped.
// Wrapped in try/catch: a browser without audio, or one that blocks it until a
// click, just stays silent.
export function playChime() {
  try {
    const Context: typeof AudioContext | undefined =
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return;
    const context = new Context();
    const start = context.currentTime;
    [660, 880].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start + index * 0.25);
      gain.gain.exponentialRampToValueAtTime(0.15, start + index * 0.25 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + index * 0.25 + 0.4);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(start + index * 0.25);
      oscillator.stop(start + index * 0.25 + 0.45);
    });
    window.setTimeout(() => void context.close(), 1200);
  } catch {
    // Silent is fine.
  }
}

export function readStoredTimer(): TimerState {
  try {
    const raw = window.localStorage.getItem(TIMER_STORAGE_KEY);
    return parseTimerState(raw ? JSON.parse(raw) : null, Date.now());
  } catch {
    return { status: "idle" };
  }
}

export function readAlertsOn(): boolean {
  try {
    return window.localStorage.getItem(ALERTS_STORAGE_KEY) === "on";
  } catch {
    return false;
  }
}

// Names one finished block: the session, which phase, and the focus time
// banked before it. Each block of a session gets a different key.
export function blockKey(state: TimerState): string | null {
  if (state.status !== "active" || !state.phaseComplete) return null;
  return `${state.sessionStartedAt}:${state.phase}:${state.focusDoneMs}`;
}

let firedInMemory: string | null = null;

// True the first time a block is claimed, false after. The claim is kept in
// localStorage (and in memory when storage is blocked), so remounting the
// timer, switching Neutrino tabs, or a second open tab cannot ring it again.
export function claimBlockAlert(key: string): boolean {
  if (firedInMemory === key) return false;
  try {
    if (window.localStorage.getItem(FIRED_STORAGE_KEY) === key) {
      firedInMemory = key;
      return false;
    }
    window.localStorage.setItem(FIRED_STORAGE_KEY, key);
  } catch {
    // Storage blocked: the in-memory claim still stops repeats in this tab.
  }
  firedInMemory = key;
  return true;
}

// Chime and notification for a finished block, once. Does nothing while
// alerts are off or when the block has already rung.
export function alertBlockComplete(state: TimerState, message: (phase: "focus" | "break") => string) {
  const key = blockKey(state);
  if (!key || state.status !== "active" || !readAlertsOn()) return;
  if (!claimBlockAlert(key)) return;
  playChime();
  try {
    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      // `tag` makes the browser replace, not stack, a notification for the same block.
      new Notification(message(state.phase), { tag: `cherenkov-timer-${key}` });
    }
  } catch {
    // Some mobile browsers only allow notifications through a service worker.
  }
}

// Mounted once in the site layout. The timer's own component only exists
// while the Timer tab (or the /timer page) is on screen, so on its own it
// cannot ring a block that ends anywhere else. This watches the stored timer
// from every page and rings the moment the running block reaches its length.
export function TimerAlertWatcher() {
  const t = useTranslations("timer");

  useEffect(() => {
    let timeout: number | undefined;
    const message = (phase: "focus" | "break") => t(phase === "focus" ? "notificationFocus" : "notificationBreak");

    const check = () => {
      window.clearTimeout(timeout);
      const state = readStoredTimer();
      if (state.status !== "active") return;
      if (state.phaseComplete) {
        alertBlockComplete(state, message);
        return;
      }
      if (state.runStartedAt === null) return; // paused
      const left = plannedMs(state) - phaseElapsedMs(state, Date.now());
      // Wake just after the block ends; re-check at least every minute in
      // case the clock or the stored timer changed underneath us.
      timeout = window.setTimeout(check, Math.min(Math.max(left, 0) + 250, 60_000));
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key === TIMER_STORAGE_KEY || event.key === null) check();
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") check();
    };

    check();
    window.addEventListener("storage", onStorage);
    document.addEventListener("visibilitychange", onVisible);
    // Same-tab changes (start, pause, resume) do not raise "storage", so poll lightly.
    const poll = window.setInterval(check, 5000);
    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(poll);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [t]);

  return null;
}
