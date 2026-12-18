// How many of the console coverage meter's cells are lit for "covered of total
// topics". The label next to the meter always states the exact numbers; the
// cells only round them to 1/20 (5%), and never say a falsehood at the ends:
// some coverage never shows an empty meter, and less than complete coverage
// never shows a full one. Zero stays empty, complete stays full.
export const COVERAGE_CELLS = 20;

export function coverageCells(covered: number, total: number, cells: number = COVERAGE_CELLS): number {
  if (!(total > 0) || !(covered > 0)) return 0;
  if (covered >= total) return cells;
  const rounded = Math.round((covered / total) * cells);
  return Math.min(cells - 1, Math.max(1, rounded));
}
