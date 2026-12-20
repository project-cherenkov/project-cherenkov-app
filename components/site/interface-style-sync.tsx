"use client";

import { useLocale } from "next-intl";
import { useLayoutEffect } from "react";

import { useInterfaceStyle } from "@/components/site/use-interface-style";
import { applyInterfaceStyle } from "@/lib/interface-style";

/**
 * Keeps `<html data-ui>` correct on every page, not only where the setting is
 * shown. The blocking script in the layout sets the attribute once, on a full
 * page load. The locale layout *is* the root layout, so switching language is a
 * client navigation that replaces the whole <html> element, and the new element
 * has no `data-ui`: without this, the site fell back to classic until a page
 * that renders the setting happened to mount. Also follows changes made in
 * another tab.
 */
export function InterfaceStyleSync() {
  const { choice } = useInterfaceStyle(); // null until the browser has been asked
  const locale = useLocale();

  // Re-apply whenever the language changes, in case <html> was replaced.
  useLayoutEffect(() => {
    if (choice) applyInterfaceStyle(choice);
  }, [locale, choice]);

  return null;
}
