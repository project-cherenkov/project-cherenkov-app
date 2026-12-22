"use client";

import  { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import  { usePathname } from "@/i18n/routing";
import { useSession } from "@/lib/auth-client";
import { ManifoldMascot, type MascotMood } from "@/components/study/manifold-mascot";
import { CompanionTrail } from "@/components/study/companion-trail";
import { NtIcon } from "@/components/study/nt-icon";
import { NeutrinoLoadRing } from "@/components/study/neutrino-load-ring";
import { usePageLoading } from "@/components/study/use-page-loading";
import { NeutrinoGlyph, type GlyphKind } from "@/components/study/neutrino-glyph";
import  { type NtWindowState } from "@/components/study/neutrino-window-controls";
import { CompanionPanel, type AnswerMode, type Message } from "@/components/study/neutrino-panel";
import { useCompanionPrefs } from "@/components/study/use-companion-prefs";
import { cancelAllAnimations, useCompanionWander } from "@/components/study/use-companion-wander";
import {
  COMPANION_SIZE_PX,
  DEFAULT_COMPANION_PREFS,
  DEFAULT_DRIFT_SPEED,
} from "@/lib/companion-settings";

import {
  DEFAULT_DOCK_POSITION,
  DEFAULT_PANEL_SIZE,
  DOCK_MARGIN,
  GAMEBOY_MIN_PANEL_SIZE,
  MIN_PANEL_SIZE,
  MINIMISED_PANEL_HEIGHT,
  PANEL_MARGIN,
  clampPixels,
  keyboardResize,
  parseStoredPanelSize,
  parseStoredPosition,
  pixelsToPosition,
  placePanel,
  positionToPixels,
  resizeFrame,
  windowFrame,
  type DockPosition,
  type PanelEdge,
  type PanelFrame,
  type PanelSize,
  type Viewport,
} from "@/lib/companion-position";

type CompanionWindow = Window & {
  documentPictureInPicture?: {
    requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
  };
};

const POSITION_KEY = "neutrino-position-v1";
const HIDDEN_KEY = "neutrino-hidden-v1";
const INTRO_KEY = "neutrino-intro-dismissed-v1";
const INTRO_VISIBLE_MS = 6000;
const SHEET_INSET = 16;
const DEFAULT_SHEET_HEIGHT = 576;
// How much horizontal room the intro bubble needs beside the mascot (its width
// plus the gap and a margin from the screen edge).
const INTRO_ROOM_PX = 230;
const SLOW_KEY = "neutrino-3d-slow-v1";
const PANEL_SIZE_KEY = "neutrino-panel-size-v1";

function copyStyles(source: Document, target: Document) {
  source.querySelectorAll('link[rel="stylesheet"], style').forEach((node) => {
    target.head.appendChild(node.cloneNode(true));
  });
  target.documentElement.className = source.documentElement.className;
  target.body.className = source.body.className;
}

function readSession(key: string) {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSession(key: string, value: string | null) {
  try {
    if (value === null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
  } catch {
    // Blocked storage: the choice simply lasts until the next render.
  }
}

// The draggable mascot plus the companion panel it opens. Works in the page,
// and the panel can be popped out into a floating window.
export function InPageNeutrino() {
  const t = useTranslations("companion");
  const pathname = usePathname();
  const { data: session } = useSession();
  const signedIn = Boolean(session);
  const { prefs, update: updatePrefs } = useCompanionPrefs(signedIn);
  const panelId = useId();
  const helpId = useId();

  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [resetMotion, setResetMotion] = useState(false);
  const [introVisible, setIntroVisible] = useState(false);
  // Which side of the mascot the intro bubble sits on: "left" puts the bubble to
  // the mascot's left (the natural choice for the default bottom-right corner).
  const [introSide, setIntroSide] = useState<"left" | "right">("left");
  const [openAnchor, setOpenAnchor] = useState<{ left: number; top: number } | null>(null);
  const [driftPaused, setDriftPaused] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatId, setChatId] = useState<string | null>(null);
  const [activity, setActivity] = useState<{ tab: "ask" | "timer" | "settings"; error: boolean }>({ tab: "ask", error: false });
  const [busy, setBusy] = useState(false);
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const [pipRoot, setPipRoot] = useState<HTMLDivElement | null>(null);
  const [floatingUnsupported, setFloatingUnsupported] = useState(false);
  const [aiNoticeOpen, setAiNoticeOpen] = useState(false);
  // Pixel style only. Never saved: the panel always opens as a normal window.
  const [windowState, setWindowState] = useState<NtWindowState>("normal");

  const [hiddenForNow, setHiddenForNow] = useState(false);
  const [fellBack, setFellBack] = useState(false);
  const [position, setPosition] = useState<DockPosition>(DEFAULT_DOCK_POSITION);
  const [viewport, setViewport] = useState<Viewport>({ width: 1024, height: 768 });
  const [dragPx, setDragPx] = useState<{ left: number; top: number } | null>(null);
  // FAQ is always where the companion starts. The choice is kept while the
  // student stays on the site, but never saved: coming back opens the FAQ.
  const [mode, setMode] = useState<AnswerMode>("faq");
  // null = the default panel size. liveFrame is the panel while an edge is being dragged.
  const [panelSize, setPanelSize] = useState<PanelSize | null>(null);
  const [liveFrame, setLiveFrame] = useState<PanelFrame | null>(null);
  const [pageMood, setPageMood] = useState<MascotMood>("idle");

  const dockRef = useRef<HTMLButtonElement>(null);
  const wanderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!introVisible) return;
    const timer = window.setTimeout(() => setIntroVisible(false), INTRO_VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [introVisible]);

  // The mascot roams, so the side with room for the bubble changes. Look at where
  // it is on screen (not at its resting spot) and only switch sides once the
  // current side runs out of room, so the bubble does not flip back and forth.
  useEffect(() => {
    if (!introVisible || open) return undefined;
    const place = () => {
      const rect = dockRef.current?.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) return;
      const roomLeft = rect.left;
      const roomRight = window.innerWidth - rect.right;
      setIntroSide((current) => {
        if ((current === "left" ? roomLeft : roomRight) >= INTRO_ROOM_PX) return current;
        return roomLeft >= roomRight ? "left" : "right";
      });
    };
    place();
    const interval = window.setInterval(place, 200);
    return () => window.clearInterval(interval);
  }, [introVisible, open]);
  const panelRef = useRef<HTMLElement>(null);
  const dragRef = useRef<{ id: number; startX: number; startY: number; left: number; top: number; moved: boolean; last: { left: number; top: number } } | null>(null);
  const resizeRef = useRef<{ id: number; startX: number; startY: number; start: PanelFrame; edges: PanelEdge[]; minimum: PanelSize; sheet: boolean; last: PanelFrame } | null>(null);
  const suppressClickUntil = useRef(0);
  const restoreFocus = useRef(false);
  const previousPath = useRef(pathname);
  const driftTimer = useRef<number | null>(null);

  const size = COMPANION_SIZE_PX[prefs.size];
  const minimum = prefs.style === "gameboy" ? GAMEBOY_MIN_PANEL_SIZE : MIN_PANEL_SIZE;
  const positionRef = useRef(position);
  positionRef.current = position;
  const sizeRef = useRef(size);
  sizeRef.current = size;
  const sheetOpenRef = useRef(false);
  const mood: MascotMood = busy ? "thinking" : open ? "curious" : pageMood;
  const showDock = mounted && prefs.enabled;
  const aiEnabled = prefs.aiEnabled;
  const use3d = prefs.rotation === "3d" || (prefs.rotation === "auto" && !fellBack);
  // The ring around the dock while a page loads (see neutrino-load-ring.tsx).
  const pageLoad = usePageLoading(showDock && !hiddenForNow);

  useEffect(() => {
    setMounted(true);
    try {
      const stored = parseStoredPosition(window.localStorage.getItem(POSITION_KEY));
      if (stored) setPosition(stored);
      const storedSize = parseStoredPanelSize(window.localStorage.getItem(PANEL_SIZE_KEY), prefs.style === "gameboy" ? GAMEBOY_MIN_PANEL_SIZE : MIN_PANEL_SIZE);
      if (storedSize) setPanelSize(storedSize);
    } catch {
      // Storage blocked: the default corner is used.
    }
    setHiddenForNow(readSession(HIDDEN_KEY) === "1");
    setFellBack(readSession(SLOW_KEY) === "1");
    // The intro bubble shows ONCE. The dismissal is stored when it is first
    // shown (not only when it is clicked), and it hides itself after
    // INTRO_VISIBLE_MS, so a roaming dock never carries a speech bubble over the
    // text a first-time visitor is reading.
    try {
      const firstView = window.localStorage.getItem(INTRO_KEY) !== "1";
      setIntroVisible(firstView);
      if (firstView) window.localStorage.setItem(INTRO_KEY, "1");
    } catch { /* Keep the intro optional when storage is unavailable. */ }
    const measure = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    setPageMood("curious");
    const timeout = window.setTimeout(() => setPageMood("idle"), 2200);
    return () => window.clearTimeout(timeout);
  }, [pathname]);

  // Choosing "Automatic" again gives 3D another chance.
  useEffect(() => {
    if (prefs.rotation === "auto") return;
    setFellBack(false);
    writeSession(SLOW_KEY, null);
  }, [prefs.rotation]);

  useEffect(() => {
    if (!showDock || hiddenForNow) setOpen(false);
  }, [showDock, hiddenForNow]);

  // However the panel closed, it opens as a normal window next time.
  useEffect(() => {
    if (!open) setWindowState("normal");
  }, [open]);

  useEffect(() => {
    if (!open && !pipWindow) return;
    if (driftTimer.current !== null) window.clearTimeout(driftTimer.current);
    driftTimer.current = null;
  }, [open, pipWindow]);

  useEffect(() => () => {
    if (driftTimer.current !== null) window.clearTimeout(driftTimer.current);
  }, []);

  // Turning the AI off drops back to the FAQ, and turning it on again does not
  // silently put the student back in a mode that sends text to an AI service.
  useEffect(() => {
    if (!aiEnabled) setMode("faq");
  }, [aiEnabled]);

  useEffect(() => {
    if (!pipWindow) return;
    const onClose = () => {
      setPipWindow(null);
      setPipRoot(null);
      pauseDriftForCooldown();
    };
    pipWindow.addEventListener("pagehide", onClose);
    return () => pipWindow.removeEventListener("pagehide", onClose);
  }, [pipWindow]);

  useEffect(() => {
    if (pipWindow) pipWindow.document.title = prefs.name;
  }, [pipWindow, prefs.name]);

  // Move focus into the panel when it opens, and back to the mascot when it closes.
  useEffect(() => {
    if (open) panelRef.current?.focus();
    else if (restoreFocus.current) {
      restoreFocus.current = false;
      dockRef.current?.focus();
    }
  }, [open]);

  function closePanel() {
    restoreFocus.current = true;
    setWindowState("normal");
    setOpen(false);
    setOpenAnchor(null);
    pauseDriftForCooldown();
  }

  function pauseDriftForCooldown() {
    setDriftPaused(true);
    if (driftTimer.current !== null) window.clearTimeout(driftTimer.current);
    driftTimer.current = window.setTimeout(() => {
      driftTimer.current = null;
      if (dragRef.current) return;
      setDriftPaused(false);
    }, 5_000);
  }

  function requestAi() {
    if (prefs.aiAcknowledged) {
      setMode("ai");
    } else {
      setAiNoticeOpen(true);
    }
  }

  async function acknowledgeAi() {
    const result = await updatePrefs({ aiAcknowledged: true });
    if (result === "error") return;
    setAiNoticeOpen(false);
    setMode("ai");
  }

  function savePosition(next: DockPosition) {
    setPosition(next);
    try {
      window.localStorage.setItem(POSITION_KEY, JSON.stringify(next));
    } catch {
      // Not persisted; still applies for this page view.
    }
  }

  function resetPosition() {
    savePosition(DEFAULT_DOCK_POSITION);
    const next = positionToPixels(DEFAULT_DOCK_POSITION, viewport, size);
    if (open) setOpenAnchor(next);
    resetDockMotion();
  }

  function savePanelSize(next: PanelSize | null) {
    setPanelSize(next);
    try {
      if (next) window.localStorage.setItem(PANEL_SIZE_KEY, JSON.stringify(next));
      else window.localStorage.removeItem(PANEL_SIZE_KEY);
    } catch {
      // Not persisted; the size still applies for this page view.
    }
  }

  function resetDockMotion() {
    setResetMotion(true);
    window.requestAnimationFrame(() => setResetMotion(false));
  }

  function resetAllLayout() {
    savePosition(DEFAULT_DOCK_POSITION);
    savePanelSize(null);
    try { window.localStorage.removeItem(INTRO_KEY); } catch { /* Defaults still apply for this visit. */ }
    setIntroVisible(true);
    writeSession(HIDDEN_KEY, null);
    writeSession(SLOW_KEY, null);
    setHiddenForNow(false);
    setFellBack(false);
    setDriftPaused(true);
    if (driftTimer.current !== null) window.clearTimeout(driftTimer.current);
    driftTimer.current = window.setTimeout(() => {
      driftTimer.current = null;
      setDriftPaused(false);
    }, 5_000);
    const next = positionToPixels(DEFAULT_DOCK_POSITION, viewport, COMPANION_SIZE_PX[DEFAULT_COMPANION_PREFS.size]);
    setOpenAnchor(next);
    resetDockMotion();
  }

  function onResizeDown(event: PointerEvent<HTMLElement>, edges: PanelEdge[], frame: PanelFrame, minimum: PanelSize, sheet: boolean) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    resizeRef.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, start: frame, edges, minimum, sheet, last: frame };
    setLiveFrame(frame);
  }

  function onResizeMove(event: PointerEvent<HTMLElement>) {
    const resize = resizeRef.current;
    if (!resize || resize.id !== event.pointerId) return;
    const dx = event.clientX - resize.startX;
    const dy = event.clientY - resize.startY;
    resize.last = resizeFrame(resize.start, resize.edges, dx, dy, viewport, resize.minimum);
    if (resize.sheet && resize.edges.some((edge) => edge === "left" || edge === "right")) {
      const widthDelta = resize.edges.includes("left") ? -dx : dx;
      const maxWidth = Math.max(resize.minimum.width, viewport.width - SHEET_INSET * 2);
      resize.last.width = Math.max(resize.minimum.width, Math.min(maxWidth, resize.start.width + widthDelta));
      resize.last.left = (viewport.width - resize.last.width) / 2;
    }
    setLiveFrame(resize.last);
  }

  function onResizeUp(event: PointerEvent<HTMLElement>, commit: boolean) {
    const resize = resizeRef.current;
    if (!resize || resize.id !== event.pointerId) return;
    resizeRef.current = null;
    setLiveFrame(null);
    // A click on a handle (or the first half of a double-click) must not freeze
    // the current, possibly screen-clamped, size as the student's chosen size.
    const changed = resize.last.width !== resize.start.width || resize.last.height !== resize.start.height;
    if (commit && changed) {
      savePanelSize({
        width: resize.edges.some((edge) => edge === "left" || edge === "right")
          ? resize.last.width
          : panelSize?.width ?? DEFAULT_PANEL_SIZE.width,
        height: resize.edges.some((edge) => edge === "top" || edge === "bottom")
          ? resize.last.height
          : panelSize?.height ?? DEFAULT_PANEL_SIZE.height,
      });
    }
  }

  function onResizeKey(event: KeyboardEvent<HTMLElement>, edge: PanelEdge, frame: PanelFrame, minimum: PanelSize) {
    const next = keyboardResize(frame, edge, event.key, event.shiftKey, viewport, minimum);
    if (!next) return;
    event.preventDefault();
    savePanelSize({ width: next.width, height: next.height });
  }

  function hideUntilReload() {
    writeSession(HIDDEN_KEY, "1");
    setHiddenForNow(true);
  }

  function showAgain() {
    writeSession(HIDDEN_KEY, null);
    setHiddenForNow(false);
  }

  function markSlow() {
    writeSession(SLOW_KEY, "1");
    setFellBack(true);
  }

  const basePx = positionToPixels(position, viewport, size);
  const px = dragPx ?? basePx;

  // Random wandering: offsets from the resting spot that keep it on screen.
  useCompanionWander({
    ref: wanderRef,
    enabled: showDock && !hiddenForNow && prefs.ambientMotion && !dragPx && !resetMotion,
    paused: driftPaused || open || Boolean(pipWindow),
    speed: prefs.driftSpeed ?? DEFAULT_DRIFT_SPEED,
    bounds: {
      minX: DOCK_MARGIN - basePx.left,
      maxX: viewport.width - size - DOCK_MARGIN - basePx.left,
      minY: DOCK_MARGIN - basePx.top,
      maxY: viewport.height - size - DOCK_MARGIN - basePx.top,
    },
    resetKey: [Math.round(basePx.left), Math.round(basePx.top), viewport.width, viewport.height, size].join("|"),
  });

  // The viewport at the moment of the gesture. The `viewport` state can be stale
  // (a mobile URL bar or a zoom change does not always fire resize in time).
  function liveViewport(): Viewport {
    return { width: window.innerWidth, height: window.innerHeight };
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    pauseDriftForCooldown();
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = event.currentTarget.getBoundingClientRect();
    const visualPosition = { left: rect.left, top: rect.top };
    // dragPx stays null until the pointer has travelled past the threshold (see
    // onPointerMove). Setting it here, as this used to, made every plain click
    // swap the dock from its on-screen spot to its resting spot (basePx) on
    // release, so a mascot that had wandered away jumped back to the corner.
    dragRef.current = { id: event.pointerId, startX: event.clientX, startY: event.clientY, ...visualPosition, moved: false, last: visualPosition };
  }

  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    // A small threshold keeps an ordinary click from nudging the mascot.
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved) {
      // The drag begins: drop every wander animation synchronously, in this very
      // event, so no leftover offset can sit under the left/top set below.
      cancelAllAnimations(wanderRef.current);
    }
    drag.moved = true;
    pauseDriftForCooldown();
    drag.last = clampPixels(drag.left + dx, drag.top + dy, liveViewport(), size);
    setDragPx(drag.last);
  }

  // Ends whatever drag is open. The last valid drag position is always kept, and
  // dragRef, dragPx and the drift cooldown are always cleared, whatever ended the
  // gesture: a release, a cancel, a lost capture, a blur or a hidden tab. A drag
  // left open would block the drift cooldown for the rest of the page view.
  function finishDrag() {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    pauseDriftForCooldown();
    if (!drag.moved) return;
    // The browser still fires a click after a drag; ignore it.
    suppressClickUntil.current = performance.now() + 300;
    const view = liveViewport();
    const last = clampPixels(drag.last.left, drag.last.top, view, size);
    savePosition(pixelsToPosition(last.left, last.top, view, size));
    if (open) setOpenAnchor({ left: last.left, top: last.top });
    resetDockMotion();
    setDragPx(null);
  }
  const finishDragRef = useRef(finishDrag);
  finishDragRef.current = finishDrag;

  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    finishDrag();
  }

  useEffect(() => {
    const finish = () => finishDragRef.current();
    const onVisibility = () => { if (document.visibilityState === "hidden") finish(); };
    window.addEventListener("blur", finish);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", finish);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Visibility watchdog. The dock must be where the state says it is. If a stray
  // animation or transform has put it elsewhere (or collapsed it), cancel the
  // animations and force the transform off. It only runs where the Web
  // Animations API exists, and never while a wander leg legitimately offsets
  // the dock.
  function verifyDock(intended: { left: number; top: number }) {
    const el = wanderRef.current;
    if (!el || typeof el.getAnimations !== "function" || sheetOpenRef.current) return;
    if (getComputedStyle(el).display === "none") return;
    const rect = el.getBoundingClientRect();
    const off = Math.abs(rect.left - intended.left) > 4 || Math.abs(rect.top - intended.top) > 4;
    const collapsed = rect.width === 0 || rect.height === 0;
    if (!off && !collapsed) return;
    const cancelled = cancelAllAnimations(el);
    el.style.transform = "none";
    if (process.env.NODE_ENV !== "production") {
      console.warn("[neutrino] dock watchdog: rect disagreed with the intended position", { rect: rect.toJSON?.() ?? rect, intended, cancelled });
    }
  }
  const verifyDockRef = useRef(verifyDock);
  verifyDockRef.current = verifyDock;

  // During a drag: after every committed move, the dock must be under the pointer.
  useEffect(() => {
    if (dragPx) verifyDockRef.current(dragPx);
    else wanderRef.current?.style.removeProperty("transform");
  }, [dragPx]);

  // After a resize or a tab coming back to the front, a dock that is not
  // wandering must sit at its resting spot.
  useEffect(() => {
    const check = () => {
      const el = wanderRef.current;
      if (!el || dragRef.current || typeof el.getAnimations !== "function") return;
      if (el.getAnimations().length === 0) verifyDockRef.current(positionToPixels(positionRef.current, liveViewport(), sizeRef.current));
    };
    const onVisibility = () => { if (document.visibilityState === "visible") check(); };
    window.addEventListener("resize", check);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("resize", check);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    pauseDriftForCooldown();
    const step = event.shiftKey ? 64 : 16;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = delta[event.key];
    if (!move) return;
    event.preventDefault();
    const rect = dockRef.current?.getBoundingClientRect();
    const currentX = rect && (rect.width > 0 || rect.height > 0) ? rect.left : basePx.left;
    const currentY = rect && (rect.width > 0 || rect.height > 0) ? rect.top : basePx.top;
    const view = liveViewport();
    const next = clampPixels(currentX + move[0], currentY + move[1], view, size);
    savePosition(pixelsToPosition(next.left, next.top, view, size));
    if (open) setOpenAnchor(next);
    resetDockMotion();
  }

  function onClick() {
    if (performance.now() < suppressClickUntil.current) return;
    if (introVisible) {
      setIntroVisible(false);
      try { window.localStorage.setItem(INTRO_KEY, "1"); } catch { /* Dismissed for this visit. */ }
    }
    pauseDriftForCooldown();
    if (open) closePanel();
    else {
      const rect = dockRef.current?.getBoundingClientRect();
      if (rect && (rect.width > 0 || rect.height > 0)) {
        setOpenAnchor({ left: rect.left, top: rect.top });
      }
      setOpen(true);
    }
  }

  async function openFloating() {
    const api = window as CompanionWindow;
    if (!api.documentPictureInPicture?.requestWindow) {
      setFloatingUnsupported(true);
      return;
    }
    setFloatingUnsupported(false);
    try {
      const companionWindow = await api.documentPictureInPicture.requestWindow({ width: 380, height: 680 });
      companionWindow.document.title = prefs.name;
      copyStyles(document, companionWindow.document);
      const root = companionWindow.document.createElement("div");
      root.id = "neutrino-root";
      root.className = "min-h-screen bg-background text-foreground";
      companionWindow.document.body.replaceChildren(root);
      setPipRoot(root);
      setPipWindow(companionWindow);
      setWindowState("normal");
      setOpen(false);
    } catch {
      setFloatingUnsupported(true);
    }
  }

  const panelAnchor = dragPx ?? openAnchor ?? px;
  const placement = open
    ? placePanel({ ...panelAnchor, size }, viewport, panelSize ?? {}, minimum)
    : null;
  const sheetOpen = placement?.mode === "sheet";
  sheetOpenRef.current = sheetOpen;
  const pixel = prefs.style === "pixel";
  const gameboy = prefs.style === "gameboy";
  // The window state only exists where the controls do, so switching style can
  // never strand a rolled-up panel (gameboy has no Minimise to roll one up).
  const win: NtWindowState =
    pixel ? windowState : gameboy && windowState !== "minimised" ? windowState : "normal";
  // The mascot's extras (speech bubble, its close key, the hide key).
  const dockSkin = pixel ? "nt-dock-pixel " : gameboy ? "nt-gameboy nt-dock-gameboy " : "";
  const normalFrame: PanelFrame | null = placement?.mode === "floating" ? (liveFrame ?? placement) : null;
  const frame: PanelFrame | null =
    normalFrame && placement?.mode === "floating" ? windowFrame(normalFrame, win, placement.freeVertical, viewport) : normalFrame;
  const sheetMaximumHeight = Math.max(0, viewport.height - PANEL_MARGIN - SHEET_INSET);
  const sheetMaximumWidth = Math.max(0, viewport.width - SHEET_INSET * 2);
  const sheetMinimum: PanelSize = {
    width: Math.min(minimum.width, sheetMaximumWidth),
    height: Math.min(minimum.height, sheetMaximumHeight),
  };
  const sheetWidth = Math.max(sheetMinimum.width, Math.min(panelSize?.width ?? sheetMaximumWidth, sheetMaximumWidth));
  const sheetHeight = Math.max(sheetMinimum.height, Math.min(panelSize?.height ?? DEFAULT_SHEET_HEIGHT, sheetMaximumHeight));
  const defaultSheetFrame: PanelFrame | null = placement?.mode === "sheet"
    ? {
        left: (viewport.width - sheetWidth) / 2,
        top: viewport.height - SHEET_INSET - sheetHeight,
        width: sheetWidth,
        height: sheetHeight,
      }
    : null;
  const sheetFrame = placement?.mode === "sheet" ? liveFrame ?? defaultSheetFrame : null;
  const frameForResize = normalFrame ?? sheetFrame;

  // Punctuation beside the mascot (not in the smooth style). Decorative: the
  // panel's status text stays authoritative.
  const glyph: GlyphKind | null =
    prefs.style === "smooth" || !open ? null
    : busy ? "dots"
    : activity.error ? "alert"
    : activity.tab === "ask" && mode === "ai" && aiEnabled && signedIn ? "question"
    : null;

  return (
    <>
      {showDock && !hiddenForNow && placement ? (
        <section
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={prefs.name}
          tabIndex={-1}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              closePanel();
            }
          }}
          className={
            placement.mode === "sheet"
              ? win === "maximised" ? "fixed inset-2 z-50 focus:outline-none"
              : win === "minimised" ? "fixed inset-x-2 bottom-2 z-50 focus:outline-none"
              : "fixed z-50 focus:outline-none"
              : placement.overlapsMascot ? "fixed z-[51] focus:outline-none"
              : "fixed z-50 focus:outline-none"
          }
          style={
            frame ? { left: frame.left, top: frame.top, width: frame.width, height: frame.height }
            : placement.mode === "sheet" && win === "normal" && sheetFrame
              ? { left: sheetFrame.left, top: sheetFrame.top, width: sheetFrame.width, height: sheetFrame.height }
            : placement.mode === "sheet" && win === "minimised" ? { height: MINIMISED_PANEL_HEIGHT }
            : undefined
          }
        >
          <div data-window={pixel || gameboy ? win : undefined} className={`${pixel ? "nt-shell nt-unfold " : gameboy ? "nt-gameboy-shell " : ""}h-full overflow-hidden rounded-xl border border-border bg-background shadow-2xl`}>
            <CompanionPanel
              name={prefs.name}
              signedIn={signedIn}
              aiEnabled={aiEnabled}
              aiAcknowledged={prefs.aiAcknowledged}
              aiBannerDismissed={prefs.aiBannerDismissed}
              faqBannerDismissed={prefs.faqBannerDismissed}
              onDismissAiBanner={() => void updatePrefs({ aiBannerDismissed: true })}
              onDismissFaqBanner={() => void updatePrefs({ faqBannerDismissed: true })}
              mode={mode}
              setMode={setMode}
              onRequestAi={requestAi}
              aiNoticeOpen={aiNoticeOpen}
              onCloseAiNotice={() => setAiNoticeOpen(false)}
              onAcknowledgeAi={acknowledgeAi}
              close={closePanel}
              onNavigate={closePanel}
              embedded
              messages={messages}
              setMessages={setMessages}
              chatId={chatId}
              setChatId={setChatId}
              chatStyle={prefs.style}
              onActivity={setActivity}
              busy={busy}
              setBusy={setBusy}
              mascot={mood}
              openFloating={openFloating}
              floatingUnsupported={floatingUnsupported}
              onResetPosition={resetPosition}
              onResetPanelSize={placement.mode === "floating" ? () => savePanelSize(null) : undefined}
              onResetAll={resetAllLayout}
              onHideUntilReload={() => { closePanel(); hideUntilReload(); }}
              windowState={win}
              onMinimise={() => setWindowState("minimised")}
              onMaximise={() => setWindowState("maximised")}
              onRestore={() => setWindowState("normal")}
            />
          </div>

          {frameForResize && win === "normal" ? (
            <ResizeHandles
              frame={frameForResize}
              freeHorizontal={placement.mode === "floating" ? placement.freeHorizontal : "left"}
              freeVertical={placement.mode === "floating" ? placement.freeVertical : "top"}
              viewport={viewport}
              pixel={pixel}
              gameboy={gameboy}
              sheet={placement.mode === "sheet"}
              minimum={placement.mode === "sheet" ? sheetMinimum : minimum}
              labels={{ width: t("resize.width"), height: t("resize.height"), corner: t("resize.corner"), hint: t("resize.hint") }}
              onDown={onResizeDown}
              onMove={onResizeMove}
              onUp={onResizeUp}
              onKey={onResizeKey}
              onReset={() => savePanelSize(null)}
            />
          ) : null}
        </section>
      ) : null}
      {pipWindow && pipRoot
        ? createPortal(
            <CompanionPanel
              name={prefs.name}
              signedIn={signedIn}
              aiEnabled={aiEnabled}
              aiAcknowledged={prefs.aiAcknowledged}
              aiBannerDismissed={prefs.aiBannerDismissed}
              faqBannerDismissed={prefs.faqBannerDismissed}
              onDismissAiBanner={() => void updatePrefs({ aiBannerDismissed: true })}
              onDismissFaqBanner={() => void updatePrefs({ faqBannerDismissed: true })}
              mode={mode}
              setMode={setMode}
              onRequestAi={requestAi}
              aiNoticeOpen={aiNoticeOpen}
              onCloseAiNotice={() => setAiNoticeOpen(false)}
              onAcknowledgeAi={acknowledgeAi}
              close={() => pipWindow.close()}
              messages={messages}
              setMessages={setMessages}
              chatId={chatId}
              setChatId={setChatId}
              chatStyle={prefs.style}
              onActivity={setActivity}
              busy={busy}
              setBusy={setBusy}
              mascot={mood}
            />,
            pipRoot,
          )
        : null}

      {showDock && !hiddenForNow ? (
        <CompanionTrail
          targetRef={dockRef}
          enabled={prefs.ambientMotion}
          active={!open && !pipWindow && (!driftPaused || Boolean(dragPx))}
        />
      ) : null}

      {showDock && !hiddenForNow ? (
        <div
          ref={wanderRef}
          role="region"
          aria-label={prefs.name}
          className="neutrino-dock group fixed z-50"
          data-dragging={dragPx ? "true" : "false"}
          data-ambient={prefs.ambientMotion ? "true" : "false"}
          data-paused={driftPaused ? "true" : "false"}
          data-open={open ? "true" : "false"}
          data-motion-reset={resetMotion ? "true" : "false"}
          hidden={sheetOpen || win === "maximised"}
          style={{ left: px.left, top: px.top, width: size, height: size }}
        >
          {introVisible && !open ? (
            <div className={`absolute top-1/2 z-10 -translate-y-1/2 ${introSide === "left" ? "right-full mr-3" : "left-full ml-3"}`}>
              <button type="button" onClick={onClick} className={`${dockSkin}whitespace-nowrap rounded-full border border-border bg-background px-3 py-2 text-xs font-medium text-foreground shadow-lg`}>
                {t("introPrompt")}
              </button>
              <button
                type="button"
                onClick={() => { setIntroVisible(false); try { window.localStorage.setItem(INTRO_KEY, "1"); } catch { /* Dismissed for this visit. */ } }}
                aria-label={t("dismissIntro")}
                className={`${dockSkin}neutrino-focus absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-background text-foreground shadow`}
              >
                <NtIcon name="close" className="h-3 w-3" />
              </button>
            </div>
          ) : null}
          <button
            ref={dockRef}
            type="button"
            aria-expanded={open}
            aria-haspopup="dialog"
            aria-controls={open ? panelId : undefined}
            aria-describedby={helpId}
            aria-label={`${prefs.name}: ${open ? t("closeInPage") : t("openInPage")}`}
            onClick={onClick}
            onKeyDown={onKeyDown}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onLostPointerCapture={endDrag}
            onFocus={pauseDriftForCooldown}
            onBlur={pauseDriftForCooldown}
            className="neutrino-plate neutrino-focus block h-full w-full cursor-grab touch-none rounded-full shadow-xl active:cursor-grabbing"
          >
            <ManifoldMascot
              size={size}
              mood={mood}
              rotation={use3d ? "3d" : "flat"}
              monitor={prefs.rotation === "auto" && use3d}
              onSlow={markSlow}
            />
          </button>
          <NeutrinoLoadRing pixel={prefs.style !== "smooth"} phase={pageLoad.phase} progress={pageLoad.progress} size={size} />
          {glyph ? <NeutrinoGlyph kind={glyph} className={gameboy ? "nt-gameboy nt-glyph-gameboy" : undefined} /> : null}
          <span id={helpId} className="sr-only">{t("dragHelp")}</span>
          <button
            type="button"
            onClick={hideUntilReload}
            aria-label={t("hideNow")}
            title={t("hideNow")}
            className={`${dockSkin}neutrino-focus pointer-events-none absolute -right-3 -top-3 flex h-6 w-6 [@media(pointer:coarse)]:pointer-events-auto [@media(pointer:coarse)]:opacity-100 items-center justify-center rounded-full border border-border bg-background text-foreground opacity-0 shadow transition-opacity before:absolute before:-right-2.5 before:-top-2.5 before:bottom-0 before:left-0 before:content-[''] focus-visible:pointer-events-auto focus-visible:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100`}
          >
            <NtIcon name="close" className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      {mounted && prefs.enabled && hiddenForNow ? (
        <button
          type="button"
          onClick={showAgain}
          aria-label={t("showAgain")}
          title={t("showAgain")}
          className="neutrino-focus fixed bottom-4 right-4 z-50 flex h-11 w-11 items-center justify-center overflow-hidden rounded-full shadow-lg"
        >
          <ManifoldMascot size={44} lite />
        </button>
      ) : null}
    </>
  );
}

// Floating panels expose the two edges facing away from the mascot and their
// corner. Mobile sheets expose both sides, the top edge, and one diagonal
// corner. Edge handles are keyboard-operable separators.
function ResizeHandles({
  frame,
  freeHorizontal,
  freeVertical,
  viewport,
  pixel,
  gameboy,
  sheet,
  minimum,
  labels,
  onDown,
  onMove,
  onUp,
  onKey,
  onReset,
}: {
  frame: PanelFrame;
  freeHorizontal: "left" | "right";
  freeVertical: "top" | "bottom";
  viewport: Viewport;
  pixel: boolean;
  gameboy: boolean;
  sheet: boolean;
  minimum: PanelSize;
  labels: { width: string; height: string; corner: string; hint: string };
  onDown: (event: PointerEvent<HTMLElement>, edges: PanelEdge[], frame: PanelFrame, minimum: PanelSize, sheet: boolean) => void;
  onMove: (event: PointerEvent<HTMLElement>) => void;
  onUp: (event: PointerEvent<HTMLElement>, commit: boolean) => void;
  onKey: (event: KeyboardEvent<HTMLElement>, edge: PanelEdge, frame: PanelFrame, minimum: PanelSize) => void;
  onReset: () => void;
}) {
  const side = freeHorizontal === "left" ? "-left-3" : "-right-3";
  const end = freeVertical === "top" ? "-top-3" : "-bottom-3";
  // Top-left and bottom-right corners drag along the "\\" diagonal, the others along "/".
  const backslash = (freeHorizontal === "left") === (freeVertical === "top");
  const cornerCursor = backslash ? "cursor-nwse-resize" : "cursor-nesw-resize";
  const shared = `absolute z-10 touch-none rounded-full ${gameboy ? "nt-gameboy nt-resize-gameboy" : "hover:bg-foreground/10 focus-visible:bg-foreground/15"} focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring`;
  const bind = (edges: PanelEdge[]) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => onDown(event, edges, frame, minimum, sheet),
    onPointerMove: onMove,
    onPointerUp: (event: PointerEvent<HTMLElement>) => onUp(event, true),
    onPointerCancel: (event: PointerEvent<HTMLElement>) => onUp(event, false),
    onDoubleClick: onReset,
    title: labels.hint,
  });
  if (sheet) {
    return (
      <>
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label={labels.width}
          aria-valuemin={minimum.width}
          aria-valuemax={Math.max(minimum.width, viewport.width - SHEET_INSET * 2)}
          aria-valuenow={Math.round(frame.width)}
          onKeyDown={(event) => onKey(event, "left", frame, minimum)}
          {...bind(["left"])}
          className={`${shared} -left-5 top-1/2 h-11 w-10 -translate-y-1/2 cursor-ew-resize before:absolute before:left-1/2 before:top-1/2 before:h-10 before:w-1 before:-translate-x-1/2 before:-translate-y-1/2 before:rounded-full before:bg-border-strong before:content-['']`}
        />
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="vertical"
          aria-label={labels.width}
          aria-valuemin={minimum.width}
          aria-valuemax={Math.max(minimum.width, viewport.width - SHEET_INSET * 2)}
          aria-valuenow={Math.round(frame.width)}
          onKeyDown={(event) => onKey(event, "right", frame, minimum)}
          {...bind(["right"])}
          className={`${shared} -right-5 top-1/2 h-11 w-10 -translate-y-1/2 cursor-ew-resize before:absolute before:left-1/2 before:top-1/2 before:h-10 before:w-1 before:-translate-x-1/2 before:-translate-y-1/2 before:rounded-full before:bg-border-strong before:content-['']`}
        />
        <div
          role="separator"
          tabIndex={0}
          aria-orientation="horizontal"
          aria-label={labels.height}
          aria-valuemin={minimum.height}
          aria-valuemax={Math.max(minimum.height, viewport.height - PANEL_MARGIN - SHEET_INSET)}
          aria-valuenow={Math.round(frame.height)}
          onKeyDown={(event) => onKey(event, "top", frame, minimum)}
          {...bind(["top"])}
          className={`${shared} -top-5 left-1/2 h-10 w-16 -translate-x-1/2 cursor-ns-resize before:absolute before:left-1/2 before:top-1/2 before:h-1 before:w-10 before:-translate-x-1/2 before:-translate-y-1/2 before:rounded-full before:bg-border-strong before:content-['']`}
        />
        <div
          aria-hidden="true"
          data-resize-corner="true"
          {...bind(["left", "top"])}
          className={`${shared} -left-5 -top-5 flex h-11 w-11 items-center justify-center text-muted-foreground cursor-nwse-resize`}
        >
          <NtIcon name="grip" style={pixel ? "pixel" : "smooth"} className="h-5 w-5" />
        </div>
      </>
    );
  }
  return (
    <>
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label={labels.width}
        aria-valuemin={minimum.width}
        aria-valuemax={Math.max(MIN_PANEL_SIZE.width, viewport.width - 32)}
        aria-valuenow={Math.round(frame.width)}
        onKeyDown={(event) => onKey(event, freeHorizontal, frame, minimum)}
        {...bind([freeHorizontal])}
        className={`${shared} ${side} inset-y-6 w-3 cursor-ew-resize`}
      />
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="horizontal"
        aria-label={labels.height}
        aria-valuemin={minimum.height}
        aria-valuemax={Math.max(MIN_PANEL_SIZE.height, viewport.height - 32)}
        aria-valuenow={Math.round(frame.height)}
        onKeyDown={(event) => onKey(event, freeVertical, frame, minimum)}
        {...bind([freeVertical])}
        className={`${shared} ${end} inset-x-6 h-3 cursor-ns-resize`}
      />
      <div
        aria-hidden="true"
        {...bind([freeHorizontal, freeVertical])}
        className={`${shared} ${side} ${end} flex h-6 w-6 items-center justify-center text-muted-foreground ${cornerCursor}`}
      >
        <span className={pixel ? "" : `inline-flex ${backslash ? "rotate-45" : "-rotate-45"}`}><NtIcon name="grip" style={pixel ? "pixel" : "smooth"} className="h-4 w-4" /></span>
      </div>
    </>
  );
}
