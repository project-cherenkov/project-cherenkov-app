// Rules for where a material may put <Interactive /> tags (A1, A6 of the
// celestial-sphere brief). Pure text analysis of the raw MDX body, so it runs
// in content-integrity.test.ts without a Velite build.
//
//  - a bare <Interactive /> is valid and means the engine's default mode;
//  - <Interactive stage="..." /> takes a string literal, nothing else;
//  - each tag sits on its own line with a blank line above and below;
//  - a stage appears at most once per file, and must exist in the config.

export interface InteractiveTag {
  /** 1-based line number in the body. */
  line: number;
  /** The stage string literal; undefined for a bare tag. */
  stage?: string;
}

const BARE = /^<Interactive\s*\/>\s*$/;
const STAGED = /^<Interactive\s+stage=(?:"([^"]*)"|'([^']*)')\s*\/>\s*$/;

/** Every <Interactive ...> tag line, plus the problems found while reading them. */
export function findInteractiveTags(body: string): { tags: InteractiveTag[]; problems: string[] } {
  const lines = body.split(/\r?\n/);
  const tags: InteractiveTag[] = [];
  const problems: string[] = [];
  let fence = false;
  lines.forEach((text, index) => {
    if (/^\s*```/.test(text)) fence = !fence;
    if (fence || !/<Interactive\b/.test(text)) return;
    const line = index + 1;
    const staged = STAGED.exec(text);
    if (BARE.test(text)) tags.push({ line });
    else if (staged) tags.push({ line, stage: staged[1] ?? staged[2] });
    else {
      problems.push(`line ${line}: <Interactive> must be on its own line and take no attribute but a stage="..." string literal`);
      return;
    }
    const before = lines[index - 1];
    const after = lines[index + 1];
    if (before !== undefined && before.trim() !== "") problems.push(`line ${line}: needs a blank line above the tag`);
    if (after !== undefined && after.trim() !== "") problems.push(`line ${line}: needs a blank line below the tag`);
  });
  return { tags, problems };
}

/** Problems with a material's tags given the stages its config offers (null: the engine has no stages). */
export function checkPlacements(tags: InteractiveTag[], offeredStages: readonly string[] | null): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  let bare = 0;
  for (const tag of tags) {
    if (tag.stage === undefined) {
      if (++bare > 1) problems.push(`line ${tag.line}: a bare <Interactive /> appears more than once`);
      continue;
    }
    if (offeredStages === null) {
      problems.push(`line ${tag.line}: stage="${tag.stage}" on a visualization that has no stages`);
      continue;
    }
    if (!offeredStages.includes(tag.stage)) problems.push(`line ${tag.line}: stage "${tag.stage}" is not in the config (${offeredStages.join(", ")})`);
    if (seen.has(tag.stage)) problems.push(`line ${tag.line}: stage "${tag.stage}" appears twice`);
    seen.add(tag.stage);
  }
  return problems;
}
