"use client";

import { lazy, Suspense, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/routing";
import { StudyTimer } from "@/components/study/study-timer";
import { ManifoldMascot, type MascotMood } from "@/components/study/manifold-mascot";
import { NtIcon, NtStyleProvider } from "@/components/study/nt-icon";
import { NtWindowControls, type NtWindowState } from "@/components/study/neutrino-window-controls";
import { CompanionPreferences } from "@/components/study/companion-preferences";
import { NeutrinoSiteSettings } from "@/components/study/neutrino-site-settings";
import { FaqMessages } from "@/components/study/faq-messages";
import { NeutrinoFaq } from "@/components/study/neutrino-faq";
import { NeutrinoChatList } from "@/components/study/neutrino-chat-list";
import { ChatMeter } from "@/components/study/chat-meter";
import { Copy, Square, X } from "lucide-react";
import { useChatList } from "@/components/study/use-chat-list";
import { useOwnKey } from "@/components/study/use-own-key";
import {
  COMPANION_DAILY_LIMIT,
  COMPANION_MAX_CHATS,
  COMPANION_MAX_CHAT_MESSAGES,
  COMPANION_MAX_HISTORY,
  COMPANION_MAX_MESSAGE_CHARS,
  COMPANION_PERSONAL_DAILY_LIMIT,
  type CompanionStyle,
} from "@/lib/companion-settings";

import { pageRefFromPath } from "@/lib/companion-prompt";

export type Message = { role: "user" | "model"; text: string };
export type AnswerMode = "faq" | "ai";
export type ChatError = "chat_limit" | "chat_full" | "chat_conflict" | "chat_not_found" | "personal_limit" | "ai_disabled" | "acknowledgement_required" | "cherenkov_limit" | "provider_quota" | "provider_unavailable" | "configuration" | "personal_key" | "personal_quota" | "personal_unavailable" | "unauthenticated" | "unavailable" | "unknown";

// Markdown and KaTeX load only when a chat message is shown, so neither the
// renderer nor katex.css is part of the page's own bundle.
const NeutrinoMarkdown = lazy(() => import("@/components/study/neutrino-markdown"));

function ChatText({ text }: { text: string }) {
  return (
    <Suspense fallback={<p className="whitespace-pre-wrap">{text}</p>}>
      <NeutrinoMarkdown text={text} />
    </Suspense>
  );
}

export function CompanionPanel({
  name,
  signedIn,
  aiEnabled,
  aiAcknowledged,
  aiBannerDismissed = false,
  faqBannerDismissed = false,
  onDismissAiBanner,
  onDismissFaqBanner,
  mode,
  setMode,
  onRequestAi,
  aiNoticeOpen,
  onCloseAiNotice,
  onAcknowledgeAi,
  close,
  onNavigate,
  embedded = false,
  messages,
  setMessages,
  chatId,
  setChatId,
  chatStyle,
  onActivity,
  busy,
  setBusy,
  mascot,
  openFloating,
  floatingUnsupported = false,
  onResetPosition,
  onResetPanelSize,
  onResetAll,
  onHideUntilReload,
  windowState,
  onMinimise,
  onMaximise,
  onRestore,
}: {
  name: string;
  signedIn: boolean;
  aiEnabled: boolean;
  aiAcknowledged: boolean;
  aiBannerDismissed?: boolean;
  faqBannerDismissed?: boolean;
  onDismissAiBanner?: () => void;
  onDismissFaqBanner?: () => void;
  mode: AnswerMode;
  setMode: (mode: AnswerMode) => void;
  onRequestAi: () => void;
  aiNoticeOpen: boolean;
  onCloseAiNotice: () => void;
  onAcknowledgeAi: () => Promise<void>;
  close: () => void;
  onNavigate?: () => void;
  embedded?: boolean;
  messages: Message[];
  setMessages: Dispatch<SetStateAction<Message[]>>;
  chatId: string | null;
  setChatId: Dispatch<SetStateAction<string | null>>;
  chatStyle: CompanionStyle;
  /** Tells the mascot what the panel is doing, so it can show a glyph. */
  onActivity?: (activity: { tab: "ask" | "timer" | "settings"; error: boolean }) => void;
  busy: boolean;
  setBusy: Dispatch<SetStateAction<boolean>>;
  mascot: MascotMood;
  openFloating?: () => void;
  floatingUnsupported?: boolean;
  onResetPosition?: () => void;
  onResetPanelSize?: () => void;
  onResetAll?: () => void;
  onHideUntilReload?: () => void;
  /** Pixel style only: the window state and its handlers. Left out in the Picture-in-Picture window, which has its own OS frame. */
  windowState?: NtWindowState;
  onMinimise?: () => void;
  onMaximise?: () => void;
  onRestore?: () => void;
}) {
  const t = useTranslations("companion");
  const [tab, setTab] = useState<"ask" | "timer" | "settings">("ask");
  const pixel = chatStyle === "pixel";
  const gameboy = chatStyle === "gameboy";
  // Styles that draw their own window: window keys, double-click to maximise,
  // a live status line and the console-shaped timer.
  const windowed = pixel || gameboy;
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<ChatError | null>(null);
  const [keyDraft, setKeyDraft] = useState("");
  const [keyConsent, setKeyConsent] = useState(false);
  const [noticeChecked, setNoticeChecked] = useState(false);
  const [truncated, setTruncated] = useState(false);
  const [chatListOpen, setChatListOpen] = useState(false);
  // How many messages the open chat holds on the server (the thread on screen
  // can hold unsaved turns from a failed request).
  const [savedCount, setSavedCount] = useState(0);
  const { key: ownKey, setKey: setOwnKey, clear: clearOwnKey } = useOwnKey();
  const pathname = usePathname();
  const scrollRef = useRef<HTMLDivElement>(null);
  const chatList = useChatList(signedIn && aiEnabled && mode === "ai");
  const listUsage = chatList.state.status === "ready" ? chatList.state.usage : null;
  const hasError = error !== null;
  useEffect(() => {
    onActivity?.({ tab, error: hasError });
  }, [tab, hasError, onActivity]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  const chatsAtMax = (listUsage?.chats ?? 0) >= COMPANION_MAX_CHATS;
  const chatFull = chatId !== null && savedCount + 2 > COMPANION_MAX_CHAT_MESSAGES;
  const newChatBlocked = chatId === null && chatsAtMax;
  const composerBlocked = chatFull || newChatBlocked;
  const limitValues = { max: COMPANION_MAX_CHAT_MESSAGES, maxChats: COMPANION_MAX_CHATS, maxMessages: COMPANION_MAX_CHAT_MESSAGES, limit: COMPANION_DAILY_LIMIT, personalLimit: COMPANION_PERSONAL_DAILY_LIMIT };

  function newChat() {
    setMessages([]);
    setChatId(null);
    setSavedCount(0);
    setTruncated(false);
    setError(null);
    setChatListOpen(false);
  }

  async function openChat(id: string) {
    setError(null);
    try {
      const response = await fetch(`/api/companion/chats/${id}`, { cache: "no-store" });
      const data: { messages?: unknown } = await response.json().catch(() => ({}));
      if (!response.ok || !Array.isArray(data.messages)) throw new Error("open failed");
      const loaded = data.messages.filter(
        (m): m is Message => typeof m === "object" && m !== null && ((m as Message).role === "user" || (m as Message).role === "model") && typeof (m as Message).text === "string",
      );
      setMessages(loaded);
      setChatId(id);
      setSavedCount(loaded.length);
      setTruncated(false);
      setChatListOpen(false);
    } catch {
      setError("chat_not_found");
    }
  }

  async function deleteChat(id: string) {
    try {
      await fetch(`/api/companion/chats/${id}`, { method: "DELETE" });
    } finally {
      if (id === chatId) newChat();
      await chatList.refresh();
    }
  }

  async function send(options: { retry?: boolean; text?: string; key?: string } = {}) {
    const retry = options.retry === true;
    const latest = messages[messages.length - 1];
    const text = retry ? (latest?.role === "user" ? latest.text : "") : (options.text ?? draft).trim();
    if (!text || busy || !signedIn || !aiEnabled || composerBlocked) return;
    const all: Message[] = retry ? messages : [...messages, { role: "user", text }];
    if (!retry) {
      setMessages(all);
      setDraft("");
    }
    setBusy(true);
    setError(null);
    setTruncated(false);
    const key = options.key ?? ownKey;
    const page = pageRefFromPath(pathname);
    try {
      const response = await fetch("/api/companion/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          messages: all.slice(-COMPANION_MAX_HISTORY),
          ...(chatId ? { chatId } : {}),
          ...(page ? { page } : {}),
          ...(key ? { personalKey: key, personalKeyConsent: true } : {}),
        }),
      });
      const data: { reply?: unknown; error?: unknown; chatId?: unknown; truncated?: unknown } = await response.json().catch(() => ({}));
      if (!response.ok) {
        const code = isChatError(data.error) ? data.error : "unknown";
        setError(code);
        // A rejected personal key is cleared, so it is not sent again.
        if (code === "personal_key") clearOwnKey();
        if (code === "chat_full") setSavedCount(COMPANION_MAX_CHAT_MESSAGES);
        if (code === "chat_limit") void chatList.refresh();
        if (code === "chat_conflict" && chatId) void openChat(chatId);
        if (code === "chat_not_found") { setChatId(null); setSavedCount(0); }
        return;
      }
      if (typeof data.reply !== "string") {
        setError("unknown");
        return;
      }
      setMessages([...all, { role: "model", text: data.reply }]);
      setSavedCount((count) => (chatId ? count : 0) + 2);
      if (typeof data.chatId === "string") setChatId(data.chatId);
      setTruncated(data.truncated === true);
      void chatList.refresh();
    } catch {
      setError("unavailable");
    } finally {
      setBusy(false);
    }
  }

  function saveKeyAndRetry() {
    if (!keyConsent || !keyDraft.trim()) return;
    const key = keyDraft.trim();
    setOwnKey(key);
    setKeyDraft("");
    setKeyConsent(false);
    void send({ retry: true, key });
  }

  const statusText = tab !== "ask" ? t("subtitle") : windowed ? (mode === "ai" && aiEnabled ? t("statusAi") : t("statusFaq")) : mode === "ai" && aiEnabled ? t("subtitleAi") : t("subtitleFaq");
  // The window controls exist in the pixel and gameboy styles, and only where the
  // panel is a window of ours (not the Picture-in-Picture window, which has an OS
  // frame). The gameboy style offers no Minimise: Float takes its place.
  const captions = windowed && windowState !== undefined && onMinimise !== undefined;
  // In the gameboy style, a Float key that cannot work is not shown.
  const showFloat = openFloating !== undefined && (!gameboy || (typeof window !== "undefined" && "documentPictureInPicture" in window));
  const canTryPersonalKey = !ownKey && (error === "provider_quota" || error === "provider_unavailable" || error === "configuration" || error === "cherenkov_limit");

  const tabs = (
      <nav aria-label={t("tools")} className="nt-tabs grid shrink-0 grid-cols-3 gap-1 border-b border-border p-2">
        <button type="button" onClick={() => setTab("ask")} aria-pressed={tab === "ask"} className={tabClass(tab === "ask")}>
          <NtIcon name="ask" className="h-4 w-4" /> {t("askTab")}
        </button>
        <button type="button" onClick={() => setTab("timer")} aria-pressed={tab === "timer"} className={tabClass(tab === "timer")}>
          <NtIcon name="book" className="h-4 w-4" /> {t("timerTab")}
        </button>
        <button type="button" onClick={() => setTab("settings")} aria-pressed={tab === "settings"} className={tabClass(tab === "settings")}>
          <NtIcon name="settings" className="h-4 w-4" /> {t("settingsTab")}
        </button>
      </nav>
  );

  return (
    // The outer box is the size container the compact tiers in globals.css
    // query. It never scrolls itself, so the AI notice can overlay it; the inner
    // .nt-panel scrolls as a last resort when even the tight tier cannot fit.
    <NtStyleProvider value={chatStyle}>
    <div className={`nt-container relative ${embedded ? "h-full" : "h-screen"}`}>
    <div data-style={chatStyle} data-window={captions ? windowState : undefined} className={`nt-panel ${pixel ? "nt-pixel" : ""}${gameboy ? "nt-gameboy" : ""} flex h-full flex-col overflow-hidden bg-background text-foreground`}>
      <header
        // A double-click on the title bar maximises, or restores, like a desktop window.
        onDoubleClick={captions ? (event) => {
          if ((event.target as HTMLElement).closest("button")) return;
          if (windowState === "normal") onMaximise?.();
          else onRestore?.();
        } : undefined}
        className="nt-header flex shrink-0 items-center justify-between border-b border-border px-4 py-3"
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="nt-avatar nt-frame flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full">
            <ManifoldMascot size={captions ? 28 : 36} mood={mascot} lite />
          </span>
          <div className="nt-title min-w-0">
            <p className="nt-font truncate text-sm font-semibold">{name}</p>
            <p role={windowed ? "status" : undefined} title={statusText} className="nt-font nt-status text-xs text-muted-foreground">
              {statusText}
            </p>
          </div>
        </div>
        <div className="nt-header-actions flex items-center gap-1">
          {showFloat ? (
            <button type="button" onClick={openFloating} className="nt-tool inline-flex h-11 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={t("openFloating")} title={t("openFloating")}>
              <NtIcon name="external" className="h-4 w-4" />
              <span className="hidden min-[360px]:inline">{t("floatingShort")}</span>
            </button>
          ) : null}
          {captions ? (
            <NtWindowControls
              state={windowState}
              onMinimise={gameboy ? undefined : () => onMinimise?.()}
              glyphs={gameboy ? { maximise: <Square aria-hidden className="h-4 w-4" />, restore: <Copy aria-hidden className="h-4 w-4" />, close: <X aria-hidden className="h-4 w-4" /> } : undefined}
              onMaximise={() => onMaximise?.()}
              onRestore={() => onRestore?.()}
              onClose={close}
              labels={{ group: t("window.group"), minimise: t("window.minimise"), maximise: t("window.maximise"), restore: t("window.restore"), close: t("close") }}
            />
          ) : (
            <button type="button" onClick={close} className="inline-flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted" aria-label={t("close")}>
              <NtIcon name="close" className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Everything under the title bar scrolls as one when even the tight tier
          cannot fit, so the title bar (and the window controls in it) never
          scroll out of reach. */}
      {/* The gameboy screen sits in a dark bezel. For the other styles the
          wrapper is display:contents, so it changes nothing there, and it is
          always rendered so that switching style keeps the panel's state. */}
      <div className={gameboy ? "nt-bezel" : "contents"}>
      {gameboy ? <p aria-hidden="true" className="nt-brand"><span>●</span> CHERENKOV</p> : null}
      <div className={`nt-client min-h-0 flex-1 flex-col overflow-y-auto ${windowState === "minimised" && captions ? "hidden" : "flex"}`}>
      {floatingUnsupported ? <p role="status" className="nt-frame shrink-0 border-b border-border bg-muted/60 px-3 py-2 text-xs text-muted-foreground">{t("unsupported")}</p> : null}

      {gameboy ? null : tabs}

      {tab === "timer" ? (
        <div className={`min-h-40 flex-1 overflow-y-auto p-4 [&_.text-7xl]:text-5xl [&_.space-y-6]:space-y-3 ${windowed ? "nt-console-timer" : ""}`}>
          <StudyTimer signedIn={signedIn} subjects={[]} planItems={[]} showFocusView={false} />
        </div>
      ) : tab === "settings" ? (
        <div className="min-h-40 flex-1 overflow-y-auto p-4">
          <CompanionPreferences
            signedIn={signedIn}
            variant="compact"
            onResetPosition={onResetPosition}
            onResetPanelSize={onResetPanelSize}
            onResetAll={onResetAll}
            onHideUntilReload={onHideUntilReload}
          />
          <NeutrinoSiteSettings signedIn={signedIn} />
        </div>
      ) : null}
      {/* The Ask tab stays mounted while Timer or Settings is showing (the
          inactive tab is display:none, and "contents" keeps its children in the
          panel's flex column). Unmounting it on every switch threw away the
          whole FAQ conversation, search and group filter. */}
      <div className={tab === "ask" ? "contents" : "hidden"}>
        <>
          {aiEnabled ? (
            <div className="nt-bars shrink-0">
              <div className="nt-modebar border-b border-border p-2">
                <div role="group" aria-label={t("modeGroup")} className="nt-frame grid grid-cols-2 gap-1 rounded-lg bg-muted/60 p-1">
                  <button type="button" onClick={() => setMode("faq")} aria-pressed={mode === "faq"} className={modeClass(mode === "faq")}>
                    <NtIcon name="help" className="h-4 w-4" /> {t("faqMode")}
                  </button>
                  <button type="button" onClick={onRequestAi} aria-pressed={mode === "ai"} className={modeClass(mode === "ai")}>
                    <NtIcon name="bot" className="h-4 w-4" /> {t("aiMode")}
                  </button>
                </div>
              </div>
              {mode === "ai" && signedIn ? (
                <div className="nt-chatbar flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
                  <button type="button" onClick={() => setChatListOpen((open) => !open)} aria-pressed={chatListOpen} className="nt-btn inline-flex min-h-11 items-center rounded-md border border-border-strong px-3 text-sm font-medium hover:bg-muted">
                    {t("chatsButton")}{listUsage ? ` (${listUsage.chats}/${COMPANION_MAX_CHATS})` : ""}
                  </button>
                  <button type="button" onClick={newChat} disabled={messages.length === 0 && chatId === null} className="nt-btn inline-flex min-h-11 items-center rounded-md border border-border-strong px-3 text-sm font-medium hover:bg-muted disabled:opacity-50">
                    {t("newChat")}
                  </button>
                  {chatId ? (
                    <div className="nt-meter min-w-[8rem] flex-1">
                      <ChatMeter label={t("messagesMeter", { count: savedCount, max: COMPANION_MAX_CHAT_MESSAGES })} value={savedCount} max={COMPANION_MAX_CHAT_MESSAGES} valueText={t("messagesMeter", { count: savedCount, max: COMPANION_MAX_CHAT_MESSAGES })} style={chatStyle} />
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          {mode === "faq" || !aiEnabled ? (
            <FaqMessages>
            <NeutrinoFaq
              name={name}
              onNavigate={onNavigate}
              onSwitchToAi={aiEnabled ? onRequestAi : undefined}
              banner={
                !faqBannerDismissed ? (
                  <div role="status" className="nt-banner nt-frame relative flex items-start gap-2 rounded-md border border-border bg-muted/40 p-2.5 pr-8 text-xs text-muted-foreground">
                    <NtIcon name="help" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span className="flex-1">
                      {t("faqBanner")}
                      {!aiEnabled ? (
                        <>
                          {" "}{t("aiOffNote")}{" "}
                          <button type="button" onClick={() => setTab("settings")} className="underline underline-offset-2">{t("aiTurnOn")}</button>
                        </>
                      ) : null}
                    </span>
                    {onDismissFaqBanner ? (
                      <button
                        type="button"
                        onClick={onDismissFaqBanner}
                        aria-label={t("dismissFaqBanner")}
                        title={t("dismissFaqBanner")}
                        className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <NtIcon name="close" className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                ) : null
              }
            />
            </FaqMessages>
          ) : (
            <>
              {chatListOpen && signedIn ? (
                <NeutrinoChatList state={chatList.state} activeId={chatId} onOpen={(id) => void openChat(id)} onDelete={(id) => void deleteChat(id)} onNew={newChat} />
              ) : (
              <div ref={scrollRef} className="min-h-40 flex-1 space-y-3 overflow-y-auto p-3" aria-live="polite">
                {!aiBannerDismissed ? (
                  <div role="status" className="nt-banner nt-frame relative flex items-start gap-2 rounded-md border border-warning-border bg-warning-bg p-2.5 pr-8 text-xs text-foreground">
                    <NtIcon name="bot" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span className="flex-1">{t("aiBanner")}</span>
                    {onDismissAiBanner ? (
                      <button
                        type="button"
                        onClick={onDismissAiBanner}
                        aria-label={t("dismissAiBanner")}
                        title={t("dismissAiBanner")}
                        className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-warning-border/40 hover:text-foreground"
                      >
                        <NtIcon name="close" className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {!signedIn ? (
                  <div className="nt-frame rounded-lg border border-border bg-card p-4 text-sm">
                    <p className="font-medium">{t("signInTitle")}</p>
                    <p className="mt-1 text-muted-foreground">{t("signInBody")}</p>
                    <Link className="mt-3 inline-flex min-h-10 items-center underline underline-offset-4" href="/login">{t("signIn")}</Link>
                  </div>
                ) : messages.length === 0 ? (
                  <p className="nt-frame rounded-lg bg-muted/60 p-3 text-sm text-muted-foreground">{t("welcome")}</p>
                ) : null}
                {messages.map((message, index) => (
                  <div key={`${index}-${message.role}`}>
                    {messages.length > COMPANION_MAX_HISTORY && index === messages.length - COMPANION_MAX_HISTORY ? (
                      <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground">
                        <span aria-hidden="true" className="h-px flex-1 bg-border" />
                        <span>{t("contextDivider")}</span>
                        <span aria-hidden="true" className="h-px flex-1 bg-border" />
                      </div>
                    ) : null}
                  <div className={message.role === "user" ? "nt-bubble ml-8 rounded-lg bg-cherenkov-blue-800 p-3 text-sm text-white dark:bg-cherenkov-blue-pastel dark:text-cherenkov-ink" : "nt-bubble mr-5 rounded-lg border border-border bg-card p-3 text-sm"}>
                    <div data-nt-exempt><ChatText text={message.text} /></div>
                  </div>
                  </div>
                ))}
                {truncated && !busy ? (
                  <div role="status" className="nt-frame flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 p-3 text-sm">
                    <span>{t("truncated")}</span>
                    <button type="button" onClick={() => void send({ text: t("continue") })} disabled={composerBlocked} className="min-h-11 rounded-md border border-border-strong px-3 font-medium hover:bg-muted disabled:opacity-50">{t("continue")}</button>
                  </div>
                ) : null}
                {busy ? <p className="text-sm text-muted-foreground">{t("thinking")}</p> : null}
                {error ? <div role="alert" className="nt-frame rounded-lg border border-danger-border bg-danger-bg p-3 text-sm text-foreground">{t(`errors.${error}`, limitValues)}</div> : null}
                {/* The composer footer is hidden in the tightest tier; this copy
                    (shown only there) keeps the daily limit and the Help link reachable. */}
                <div className="nt-foot-inline items-center justify-between text-xs text-muted-foreground">
                  <span>{ownKey ? t("usingOwnKey") : t("dailyLimit", { limit: COMPANION_DAILY_LIMIT })}</span>
                  <Link href="/docs/neutrino" className="underline underline-offset-2">{t("help")}</Link>
                </div>
              </div>
              )}

              {canTryPersonalKey && !chatListOpen ? (
                <form className="shrink-0 space-y-2 border-t border-border bg-muted/30 p-3" onSubmit={(event) => { event.preventDefault(); saveKeyAndRetry(); }}>
                  <p className="text-sm font-medium">{t("personalKeyTitle")}</p>
                  <p className="text-xs text-muted-foreground">{t("ownKeyHelp", limitValues)}</p>
                  <label className="flex items-start gap-2 text-xs">
                    <input type="checkbox" checked={keyConsent} onChange={(event) => setKeyConsent(event.target.checked)} className="mt-0.5" />
                    <span>{t("ownKeyConsent")}</span>
                  </label>
                  <input type="password" aria-label={t("ownKeyPlaceholder")} autoComplete="off" spellCheck={false} maxLength={256} value={keyDraft} onChange={(event) => setKeyDraft(event.target.value)} placeholder={t("ownKeyPlaceholder")} className="h-10 w-full rounded-md border border-border-strong bg-background px-3 text-sm" />
                  <button type="submit" disabled={!keyConsent || !keyDraft.trim() || busy} className="h-10 w-full rounded-md bg-foreground px-3 text-sm font-medium text-background disabled:opacity-50">{t("personalKeyUse")}</button>
                </form>
              ) : null}

              {composerBlocked ? (
                <div role="status" className="nt-frame shrink-0 space-y-2 border-t border-border bg-warning-bg p-3 text-sm">
                  <p>{chatFull && chatsAtMax ? t("chatFullAndLimitNotice", limitValues) : chatFull ? t("chatFullNotice", limitValues) : t("chatLimitNotice", limitValues)}</p>
                  {!chatFull || chatsAtMax ? (
                    <button type="button" onClick={() => setChatListOpen(true)} className="min-h-11 rounded-md border border-border-strong px-3 font-medium hover:bg-background">{t("openChatList")}</button>
                  ) : null}
                </div>
              ) : null}

              <form className="nt-composer sticky bottom-0 z-[1] shrink-0 border-t border-border bg-background p-3" onSubmit={(event) => { event.preventDefault(); void send(); }}>
                <label htmlFor="neutrino-message" className="sr-only">{t("messageLabel")}</label>
                <div className="flex items-end gap-2">
                  <textarea id="neutrino-message" rows={2} maxLength={COMPANION_MAX_MESSAGE_CHARS} value={draft} disabled={!signedIn || busy || composerBlocked} onChange={(event) => setDraft(event.target.value)} placeholder={t("messagePlaceholder")} className="min-h-12 flex-1 resize-none rounded-md border border-border-strong bg-background px-3 py-2 text-sm" />
                  <button type="submit" disabled={!signedIn || busy || composerBlocked || !draft.trim()} className="h-11 rounded-md bg-cherenkov-blue-800 px-3 text-sm font-semibold text-white disabled:opacity-50 dark:bg-cherenkov-blue-pastel dark:text-cherenkov-ink">{t("send")}</button>
                </div>
                <div className="nt-composer-foot mt-2 flex items-center justify-between text-xs text-muted-foreground">
                  <span>{ownKey ? t("usingOwnKey") : t("dailyLimit", { limit: COMPANION_DAILY_LIMIT })}</span>
                  <Link href="/docs/neutrino" className="underline underline-offset-2">{t("help")}</Link>
                </div>
              </form>
            </>
          )}
        </>
      </div>
      </div>
      </div>
      {gameboy ? tabs : null}
    </div>
      {aiNoticeOpen ? (
        <div className={`${gameboy ? "nt-gameboy " : ""}absolute inset-0 z-10 flex items-center justify-center overflow-y-auto bg-background/90 p-4`} role="dialog" aria-modal="true" aria-labelledby="neutrino-ai-notice-title">
          <div className="nt-frame nt-dialog w-full max-w-md space-y-4 rounded-xl border border-border bg-background p-5 shadow-xl">
            <div>
              <h2 id="neutrino-ai-notice-title" className="text-base font-semibold">{t("aiNoticeTitle")}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{t("aiNoticeBody")}</p>
            </div>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" checked={noticeChecked} onChange={(event) => setNoticeChecked(event.target.checked)} className="mt-1 h-4 w-4 shrink-0" />
              <span>{t("aiNoticeConsent")}</span>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onCloseAiNotice} className="min-h-10 rounded-md border border-border px-3 text-sm font-medium hover:bg-muted">{t("cancel")}</button>
              <button type="button" onClick={() => void onAcknowledgeAi()} disabled={!noticeChecked} className="min-h-10 rounded-md bg-foreground px-3 text-sm font-medium text-background disabled:opacity-50">{t("aiNoticeContinue")}</button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
    </NtStyleProvider>
  );
}

export function isChatError(value: unknown): value is ChatError {
  return ["chat_limit", "chat_full", "chat_conflict", "chat_not_found", "personal_limit", "acknowledgement_required", "ai_disabled", "cherenkov_limit", "provider_quota", "provider_unavailable", "configuration", "personal_key", "personal_quota", "personal_unavailable", "unauthenticated", "unavailable"].includes(String(value));
}

export function tabClass(active: boolean) {
  return ["nt-tab nt-font inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-1 text-xs font-medium sm:text-sm", active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60"].join(" ");
}

export function modeClass(active: boolean) {
  return [
    "nt-tab nt-font inline-flex min-h-11 items-center justify-center gap-1.5 rounded-md px-2 text-sm font-medium",
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    active ? "bg-background text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:bg-background/60",
  ].join(" ");
}
