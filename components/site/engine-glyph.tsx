// A small static icon for each visualization engine, shown on editorial cards
// in the console style. It is an icon of the engine, not a plot of any data.
// Decorative: the card's text says what the editorial is.
const PATHS: Record<string, React.ReactNode> = {
  "graph-array-stepper": (
    <>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <rect key={i} className="ui-trace" x={18 + i * 15} y={i === 3 ? 14 : 22} width="11" height={i === 3 ? 24 : 16} fill="none" strokeWidth="1.5" />
      ))}
    </>
  ),
  "trajectory-sandbox": <path className="ui-trace" d="M10 42 Q60 -8 110 42" fill="none" strokeWidth="1.5" strokeDasharray="4 3" />,
  "orbital-sandbox": (
    <>
      <ellipse className="ui-trace" cx="60" cy="26" rx="44" ry="15" fill="none" strokeWidth="1.5" />
      <circle className="ui-trace" cx="60" cy="26" r="3" fill="none" strokeWidth="1.5" />
    </>
  ),
  "blackbody-spectrum-comparison": <path className="ui-trace" d="M10 44 C30 44 38 6 56 8 C74 10 80 36 110 42" fill="none" strokeWidth="1.5" />,
  "relative-period-sandbox": (
    <>
      <circle className="ui-trace" cx="44" cy="26" r="16" fill="none" strokeWidth="1.5" />
      <circle className="ui-trace" cx="76" cy="26" r="8" fill="none" strokeWidth="1.5" />
    </>
  ),
  "celestial-sphere-explorer": (
    <>
      <circle className="ui-trace" cx="60" cy="26" r="20" fill="none" strokeWidth="1.5" />
      <ellipse className="ui-trace" cx="60" cy="26" rx="20" ry="7" fill="none" strokeWidth="1.5" />
      <path className="ui-trace" d="M60 6 V46" fill="none" strokeWidth="1.5" />
    </>
  ),
  "earth-precession-sandbox": (
    <>
      <ellipse className="ui-trace" cx="60" cy="12" rx="18" ry="6" fill="none" strokeWidth="1.5" />
      <path className="ui-trace" d="M42 12 L60 46 L78 12" fill="none" strokeWidth="1.5" />
      <path className="ui-trace" d="M60 46 L73 8" fill="none" strokeWidth="1.5" />
    </>
  ),
  "composed-scene": (
    <>
      <rect className="ui-trace" x="22" y="12" width="30" height="26" fill="none" strokeWidth="1.5" />
      <circle className="ui-trace" cx="82" cy="26" r="13" fill="none" strokeWidth="1.5" />
    </>
  ),
  "programmable-scene": (
    <>
      <path className="ui-trace" d="M44 14 L28 26 L44 38" fill="none" strokeWidth="1.5" />
      <path className="ui-trace" d="M76 14 L92 26 L76 38" fill="none" strokeWidth="1.5" />
    </>
  ),
};

/** null when the engine has no glyph (for example an editorial with no visualization). */
export function hasEngineGlyph(engine: string): boolean {
  return engine in PATHS;
}

export function EngineGlyph({ engine }: { engine: string }) {
  const shape = PATHS[engine];
  if (!shape) return null;
  return (
    <div aria-hidden="true" className="ui-glyph hidden ui-show-block">
      <svg viewBox="0 0 120 52" preserveAspectRatio="xMidYMid meet" focusable="false">
        {shape}
      </svg>
    </div>
  );
}
