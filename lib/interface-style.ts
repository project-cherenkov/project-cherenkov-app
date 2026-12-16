// The "Interface style" setting: `console` (the detector-console look, the
// default) or `classic` (the original, softer look). Design notes are in
// docs/design/console-ui.md.
//
// The choice lives in the browser (localStorage) and is applied as
// `data-ui` on <html> by a blocking script before first paint, so there is no
// flash and the statically generated pages stay static (nothing reads a
// cookie). The storage layer is an interface so account sync can replace it
// later (that needs a database migration: an owner decision).

export const INTERFACE_STYLES = ["console", "classic"] as const;
export type InterfaceStyle = (typeof INTERFACE_STYLES)[number];

export const INTERFACE_STYLE_STORAGE_KEY = "ui-style-v1";
export const INTERFACE_STYLE_EVENT = "ui-style-changed";

/** A stored value, or null when it is missing or not one of the two styles. */
export function parseInterfaceStyle(value: unknown): InterfaceStyle | null {
  return value === "console" || value === "classic" ? value : null;
}

/**
 * The style to apply. An explicit choice always wins. With none, a visitor who
 * asks for forced colours or more contrast gets classic (the console
 * decoration is the first thing those settings would remove anyway).
 */
export function resolveInterfaceStyle(input: {
  stored: unknown;
  forcedColors?: boolean;
  contrastMore?: boolean;
}): InterfaceStyle {
  const explicit = parseInterfaceStyle(input.stored);
  if (explicit) return explicit;
  return input.forcedColors || input.contrastMore ? "classic" : "console";
}

export interface InterfaceStyleStore {
  /** The visitor's explicit choice, or null when they have made none. */
  read(): InterfaceStyle | null;
  /** null clears the choice. */
  write(style: InterfaceStyle | null): void;
  /** Calls back when the choice changes here or in another tab. */
  subscribe(listener: () => void): () => void;
}

export const localStorageInterfaceStyleStore: InterfaceStyleStore = {
  read() {
    try {
      return parseInterfaceStyle(window.localStorage.getItem(INTERFACE_STYLE_STORAGE_KEY));
    } catch {
      return null;
    }
  },
  write(style) {
    try {
      if (style) window.localStorage.setItem(INTERFACE_STYLE_STORAGE_KEY, style);
      else window.localStorage.removeItem(INTERFACE_STYLE_STORAGE_KEY);
    } catch {
      // Storage can be blocked; the choice then lasts until the page closes.
    }
    window.dispatchEvent(new Event(INTERFACE_STYLE_EVENT));
  },
  subscribe(listener) {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === INTERFACE_STYLE_STORAGE_KEY) listener();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener(INTERFACE_STYLE_EVENT, listener);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener(INTERFACE_STYLE_EVENT, listener);
    };
  },
};

/** Sets `data-ui` on the document element from the same rules as the script. */
export function applyInterfaceStyle(style: InterfaceStyle, root: HTMLElement = document.documentElement) {
  root.setAttribute("data-ui", style);
}

/**
 * The inline script that runs before first paint. It repeats
 * `resolveInterfaceStyle` in plain ES5 (a test runs both on the same inputs, so
 * they cannot drift apart). Any failure falls back to the console default.
 */
export const INTERFACE_STYLE_INIT_SCRIPT = `(function(){var d=document.documentElement,s=null,f=false,c=false;try{s=window.localStorage.getItem("${INTERFACE_STYLE_STORAGE_KEY}")}catch(e){}try{f=window.matchMedia("(forced-colors: active)").matches;c=window.matchMedia("(prefers-contrast: more)").matches}catch(e){}d.setAttribute("data-ui",s==="console"||s==="classic"?s:(f||c?"classic":"console"))})();`;
