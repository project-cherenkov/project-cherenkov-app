// The nameplate strip of a framed console unit: an index number (optional), a
// short label and, on the right, a lamp. Console only (`hidden ui-show-flex`):
// classic never shows it, and the section's real heading stays the way in for
// assistive technology. The lamp's state is also written as the word when
// `lampText` is given, so it is never colour alone.
export function FrameStrip({
  index,
  label,
  lamp,
  lampText,
}: {
  index?: string;
  label: string;
  /** "on" lit, "off" unlit, "danger" lit in the danger colour. Omit for no lamp. */
  lamp?: "on" | "off" | "danger";
  lampText?: string;
}) {
  return (
    <div className="ui-strip ui-strip-top ui-strip-frame ui-caps hidden ui-show-flex">
      <span className="ui-id">{index ? `${index} · ${label}` : label}</span>
      {lamp ? (
        <span className="ui-lamp" data-on={lamp === "on"} data-tone={lamp === "danger" ? "danger" : undefined}>
          <span aria-hidden="true" className="ui-lamp-box" />
          {lampText}
        </span>
      ) : null}
    </div>
  );
}
