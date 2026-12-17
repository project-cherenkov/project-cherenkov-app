"use client";

import { useCallback, useSyncExternalStore } from "react";

import {
  PARTICLE_SPEED_DEFAULT,
  RIPPLE_RATE_DEFAULT,
  localStorageParticleSpeedStore,
  localStorageRippleRateStore,
  type ParticleSpeedStore,
} from "@/lib/hero-motion";

// The one place that talks to storage for this setting. Swap for an
// account-backed store when sync is added.
let store: ParticleSpeedStore = localStorageParticleSpeedStore;
export function setParticleSpeedStore(next: ParticleSpeedStore) {
  store = next;
}
export function getParticleSpeedStore(): ParticleSpeedStore {
  return store;
}

/** The percentage in effect (100 until the visitor chooses), plus a setter. null resets. */
export function useParticleSpeed() {
  const stored = useSyncExternalStore(
    (listener) => store.subscribe(listener),
    () => store.read(),
    () => null,
  );
  const setPercent = useCallback((percent: number | null) => store.write(percent), []);
  return { percent: stored ?? PARTICLE_SPEED_DEFAULT, stored, setPercent };
}

// Ripple frequency (ripples per minute): same shape, its own store.
let rippleStore: ParticleSpeedStore = localStorageRippleRateStore;
export function setRippleRateStore(next: ParticleSpeedStore) {
  rippleStore = next;
}
export function getRippleRateStore(): ParticleSpeedStore {
  return rippleStore;
}

/** The ripple rate in effect (24 a minute until the visitor chooses), plus a setter. null resets. */
export function useRippleRate() {
  const stored = useSyncExternalStore(
    (listener) => rippleStore.subscribe(listener),
    () => rippleStore.read(),
    () => null,
  );
  const setRate = useCallback((rate: number | null) => rippleStore.write(rate), []);
  return { rate: stored ?? RIPPLE_RATE_DEFAULT, stored, setRate };
}
