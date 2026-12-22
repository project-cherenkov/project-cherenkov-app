"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { Bell, BellOff, Maximize2, Minimize2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { ToggleChip } from "@/components/ui/toggle-chip";
import { Link } from "@/i18n/routing";
import { logStudySession } from "@/lib/study-session-actions";
import {
  TIMER_LIMITS,
  TIMER_PRESETS,
  TIMER_STORAGE_KEY,
  clampPreset,
  finish,
  focusTotalMs,
  formatClock,
  nextPhase,
  pause,
  phaseElapsedMs,
  plannedMs,
  resume,
  settle,
  startTimer,
  type TimerPreset,
  type TimerState,
} from "@/lib/study-timer";
import { LedDisplay } from "./led-display";
import { ALERTS_STORAGE_KEY, alertBlockComplete, readStoredTimer as readStored } from "./timer-alerts";
import { TopicPicker, type PickerPlanItem, type PickerSubject, type PickerValue } from "./topic-picker";

const EMPTY_TARGET: PickerValue = { subject: "", syllabusTopicId: "", planItemId: "" };
function writeStored(state: TimerState) {
  try {
    if (state.status === "idle") window.localStorage.removeItem(TIMER_STORAGE_KEY);
    else window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage blocked: the timer still works, it just will not survive a reload.
  }
}

