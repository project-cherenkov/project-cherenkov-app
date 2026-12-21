// Pure rules for Neutrino's page-loading ring (components/study/neutrino-load-ring.tsx),
// kept apart from React so they can be tested without a browser.

/** The ring never fills past this by itself; only a finished page takes it to 1. */
export const LOAD_CEILING = 0.9;

/** Boxes in the pixel style's ring. */
export const PIXEL_SEGMENTS = 24;

/**
 * The next fill level while a page is still loading. A navigation has no known
 * length, so the ring slows down as it nears the ceiling instead of stalling
 * or reaching "done" early. Always moves forward by a little, never past the ceiling.
 */
export function trickle(progress: number): number {
  if (!Number.isFinite(progress) || progress < 0) return 0;
  if (progress >= LOAD_CEILING) return LOAD_CEILING;
  return Math.min(LOAD_CEILING, progress + (LOAD_CEILING - progress) * 0.12 + 0.004);
}

/** How many of `count` boxes are lit for a fill level of 0..1. */
export function litSegments(progress: number, count: number = PIXEL_SEGMENTS): number {
  if (!Number.isFinite(progress)) return 0;
  return Math.round(Math.min(1, Math.max(0, progress)) * count);
}

export interface ClickInfo {
  /** The anchor's href attribute, as written. */
  href: string;
  /** window.location.origin, pathname and search at the time of the click. */
  origin: string;
  pathname: string;
  search: string;
  /** The anchor's target attribute, or null. */
  target: string | null;
  download: boolean;
  /** MouseEvent.button. */
  button: number;
  /** Ctrl, Meta, Shift or Alt was held (opens a tab or window, or downloads). */
  modifier: boolean;
}

/**
 * True when a click on a link starts a navigation to a different page of this
 * site in this tab, which is the case a loading ring is for. A link to the
 * same page, to a hash on it, to another site, to a new tab, a download or
 * a mailto: is not one.
 */
export function isPageNavigationClick(click: ClickInfo): boolean {
  if (click.button !== 0 || click.modifier || click.download) return false;
  if (click.target && click.target !== "_self") return false;
  let url: URL;
  try {
    url = new URL(click.href, `${click.origin}${click.pathname}${click.search}`);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (url.origin !== click.origin) return false;
  return url.pathname !== click.pathname || url.search !== click.search;
}
