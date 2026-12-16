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

// ---------------------------------------------------------------------------
// Material numbers ("MAT-003"), same idea as edition numbers.
//
// A material's number is its rank among published materials: by `publishedAt`
// oldest first, then subject, then slug. `publishedAt` is optional on materials
// (they were written before the field existed; "" means not recorded), and a
// material with no date sorts FIRST, as the oldest, because it predates the
// field. That keeps the numbers of existing materials fixed when a dated one is
// added later. Known limits, to be read with the editorial one above:
//   - Giving a material a date, or adding an undated one, renumbers the ones
//     after it. Date new materials when they are published.
//   - Backdating a new material renumbers the later ones.
// Derived, never stored.
export interface MaterialNumberSource {
  subject: string;
  slug: string;
  publishedAt?: string;
}

const NO_DATE = Number.NEGATIVE_INFINITY;
const when = (m: MaterialNumberSource) => (m.publishedAt ? +new Date(m.publishedAt) : NO_DATE);

export function materialNumbers(published: readonly MaterialNumberSource[]): Map<string, number> {
  const sorted = [...published].sort((a, b) => {
    const wa = when(a);
    const wb = when(b);
    if (wa !== wb) return wa < wb ? -1 : 1; // not a subtraction: -Infinity - -Infinity is NaN
    return a.subject.localeCompare(b.subject) || a.slug.localeCompare(b.slug);
  });
  return new Map(sorted.map((m, i) => [key(m), i + 1]));
}

export function formatMaterialId(n: number): string {
  return `MAT-${String(n).padStart(3, "0")}`;
}

/** null for a material that is not in the published list (a draft). */
export function materialIdFor(
  material: Pick<MaterialNumberSource, "subject" | "slug">,
  published: readonly MaterialNumberSource[],
): string | null {
  const n = materialNumbers(published).get(key(material));
  return n === undefined ? null : formatMaterialId(n);
}
