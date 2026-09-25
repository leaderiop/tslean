// expect-reject: E052
// CCR-EL-086's `groupByHeadWalk` recognizer must refuse when the for-of
// body's own shape deviates from real qadi's exact `groupByHead` idiom —
// here `.slice(2)` (dropping the first TWO segments, not one) doesn't match
// the recognizer's own narrow structural check, so the whole function falls
// through to ordinary statement lowering, which still refuses on the
// `new Map(...)` construction itself, never silently miscompiled by
// resynthesizing the wrong grouping semantics.
export const groupByFirstTwo = (
  tails: ReadonlyArray<ReadonlyArray<string>>,
): ReadonlyMap<string, ReadonlyArray<ReadonlyArray<string>>> => {
  const groups = new Map<string, Array<ReadonlyArray<string>>>();
  for (const tail of tails) {
    const head = tail[0];
    if (head === undefined) continue;
    const rest = tail.slice(2);
    const existing = groups.get(head);
    if (existing === undefined) groups.set(head, [rest]);
    else existing.push(rest);
  }
  return groups;
};
