// expect-reject: E033
// CCR-EL-085's `plainForOfSetFold` recognizer must refuse when the inner
// for-of's called function ISN'T a same-module function returning a
// String-shaped `ReadonlySet` (verified structurally against its own
// already-extracted signature, never assumed from the call site's
// identifier alone) — here `describeNode` returns a plain `string`, so
// `allChars`'s own inner for-of (iterating that string's characters, one
// at a time, exactly like real qadi's `flattenAll` shape but over the
// WRONG kind of per-element result) still falls through to the plain
// E033 "statement kind ForOfStatement" refusal, never silently miscompiled
// by treating a `string`'s characters as if they were a Set.
export interface Node {
  readonly name: string;
  readonly children: ReadonlyArray<Node>;
}

const describeNode = (n: Node): string => n.name;

export const allChars = (nodes: ReadonlyArray<Node>): ReadonlySet<string> => {
  const keys: Set<string> = new Set<string>();
  for (const n of nodes) for (const c of describeNode(n)) keys.add(c);
  return keys;
};