// The study timer. Everything about time lives in lib/study-timer.ts
// (pure, tested); this component only draws it and persists it.
//
//  - Signed in: a FINISHED session is sent to the server, which re-validates
//    it. Nothing is sent while the timer is running.
//  - Guest: the timer works the same, but nothing is stored anywhere except
//    this browser's localStorage, and that is cleared when the session ends.
//  - A phase never earns more than its planned length (see the state machine),
//    and the timer waits for the student rather than chaining blocks itself.
export function StudyTimer({
  signedIn,
  subjects,
  planItems,
  showFocusView = true,
  initialPlanItemId,
}: {
  signedIn: boolean;
  subjects: PickerSubject[];
  planItems: PickerPlanItem[];
  showFocusView?: boolean;
  /** From the dashboard's Start button: pre-selects that plan item (and so its subject and topic). */
  initialPlanItemId?: string;
}) {
  const t = useTranslations("timer");
  const [timer, setTimer] = useState<TimerState>({ status: "idle" });
  const [hydrated, setHydrated] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [preset, setPreset] = useState<TimerPreset>(TIMER_PRESETS[0]!);
  const [target, setTarget] = useState<PickerValue>(() => {
    const item = initialPlanItemId ? planItems.find((entry) => entry.id === initialPlanItemId) : undefined;
    if (!item) return EMPTY_TARGET;
    return { subject: item.subject, syllabusTopicId: item.syllabusTopicId, planItemId: item.id };
  });
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  // Off by default: a sound or a notification is something to opt into.
  const [alertsOn, setAlertsOn] = useState(false);
  const [notificationsBlocked, setNotificationsBlocked] = useState(false);
  const keepGoingRef = useRef<HTMLButtonElement>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const [fullscreen, setFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Restore a timer left running in this browser (a reload, a closed tab).
  useEffect(() => {
    setTimer(readStored());
    setNow(Date.now());
    setHydrated(true);
    try {
      setAlertsOn(window.localStorage.getItem(ALERTS_STORAGE_KEY) === "on");
    } catch {
      // Storage blocked: alerts simply start off.
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key === TIMER_STORAGE_KEY) setTimer(readStored());
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const apply = useCallback((next: TimerState) => {
    setTimer(next);
    writeStored(next);
    setNow(Date.now());
  }, []);

  // One tick a second while a phase is running; every tick settles a phase
  // that has reached its planned length.
  const running = timer.status === "active" && timer.runStartedAt !== null;
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      const at = Date.now();
      setNow(at);
      setTimer((prev) => {
        const settled = settle(prev, at);
        if (settled !== prev) writeStored(settled);
        return settled;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    if (confirmingDiscard) keepGoingRef.current?.focus();
  }, [confirmingDiscard]);

  // When a block completes here: chime, and a notification if the person
  // allowed one. TimerAlertWatcher (mounted in the layout) does the same from
  // every other page and tab; both go through alertBlockComplete, which rings
  // each block only once, so a remount or a second watcher never repeats it.
  useEffect(() => {
    if (timer.status !== "active" || !timer.phaseComplete) return;
    alertBlockComplete(timer, (phase) => t(phase === "focus" ? "notificationFocus" : "notificationBreak"));
  }, [timer, t]);

  // Show the countdown in the tab title so it is visible from other tabs.
  useEffect(() => {
    if (!showFocusView || timer.status !== "active") return;
    const base = document.title;
    const left = plannedMs(timer) - phaseElapsedMs(timer, now);
    document.title = `${formatClock(left)} · ${t(timer.phase === "focus" ? "phaseFocus" : "phaseBreak")}`;
    return () => {
      document.title = base;
    };
  }, [timer, now, t, showFocusView]);

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void containerRef.current?.requestFullscreen?.();
  }

  function start() {
    setMessage(null);
    // Neutrino's gameboy screen keeps its scroll position from the ready state;
    // go back to the top so the countdown is what appears.
    containerRef.current?.closest(".nt-gameboy .nt-console-timer")?.scrollTo?.({ top: 0 });
    apply(
      startTimer(Date.now(), clampPreset(preset), {
        subject: target.subject || null,
        syllabusTopicId: target.syllabusTopicId || null,
        planItemId: target.planItemId || null,
      }),
    );
  }

  // Discarding throws a running session away, so it asks first. Focus moves to
  // the safe choice, and Escape cancels.
  function discard() {
    setMessage(null);
    setConfirmingDiscard(false);
    apply({ status: "idle" });
  }

  function toggleAlerts() {
    const next = !alertsOn;
    setAlertsOn(next);
    try {
      window.localStorage.setItem(ALERTS_STORAGE_KEY, next ? "on" : "off");
    } catch {
      // Not remembered across reloads.
    }
    if (next && typeof Notification !== "undefined" && Notification.permission === "default") {
      void Notification.requestPermission().then((permission) => setNotificationsBlocked(permission === "denied"));
    } else if (next && typeof Notification !== "undefined") {
      setNotificationsBlocked(Notification.permission === "denied");
    }
  }

  function endSession() {
    if (timer.status !== "active") return;
    const at = Date.now();
    const frozen = pause(timer, at); // stop the clock while we save
    const result = finish(frozen, at);
    if (!result) return;
    const minutes = Math.round(result.durationSeconds / 60);

    if (!signedIn) {
      apply({ status: "idle" });
      setMessage({ kind: "ok", text: t("savedGuest", { minutes }) });
      return;
    }
    if (result.durationSeconds < 60) {
      apply({ status: "idle" });
      setMessage({ kind: "error", text: t("tooShort") });
      return;
    }
    apply(frozen);
    startTransition(async () => {
      const response = await logStudySession({
        startedAtMs: result.startedAt,
        durationSeconds: result.durationSeconds,
        source: "timer",
        subject: result.target.subject,
        syllabusTopicId: result.target.syllabusTopicId,
        planItemId: result.target.planItemId,
      });
      if (response.ok) {
        apply({ status: "idle" });
        setMessage({ kind: "ok", text: t("saved", { minutes }) });
      } else {
        // Keep the (paused) timer so no time is lost; the student can retry
        // or discard it.
        setMessage({ kind: "error", text: t(`errors.${response.reason}`) });
      }
    });
  }

  if (!hydrated) {
    return <div className="min-h-64" aria-busy="true" />;
  }

  const isActive = timer.status === "active";
  const planned = isActive ? plannedMs(timer) : 0;
  const elapsed = isActive ? phaseElapsedMs(timer, now) : 0;
  const complete = isActive && timer.phaseComplete;
  const paused = isActive && timer.runStartedAt === null && !timer.phaseComplete;
  const focusMinutes = isActive ? Math.floor(focusTotalMs(timer, now) / 60_000) : 0;
  const ledState = complete ? "complete" : paused ? "paused" : "running";
  const stateWord = !isActive
    ? t("stateReady")
    : t(ledState === "complete" ? "stateComplete" : ledState === "paused" ? "statePaused" : "stateRunning");

  return (
    <div
      ref={containerRef}
      className={
        fullscreen
          ? "flex min-h-screen flex-col items-center justify-center gap-8 bg-background p-8"
          : "space-y-6"
      }
    >
      {/* Console: one framed unit with a nameplate strip. Classic: the frame
          and its body are plain wrappers and the strip is hidden, so nothing
          moves. In full-screen view both wrappers are `display: contents`. */}
      <div className={fullscreen ? "contents" : "ui-frame ui-frame-narrow ui-unit"}>
      {!fullscreen ? (
        <div className="ui-strip ui-strip-top ui-strip-frame ui-caps hidden ui-show-flex">
          <span className="ui-id">{t("title")}</span>
          <span className="ui-lamp" data-on={isActive && ledState === "running"}>
            <span aria-hidden="true" className="ui-lamp-box" />
            {stateWord}
          </span>
        </div>
      ) : null}
      <div className={fullscreen ? "contents" : "ui-frame-body space-y-6"}>
      {isActive ? (
        <section aria-label={t("title")} className="space-y-4 text-center">
          {/* In console the LED shows the phase word; this one stays for
              assistive technology (.ui-vh hides it visually, console only). */}
          <p className="label-code ui-vh-led">{t(timer.phase === "focus" ? "phaseFocus" : "phaseBreak")}</p>
          {/* aria-live off: a clock that talks every second is unusable with a
              screen reader. Phase changes are announced in the status below. */}
          {/* The ring is decoration (aria-hidden): the digits stay the
              accessible value. The size and the digits use clamp() so a
              landscape phone in full-screen view does not overflow. */}
          <div
            className={[
              "ui-led-host relative mx-auto aspect-square",
              fullscreen ? "w-[min(80vmin,34rem)]" : "w-[min(80vw,18rem)]",
            ].join(" ")}
            data-fullscreen={fullscreen}
          >
            <svg viewBox="0 0 100 100" aria-hidden="true" className="ui-dup absolute inset-0 h-full w-full -rotate-90">
              <circle cx="50" cy="50" r="46" fill="none" strokeWidth="4" className="stroke-border" />
              <circle
                cx="50"
                cy="50"
                r="46"
                fill="none"
                strokeWidth="4"
                strokeLinecap="round"
                className="stroke-brand transition-[stroke-dashoffset] duration-1000 ease-linear motion-reduce:transition-none"
                strokeDasharray={2 * Math.PI * 46}
                strokeDashoffset={2 * Math.PI * 46 * (1 - (planned > 0 ? Math.min(elapsed / planned, 1) : 0))}
              />
            </svg>
            <p
              role="timer"
              aria-live="off"
              className="ui-vh-led absolute inset-0 flex items-center justify-center font-mono font-bold tabular-nums text-foreground"
              style={{ fontSize: fullscreen ? "clamp(3rem, 20vmin, 9rem)" : "clamp(2.5rem, 14vw, 4.5rem)" }}
            >
              {formatClock(planned - elapsed)}
            </p>
            {/* Console only (aria-hidden decoration): the same time, the same
                fraction as the ring above, drawn as an LED unit. */}
            <LedDisplay
              text={formatClock(planned - elapsed)}
              phase={timer.phase}
              state={ledState}
              fraction={planned > 0 ? Math.min(elapsed / planned, 1) : 0}
              phaseLabel={t(timer.phase === "focus" ? "phaseFocus" : "phaseBreak")}
              stateLabel={stateWord}
            />
          </div>
          <p className="ui-timer-elapsed text-sm text-muted-foreground">{t("elapsedFocus", { minutes: focusMinutes })}</p>

          <div className="ui-timer-actions flex flex-wrap items-center justify-center gap-2">
            {!complete ? (
              paused ? (
                <Button onClick={() => apply(resume(timer, Date.now()))}>{t("resume")}</Button>
              ) : (
                <Button variant="outline" onClick={() => apply(pause(timer, Date.now()))}>
                  {t("pause")}
                </Button>
              )
            ) : null}
            <Button
              variant={complete ? "default" : "outline"}
              onClick={() => apply(nextPhase(timer, Date.now()))}
            >
              {timer.phase === "focus"
                ? complete
                  ? t("startBreak")
                  : t("skipToBreak")
                : complete
                  ? t("nextFocus")
                  : t("skipBreak")}
            </Button>
            <Button variant="outline" onClick={endSession} disabled={pending}>
              {t("finish")}
            </Button>
            <Button variant="ghost" onClick={() => setConfirmingDiscard(true)} disabled={pending}>
              {t("discard")}
            </Button>
          </div>
          {confirmingDiscard ? (
            <Notice
              tone="warning"
              role="alertdialog"
              aria-label={t("discardConfirm")}
              onKeyDown={(event) => {
                if (event.key === "Escape") setConfirmingDiscard(false);
              }}
              className="ui-notice mx-auto max-w-md space-y-3 text-left"
            >
              <p>{t("discardConfirm")}</p>
              <div className="flex flex-wrap gap-2">
                <Button ref={keepGoingRef} onClick={() => setConfirmingDiscard(false)}>
                  {t("discardKeep")}
                </Button>
                <Button variant="outline" onClick={discard}>
                  {t("discardYes")}
                </Button>
              </div>
            </Notice>
          ) : null}
        </section>
      ) : (
        <section className="space-y-5">
          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-foreground">{t("presetsLabel")}</legend>
            <div className="flex flex-wrap gap-2">
              {TIMER_PRESETS.map((option) => {
                const selected = option.focusMin === preset.focusMin && option.breakMin === preset.breakMin;
                return (
                  <ToggleChip
                    key={`${option.focusMin}-${option.breakMin}`}
                    selected={selected}
                    onClick={() => setPreset(option)}
                  >
                    {t("preset", { focus: option.focusMin, rest: option.breakMin })}
                  </ToggleChip>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:max-w-sm">
              <label className="space-y-1 text-sm">
                <span className="font-medium text-foreground">{t("customFocus")}</span>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={TIMER_LIMITS.minFocusMin}
                  max={TIMER_LIMITS.maxFocusMin}
                  value={preset.focusMin}
                  onChange={(event) => setPreset({ ...preset, focusMin: Number(event.target.value) })}
                  onBlur={() => setPreset(clampPreset(preset))}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-medium text-foreground">{t("customBreak")}</span>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={TIMER_LIMITS.minBreakMin}
                  max={TIMER_LIMITS.maxBreakMin}
                  value={preset.breakMin}
                  onChange={(event) => setPreset({ ...preset, breakMin: Number(event.target.value) })}
                  onBlur={() => setPreset(clampPreset(preset))}
                />
              </label>
            </div>
          </fieldset>

          <TopicPicker
            subjects={subjects}
            planItems={planItems}
            value={target}
            onChange={setTarget}
          />

          <Button onClick={start}>{t("start")}</Button>
          {!signedIn ? (
            <p className="text-sm text-muted-foreground">
              {t("guestNote")}{" "}
              <Link href="/login?next=/timer" className="underline underline-offset-4">
                {t("signInToLog")}
              </Link>
            </p>
          ) : null}
        </section>
      )}

      {/* One polite region announces phase changes and results. */}
      <div role="status" aria-live="polite" className="min-h-6 text-sm">
        {complete ? (
          <p className="font-medium text-foreground">
            {t(timer.status === "active" && timer.phase === "focus" ? "focusComplete" : "breakComplete")}
          </p>
        ) : null}
        {message ? (
          <p
            className={
              message.kind === "ok"
                ? "text-success"
                : "text-danger"
            }
          >
            {message.text}
          </p>
        ) : null}
      </div>
      </div>
      </div>

      <div className="flex flex-col items-center gap-1">
        <ToggleChip selected={alertsOn} onClick={toggleAlerts} className="gap-2">
          {alertsOn ? <Bell aria-hidden className="h-4 w-4" /> : <BellOff aria-hidden className="h-4 w-4" />}
          {t("alertsLabel")}
        </ToggleChip>
        {alertsOn && notificationsBlocked ? (
          <p className="text-xs text-muted-foreground">{t("alertsBlocked")}</p>
        ) : null}
      </div>

      {showFocusView ? (
        <button
          type="button"
          onClick={toggleFullscreen}
          className="inline-flex min-h-10 items-center gap-2 text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          {fullscreen ? <Minimize2 aria-hidden className="h-4 w-4" /> : <Maximize2 aria-hidden className="h-4 w-4" />}
          {fullscreen ? t("exitFocusView") : t("focusView")}
        </button>
      ) : null}
    </div>
  );
}
