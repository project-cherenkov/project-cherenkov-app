"use client";

import { useState } from "react";

import { ToggleChip } from "@/components/ui/toggle-chip";

// Filters the updates list by type. Each entry carries `data-update-type`; this
// only toggles `hidden` on the ones that do not match, so the full list is in
// the server HTML and nothing is lost without JavaScript.
export function UpdatesFilter({
  targetId,
  label,
  allLabel,
  options,
}: {
  targetId: string;
  label: string;
  allLabel: string;
  options: { value: string; label: string }[];
}) {
  const [current, setCurrent] = useState<string>("");

  function choose(value: string) {
    setCurrent(value);
    const list = document.getElementById(targetId);
    if (!list) return;
    list.querySelectorAll<HTMLElement>("[data-update-type]").forEach((item) => {
      item.hidden = value !== "" && item.dataset.updateType !== value;
    });
  }

  if (options.length < 2) return null;

  return (
    <div role="group" aria-label={label} className="mt-6 flex flex-wrap items-center gap-2">
      <span className="label-code ui-caps">{label}</span>
      <div className="ui-bank contents">
        <ToggleChip className="ui-bank-cell" selected={current === ""} onClick={() => choose("")}>
          {allLabel}
        </ToggleChip>
        {options.map((option) => (
          <ToggleChip
            key={option.value}
            className="ui-bank-cell"
            selected={current === option.value}
            onClick={() => choose(option.value)}
          >
            {option.label}
          </ToggleChip>
        ))}
      </div>
    </div>
  );
}
