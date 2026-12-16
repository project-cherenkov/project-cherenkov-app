// Edition numbers for the console style's editorial cards ("ED-004").
//
// The number is the editorial's rank among published editorials by
// `publishedAt`, oldest first, ties broken by subject then slug. It is derived,
// not stored, so nothing needs to be maintained by hand. Known limit: it is
// only stable while new editorials are dated after the existing ones. Backdating
// a new one renumbers the later ones. Decision for the owner (see
// docs/design/console-ui.md); the card shows subject and date instead if the id
// is dropped.
export interface EditionSource {
  subject: string;
  slug: string;
  publishedAt: string | Date;
}

const key = (e: Pick<EditionSource, "subject" | "slug">) => `${e.subject}/${e.slug}`;

export function editionNumbers(published: readonly EditionSource[]): Map<string, number> {
  const sorted = [...published].sort(
    (a, b) =>
      +new Date(a.publishedAt) - +new Date(b.publishedAt) ||
      a.subject.localeCompare(b.subject) ||
      a.slug.localeCompare(b.slug),
  );
  return new Map(sorted.map((e, i) => [key(e), i + 1]));
}

export function formatEditionId(n: number): string {
  return `ED-${String(n).padStart(3, "0")}`;
}

/** null for an editorial that is not in the published list (a draft). */
export function editionIdFor(
  editorial: Pick<EditionSource, "subject" | "slug">,
  published: readonly EditionSource[],
): string | null {
  const n = editionNumbers(published).get(key(editorial));
  return n === undefined ? null : formatEditionId(n);
}
