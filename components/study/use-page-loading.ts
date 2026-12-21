"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";

import { isPageNavigationClick, trickle } from "@/lib/neutrino-load";

export type PageLoadPhase = "idle" | "loading" | "done";
export interface PageLoadState {
  phase: PageLoadPhase;
  /** 0..1. Meaningful while loading, and 1 for the moment it finishes. */
  progress: number;
}

// A navigation that finishes before this never shows a ring: instant,
// already-prefetched page changes would only make it flicker.
const SHOW_DELAY_MS = 150;
// How often the ring creeps forward while a page loads.
const TICK_MS = 120;
// How long the full ring stays before it goes away.
const DONE_HOLD_MS = 350;
// A click that never changes the path (a link back to the same page after a
// redirect, a navigation the router dropped) must not leave the ring up.
const GIVE_UP_MS = 8000;

const IDLE: PageLoadState = { phase: "idle", progress: 0 };

/**
 * Whether the page is loading: the first load of the document, and every
 * in-site navigation by link or by the back and forward buttons.
 *
 * The App Router has no navigation events, so a navigation is recognised by its
 * start (a click on a link to another page of this site, or `popstate`) and by
 * its end (the pathname changing). That means a navigation started from code
 * (`router.push`) is not seen; links are, which is nearly all of this site.
 *
 * With reduced motion the ring is held half full until the page is ready
 * instead of creeping, so nothing keeps moving.
 */
export function usePageLoading(enabled: boolean): PageLoadState {
  const pathname = usePathname();
  const [state, setState] = useState<PageLoadState>(IDLE);
  const [reducedMotion, setReducedMotion] = useState(false);

  const inFlight = useRef(false);
  const shown = useRef(false);
  const timers = useRef<{
    delay?: number;
    tick?: number;
    giveUp?: number;
    hold?: number;
  }>({});
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(query.matches);
    const onChange = () => setReducedMotion(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  const stopTimers = useCallback(() => {
    const t = timers.current;
    window.clearTimeout(t.delay);
    window.clearInterval(t.tick);
    window.clearTimeout(t.giveUp);
    t.delay = t.tick = t.giveUp = undefined;
  }, []);

  const reset = useCallback(() => {
    stopTimers();
    window.clearTimeout(timers.current.hold);
    timers.current.hold = undefined;
    inFlight.current = false;
    shown.current = false;
    setState(IDLE);
  }, [stopTimers]);

  const start = useCallback(() => {
    if (inFlight.current) return;
    inFlight.current = true;
    window.clearTimeout(timers.current.hold);
    timers.current.hold = undefined;
    timers.current.delay = window.setTimeout(() => {
      shown.current = true;
      setState({ phase: "loading", progress: reducedMotion ? 0.5 : 0.08 });
      if (!reducedMotion) {
        timers.current.tick = window.setInterval(() => {
          setState((current) =>
            current.phase === "loading" ? { phase: "loading", progress: trickle(current.progress) } : current,
          );
        }, TICK_MS);
      }
    }, SHOW_DELAY_MS);
    timers.current.giveUp = window.setTimeout(reset, GIVE_UP_MS);
  }, [reducedMotion, reset]);

  const finish = useCallback(() => {
    if (!inFlight.current) return;
    inFlight.current = false;
    stopTimers();
    // Done before it was ever shown: nothing to wrap up.
    if (!shown.current) return;
    shown.current = false;
    setState({ phase: "done", progress: 1 });
    timers.current.hold = window.setTimeout(() => setState(IDLE), DONE_HOLD_MS);
  }, [stopTimers]);

  // The pathname changing is the end of a navigation.
  useEffect(() => {
    if (lastPath.current !== null && lastPath.current !== pathname) finish();
    lastPath.current = pathname;
  }, [pathname, finish]);

  // Turned off (the dock is hidden): drop everything in flight.
  useEffect(() => {
    if (!enabled) reset();
  }, [enabled, reset]);

  // The first load of the document, when it is still going after this mounts.
  useEffect(() => {
    if (!enabled || document.readyState === "complete") return;
    start();
    window.addEventListener("load", finish, { once: true });
    return () => window.removeEventListener("load", finish);
  }, [enabled, start, finish]);

  // Starts: a click on a link to another page, or back / forward.
  useEffect(() => {
    if (!enabled) return;
    function onClick(event: MouseEvent) {
      // `defaultPrevented` is NOT checked: Next's <Link> calls preventDefault
      // and navigates itself, so every link it handles would look cancelled.
      const anchor = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null | undefined;
      if (!anchor) return;
      const location = window.location;
      const counts = isPageNavigationClick({
        href: anchor.getAttribute("href") ?? "",
        origin: location.origin,
        pathname: location.pathname,
        search: location.search,
        target: anchor.getAttribute("target"),
        download: anchor.hasAttribute("download"),
        button: event.button,
        modifier: event.ctrlKey || event.metaKey || event.shiftKey || event.altKey,
      });
      if (counts) start();
    }
    function onPopState() {
      // By now the address bar already shows the new page, so compare it with
      // the page that was rendered last.
      if (window.location.pathname !== lastPath.current) start();
    }
    document.addEventListener("click", onClick);
    window.addEventListener("popstate", onPopState);
    return () => {
      document.removeEventListener("click", onClick);
      window.removeEventListener("popstate", onPopState);
    };
  }, [enabled, start]);

  useEffect(
    () => () => {
      stopTimers();
      window.clearTimeout(timers.current.hold);
    },
    [stopTimers],
  );

  return state;
}
