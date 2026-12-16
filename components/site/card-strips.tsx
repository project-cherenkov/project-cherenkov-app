// The header and footer strips of a console-style card. In classic they are
// `hidden` (display: none, so also out of the accessibility tree); in console
// they are decoration (aria-hidden) around real content that stays in the
// body. Nothing here may state something the page does not do.

export function CardHeadStrip({ id, tag }: { id: string; tag: string }) {
  return (
    <div aria-hidden="true" className="ui-strip ui-strip-top ui-caps hidden ui-show-flex">
      <span className="ui-id inline-flex items-center gap-2">
        <i className="ui-led" />
        {id}
      </span>
      <span>{tag}</span>
    </div>
  );
}

export function CardFootStrip({ label, action }: { label: string; action: string }) {
  return (
    <div aria-hidden="true" className="ui-strip ui-strip-bottom ui-caps hidden ui-show-flex">
      <span>{label}</span>
      <span className="ui-action">{action} →</span>
    </div>
  );
}
