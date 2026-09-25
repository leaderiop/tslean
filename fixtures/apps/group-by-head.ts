/**
 * §93 pilot (CCR-EL-086) — real qadi's OWN `groupByHead` (`FieldPath.ts`,
 * non-exported there), copied byte-faithful (its own doc comment included,
 * unedited). A genuinely DIFFERENT shape from every prior CCR-EL-082..085
 * round: not a `while`-loop/DFS idiom at all, and not resynthesized into an
 * already-proven form — a plain `new Map`, filled by a for-of loop's own
 * get-or-insert-then-push accumulation, grouping each tail by its own head.
 *
 * No earlier curated fixture ever established what a pure Map-grouping
 * idiom lowers to, so this round introduces a genuinely NEW target: a
 * dedicated `groupByFirst` Lean primitive (`elir.ts`/`emitLean.ts`), the
 * SAME "emitter-internal, never produced from ordinary syntax" posture
 * CCR-EL-059's `everyAttach`/`someAttach` already take. See
 * `groupByHeadWalk`'s own doc comment (`src/extract.ts`) for the exact,
 * narrow shape matched (structurally, refusing on any deviation) before
 * resynthesizing directly to that primitive.
 *
 * `ReadonlyMap<string, V>` is String-keyed only (SUB-R-202) — the same
 * "the dialect's only recognized key domain" posture `new Set(...)`
 * already takes for its own element type — and this recognizer produces
 * the ONE concrete instantiation it was built for
 * (`ReadonlyMap<string, ReadonlyArray<ReadonlyArray<string>>>`); any other
 * shape stays refused rather than guessed at.
 */

/** Groups path tails by their first remaining segment, consuming it. */
export const groupByHead = (
  tails: ReadonlyArray<ReadonlyArray<string>>,
): ReadonlyMap<string, ReadonlyArray<ReadonlyArray<string>>> => {
  const groups = new Map<string, Array<ReadonlyArray<string>>>();
  for (const tail of tails) {
    const head = tail[0];
    // Unreachable, not decoration: real qadi's own `projectAt` checks
    // `grantsWhole` before any frame is built, so a length-0 tail never
    // reaches here and `head` is never `undefined` — kept anyway, since
    // this standalone fixture has no `projectAt` of its own to guarantee it.
    if (head === undefined) continue;
    const rest = tail.slice(1);
    const existing = groups.get(head);
    if (existing === undefined) groups.set(head, [rest]);
    else existing.push(rest);
  }
  return groups;
};
