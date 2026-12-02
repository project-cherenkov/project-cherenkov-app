"use client";

import { useState } from "react";

import { ToggleChip } from "@/components/ui/toggle-chip";

// Hides the topics that have no material yet, so a reader who wants to read
// something is not scrolling past rows that say "coming soon". It only flips
// `data-only-with-material` on the syllabus list; the matching rule in
// app/globals.css does the hiding, so the server-rendered list is complete
// without JavaScript and nothing is removed from it.
export function SyllabusMaterialFilter({ targetId, label }: { targetId: string; label: string }) {
  const [on, setOn] = useState(false);

  function toggle() {
    const next = !on;
    setOn(next);
    const target = document.getElementById(targetId);
    if (!target) return;
    if (next) target.setAttribute("data-only-with-material", "");
    else target.removeAttribute("data-only-with-material");
  }

  return (
    <ToggleChip selected={on} onClick={toggle}>
      {label}
    </ToggleChip>
  );
}
