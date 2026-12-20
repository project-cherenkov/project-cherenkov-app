"use client";

import { useCallback, useLayoutEffect, useState, useSyncExternalStore } from "react";

import {
  applyInterfaceStyle,
  localStorageInterfaceStyleStore,
  resolveInterfaceStyle,
  type InterfaceStyle,
  type InterfaceStyleStore,
} from "@/lib/interface-style";

// The one place that talks to storage. Swap this for an account-backed store
// when sync is added.
let store: InterfaceStyleStore = localStorageInterfaceStyleStore;
export function setInterfaceStyleStore(next: InterfaceStyleStore) {
  store = next;
}

function subscribe(listener: () => void) {
  return store.subscribe(listener);
}

/**
 * The visitor's explicit choice (null until they make one), the style that is
 * in effect, and a setter. `choice` is null on the server and on the first
 * client render, so nothing is shown selected until the browser has been asked.
 */
export function useInterfaceStyle() {
  const stored = useSyncExternalStore(
    subscribe,
    () => store.read(),
    () => null,
  );
  const [mounted, setMounted] = useState(false);
  // Layout effects, so <html data-ui> is set before the browser paints a remounted tree.
  useLayoutEffect(() => setMounted(true), []);

  const effective: InterfaceStyle = mounted
    ? resolveInterfaceStyle({
        stored,
        forcedColors: typeof window.matchMedia === "function" && window.matchMedia("(forced-colors: active)").matches,
        contrastMore: typeof window.matchMedia === "function" && window.matchMedia("(prefers-contrast: more)").matches,
      })
    : "console";

  // Keep <html data-ui> in step when the choice changes in this tab or another.
  useLayoutEffect(() => {
    if (mounted) applyInterfaceStyle(effective);
  }, [mounted, effective]);

  const setStyle = useCallback((style: InterfaceStyle | null) => store.write(style), []);
  return { choice: mounted ? effective : null, stored, effective, setStyle };
}
