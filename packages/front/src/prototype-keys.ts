import type { SourceSpan } from "@ts-lean/tsir"

/* What the type mapper tells R-Exact of a class (T-P6-141). It stands apart from the rules: the mapper does not read them. */

/** The keys an instance of a class finds on its prototype, not among its own: the methods and get accessors of the class and
 * of its bases, by the span object of the class's record declaration, which the TSIR declaration carries. Written only
 * where the record is declared (`types/context.ts` `declareType`). The program alone does not say it: a refused method
 * leaves no function there. */
export const PROTOTYPE_KEYS = new WeakMap<SourceSpan, ReadonlySet<string>>()

/** The type mapper's hand-off (T-P6-141). */
export function notePrototypeKeys(record: SourceSpan, keys: ReadonlySet<string>): void {
  PROTOTYPE_KEYS.set(record, keys)
}
