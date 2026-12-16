"use client";

import { useEffect, useRef } from "react";

import { nextRippleDelayMs, particleSpeedMultiplier, rippleFrame, RIPPLE_LIFETIME_MS, RIPPLE_RATE_DEFAULT } from "@/lib/hero-motion";
import { getParticleSpeedStore, getRippleRateStore } from "@/components/site/use-particle-speed";

// Console style only: faint particle tracks drifting across the hero, like
// charged particles through a detector. Decorative.
//   - Does nothing in classic: no listeners, no frames.
//   - Time-based (distance = speed x seconds), so it looks the same at 30, 60
//     and 144 Hz.
//   - Runs only while the hero is on screen and the tab is visible.
//   - Under prefers-reduced-motion it draws one still frame and never animates.
//   - The "Particle speed" setting (lib/hero-motion.ts) scales every track's
//     speed; 0% holds them still. It never touches opacity.
//   - Now and then a ripple spreads from a track head, as in the approved mock.
//     "Ripple frequency" sets how often (0 = never). A ripple is drawn at no more
//     than TRACK_ALPHA_MAX, the same contrast ceiling as the tracks.
//   - These tracks exist only on the home page hero, on purpose: elsewhere they
//     would compete with the reading.
// Colour is the --ui-track-rgb token, so it follows the theme.

interface Track {
  x: number;
  y: number;
  len: number;
  speed: number; // px per second
  alpha: number;
}

const MAX_DPR = 2;
// Track opacity range. The ceiling is a contrast limit, not a taste: a track
// head passing behind muted body text must keep it at 4.5:1 or better (5.2:1 in
// dark, 5.0:1 in light at 0.30; it would be 3.6:1 at 0.45). The test in
// hero-tracks.test.ts recomputes this, so raise the number only with it.
export const TRACK_ALPHA_MIN = 0.08;
export const TRACK_ALPHA_MAX = 0.3;

interface Ripple {
  x: number;
  y: number;
  t: number; // clock (ms) when it started
}

function makeTracks(width: number, height: number): Track[] {
  const count = Math.max(8, Math.min(22, Math.round(width / 70)));
  return Array.from({ length: count }, () => ({
    x: Math.random() * width,
    y: Math.round(Math.random() * height),
    len: 40 + Math.random() * 130,
    speed: 18 + Math.random() * 60,
    alpha: TRACK_ALPHA_MIN + Math.random() * (TRACK_ALPHA_MAX - TRACK_ALPHA_MIN),
  }));
}

export function HeroTracks() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = document.documentElement;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const context: CanvasRenderingContext2D = ctx;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    let tracks: Track[] = [];
    let width = 0;
    let height = 0;
    let rgb = "12 105 141";
    let frame = 0;
    let last = 0;
    let visible = true;
    let tabVisible = !document.hidden;
    const speedStore = getParticleSpeedStore();
    let speedScale = particleSpeedMultiplier(speedStore.read());
    const rippleStore = getRippleRateStore();
    let rippleRate = rippleStore.read() ?? RIPPLE_RATE_DEFAULT;
    let ripples: Ripple[] = [];
    let clock = 0; // ms, from requestAnimationFrame's timestamps
    let nextRipple = 0; // clock time of the next ripple; 0 = not scheduled yet

    const isConsole = () => root.getAttribute("data-ui") === "console";

    function readColour() {
      const value = getComputedStyle(root).getPropertyValue("--ui-track-rgb").trim();
      if (value) rgb = value.replace(/\s+/g, ",");
    }

    function paint() {
      context.clearRect(0, 0, width, height);
      for (const t of tracks) {
        context.fillStyle = `rgba(${rgb},${t.alpha})`;
        context.fillRect(t.x - t.len, t.y, t.len, 1);
        context.fillRect(t.x, t.y - 1, 4, 4);
      }
      for (const r of ripples) {
        const frame = rippleFrame(clock - r.t, TRACK_ALPHA_MAX);
        if (!frame) continue;
        context.strokeStyle = `rgba(${rgb},${frame.alpha})`;
        context.lineWidth = 2;
        context.beginPath();
        for (let i = 0; i <= 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          const px = r.x + frame.radius * Math.cos(a);
          const py = r.y + frame.radius * Math.sin(a);
          if (i) context.lineTo(px, py);
          else context.moveTo(px, py);
        }
        context.stroke();
      }
    }

    function resize() {
      const rect = canvas!.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      canvas!.width = width * dpr;
      canvas!.height = height * dpr;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      readColour();
      tracks = makeTracks(width, height);
      paint();
    }

    function tick(now: number) {
      frame = 0;
      const dt = Math.min(0.1, (now - (last || now)) / 1000);
      last = now;
      clock = now;
      ripples = ripples.filter((r) => now - r.t < RIPPLE_LIFETIME_MS);
      if (rippleRate > 0 && tracks.length > 0) {
        if (nextRipple === 0) nextRipple = now + (nextRippleDelayMs(rippleRate) ?? 0);
        if (now >= nextRipple) {
          const head = tracks[Math.floor(Math.random() * tracks.length)]!;
          ripples.push({ x: Math.min(head.x, width * 0.85), y: Math.min(head.y, height * 0.7), t: now });
          nextRipple = now + (nextRippleDelayMs(rippleRate) ?? 0);
        }
      }
      for (const t of tracks) {
        t.x += t.speed * speedScale * dt;
        if (t.x - t.len > width) {
          t.x = 0;
          t.y = Math.round(Math.random() * height);
        }
      }
      paint();
      schedule();
    }

    function shouldRun() {
      return isConsole() && visible && tabVisible && !reduced.matches && (speedScale > 0 || rippleRate > 0 || ripples.length > 0);
    }
    function schedule() {
      if (!frame && shouldRun()) frame = requestAnimationFrame(tick);
    }
    function stop() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      nextRipple = 0; // so a ripple is not "overdue" when the loop resumes
    }
    function update() {
      if (shouldRun()) schedule();
      else stop();
    }

    resize();
    const resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(canvas);
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true;
      update();
    });
    intersection.observe(canvas);
    const onVisibility = () => {
      tabVisible = !document.hidden;
      update();
    };
    document.addEventListener("visibilitychange", onVisibility);
    reduced.addEventListener("change", update);
    // Theme or interface-style changes: recolour, and start or stop.
    const attrs = new MutationObserver(() => {
      readColour();
      paint();
      update();
    });
    attrs.observe(root, { attributes: true, attributeFilter: ["class", "data-ui"] });
    const unsubscribeSpeed = speedStore.subscribe(() => {
      speedScale = particleSpeedMultiplier(speedStore.read());
      update();
    });
    const unsubscribeRipples = rippleStore.subscribe(() => {
      rippleRate = rippleStore.read() ?? RIPPLE_RATE_DEFAULT;
      nextRipple = 0; // reschedule at the new pace
      if (rippleRate === 0) ripples = [];
      paint();
      update();
    });
    update();

    return () => {
      stop();
      unsubscribeSpeed();
      unsubscribeRipples();
      resizeObserver.disconnect();
      intersection.disconnect();
      attrs.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      reduced.removeEventListener("change", update);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className="ui-hero-canvas hidden ui-show-block" />;
}
