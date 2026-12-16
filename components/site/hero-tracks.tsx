"use client";

import { useEffect, useRef } from "react";

// Console style only: faint particle tracks drifting across the hero, like
// charged particles through a detector. Decorative.
//   - Does nothing in classic: no listeners, no frames.
//   - Time-based (distance = speed x seconds), so it looks the same at 30, 60
//     and 144 Hz.
//   - Runs only while the hero is on screen and the tab is visible.
//   - Under prefers-reduced-motion it draws one still frame and never animates.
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
      for (const t of tracks) {
        t.x += t.speed * dt;
        if (t.x - t.len > width) {
          t.x = 0;
          t.y = Math.round(Math.random() * height);
        }
      }
      paint();
      schedule();
    }

    function shouldRun() {
      return isConsole() && visible && tabVisible && !reduced.matches;
    }
    function schedule() {
      if (!frame && shouldRun()) frame = requestAnimationFrame(tick);
    }
    function stop() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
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
    update();

    return () => {
      stop();
      resizeObserver.disconnect();
      intersection.disconnect();
      attrs.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      reduced.removeEventListener("change", update);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden="true" className="ui-hero-canvas hidden ui-show-block" />;
}
