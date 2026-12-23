"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import type { Config, Control, Issue, ListControl, NumberControl, PlaygroundSpec } from "@/lib/viz-playground/types";
import { optionsOf, visibleControls } from "@/lib/viz-playground/validate";

// The generic settings panel: it renders whatever the engine's spec lists, and
// reports each change to the playground, which decides whether it is allowed.
// A change that is refused is not applied (the engine keeps the last valid
// setup); the field keeps what the student typed and shows why, beside it.
//
// Nothing here changes continuously, so nothing is a live region except the
// summary of refused edits, which appears only after a student's own action.

type Translate = (key: string, values?: Record<string, string | number>) => string;

export interface ConfigPanelProps {
  spec: PlaygroundSpec;
  config: Config;
  /** Problems with the last edit, by control id; an issue with no control is about the whole setup. */
  issues: readonly Issue[];
  /** Returns whether the edit was applied. */
  onEdit: (control: Control, value: number | boolean | string) => boolean;
  /** Changes when the engine's own controls changed values, so number fields re-read them. */
  syncKey?: number;
}

export function ConfigPanel({ spec, config, issues, onEdit, syncKey = 0 }: ConfigPanelProps) {
  // Which part of the configuration the fields are editing (a stage, say).
  const scope = spec.scopeOf?.(config) ?? "";
  const t = useTranslations("visualizations.playground");
  const tc = ((key: string, values?: Record<string, string | number>) => t(`engines.${spec.engine}.${key}` as never, values as never)) as Translate;
  const te = ((key: string, values?: Record<string, string | number>) => t(`errors.${key}` as never, values as never)) as Translate;
  const controls = visibleControls(spec, config);
  const errorFor = (id: string) => issues.find((issue) => issue.control === id);
  const labelOf = (id: string) => tc(`controls.${id}`);

  return (
    <div className="space-y-4">
      {issues.length > 0 ? (
        // One alert for a refused edit. The same messages also sit beside their fields.
        <div role="alert" className="rounded-md border border-danger-border bg-danger-bg p-3 text-sm text-danger">
          <p className="font-medium">{t("notApplied")}</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {issues.map((issue, index) => (
              <li key={`${issue.control ?? "all"}-${issue.message}-${index}`}>
                {issue.control ? `${labelOf(issue.control)}: ` : ""}
                {te(issue.message, issue.values)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {controls.map((control) => {
        const issue = errorFor(control.id);
        const error = issue ? te(issue.message, issue.values) : undefined;
        if (control.kind === "number") {
          return (
            <NumberField
              // Remounted, and so re-read, only when the value changed from outside the field.
              key={`${control.id}-${scope}-${syncKey}`}
              control={control}
              value={control.read(config)}
              label={labelOf(control.id)}
              hint={control.hint ? tc(`hints.${control.id}`) : undefined}
              error={error}
              quickLabel={(id) => tc(`quick.${id}`)}
              quickHeading={t("quick")}
              onEdit={onEdit}
            />
          );
        }
        if (control.kind === "list") {
          return (
            <ListField
              key={`${control.id}-${control.read(config)}`}
              control={control}
              value={control.read(config)}
              label={labelOf(control.id)}
              hint={control.hint ? tc(`hints.${control.id}`) : undefined}
              error={error}
              onEdit={onEdit}
            />
          );
        }
        if (control.kind === "select") {
          return (
            <Field
              key={control.id}
              label={labelOf(control.id)}
              hint={control.hint ? tc(`hints.${control.id}`) : undefined}
              error={error}
              announceError={false}
            >
              {(props) => (
                <Select
                  {...props}
                  value={control.read(config)}
                  onChange={(event) => onEdit(control, event.target.value)}
                >
                  {optionsOf(control, config).map((option) => (
                    <option key={option} value={option}>
                      {tc(`options.${option}`)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          );
        }
        return (
          <ToggleField
            key={control.id}
            label={labelOf(control.id)}
            hint={control.hint ? tc(`hints.${control.id}`) : undefined}
            error={error}
            checked={control.read(config)}
            onChange={(on) => onEdit(control, on)}
          />
        );
      })}
    </div>
  );
}

function ToggleField({
  label,
  hint,
  error,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  error?: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  const id = useId();
  const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className="space-y-1.5">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span id={`${id}-label`} className="text-sm font-medium text-foreground">
          {label}
        </span>
        <Switch checked={checked} onCheckedChange={onChange} aria-labelledby={`${id}-label`} aria-describedby={describedBy} />
      </div>
      {hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function NumberField({
  control,
  value,
  label,
  hint,
  error,
  quickLabel,
  quickHeading,
  onEdit,
}: {
  control: NumberControl;
  value: number;
  label: string;
  hint?: string;
  error?: string;
  quickLabel: (id: string) => string;
  quickHeading: string;
  onEdit: ConfigPanelProps["onEdit"];
}) {
  // What the student has typed, kept as text so "9." and "" are not rewritten
  // under their cursor. The playground remounts the panel when the setup is
  // replaced from outside (a preset, reset, pasted JSON), which resets this.
  const [text, setText] = useState(() => (Number.isFinite(value) ? String(value) : ""));
  const unit = control.unit ? ` (${control.unit})` : "";

  return (
    <div className="space-y-1.5">
      <Field label={`${label}${unit}`} hint={hint} error={error} announceError={false}>
        {(props) => (
          <Input
            {...props}
            type="number"
            inputMode="decimal"
            step="any"
            min={control.min}
            max={control.max}
            value={text}
            onChange={(event) => {
              const next = event.target.value;
              setText(next);
              onEdit(control, next.trim() === "" ? Number.NaN : Number(next));
            }}
          />
        )}
      </Field>
      {control.quick ? (
        <div role="group" aria-label={quickHeading} className="flex flex-wrap gap-2">
          {control.quick.map((quick) => (
            <button
              key={quick.id}
              type="button"
              onClick={() => {
                setText(String(quick.value));
                onEdit(control, quick.value);
              }}
              className="ui-key min-h-11 rounded-md border border-border-strong px-3 text-xs font-medium hover:bg-muted"
            >
              {quickLabel(quick.id)} <span className="tabular-nums text-muted-foreground">{quick.value}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

// Applied on Enter or on leaving the field: half-typed lists would be refused at every comma.
function ListField({
  control,
  value,
  label,
  hint,
  error,
  onEdit,
}: {
  control: ListControl;
  value: string;
  label: string;
  hint?: string;
  error?: string;
  onEdit: ConfigPanelProps["onEdit"];
}) {
  const [text, setText] = useState(value);
  const apply = () => {
    if (text !== value) onEdit(control, text);
  };
  return (
    <Field label={label} hint={hint} error={error} announceError={false}>
      {(props) => (
        <Input
          {...props}
          type="text"
          autoComplete="off"
          spellCheck={false}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onBlur={apply}
          onKeyDown={(event) => {
            if (event.key === "Enter") apply();
          }}
        />
      )}
    </Field>
  );
}
