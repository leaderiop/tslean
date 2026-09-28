/**
 * Fixtures for the local-mutation and live-iteration analysis (T-P3-02).
 *
 * `buildTails` and `tallyNames` are the qadi local builders in the STYLE of
 * `fixtures/apps/group-by-head.ts` (its for-of get-or-insert-then-push
 * accumulation) and `fixtures/apps/iterative-role-names.ts`
 * (`flattenPermissions`' for-of fan-out folding into a local accumulator):
 * a locally allocated array/object is filled inside a for-of and moved out
 * as the root of the return. The literal `existing.push(rest)` form of
 * group-by-head is the live-iteration pitfall below (`pushInForOf`): the
 * receiver-mutating method call is attributed to its receiver's root local
 * (`extCall.receiver`, T-P0-23), so a push into the iterated array is refused
 * while a push into another local (`pushOtherInForOf`) is accepted, and a
 * receiver that has no local root (`pushCallResultInForOf`) cannot be
 * attributed and stays refused (spec 007 §12).
 */

/** qadi style: accumulate each tail's length into a locally built array. */
export const buildTails = (
  tails: ReadonlyArray<ReadonlyArray<string>>,
): ReadonlyArray<number> => {
  const out: Array<number> = [];
  let n = 0;
  for (const tail of tails) {
    out[n] = tail.length;
    n = n + 1;
  }
  return out;
};

/** qadi style: fold role names into a locally built tally object. */
export const tallyNames = (roles: ReadonlyArray<string>): { count: number } => {
  const tally = { count: 0 };
  for (const role of roles) {
    tally.count = tally.count + role.length;
  }
  return tally;
};

/** Live iteration, index-write form: the iterated array is mutated in its own body. */
export const liveIndexWrite = (a: number[]): number => {
  for (const y of a) {
    a[0] = y;
  }
  return a.length;
};

/** Live iteration, push form: the receiver of the push is the iterated
 * array itself (TSL-E306). */
export const pushInForOf = (a: number[]): number => {
  for (const y of a) {
    a.push(y);
  }
  return a.length;
};

/** Push into ANOTHER local while iterating `a`: the receiver's root is not the
 * iterated array, so the loop is accepted. */
export const pushOtherInForOf = (a: number[]): number => {
  const out: number[] = [];
  for (const y of a) {
    out.push(y);
  }
  return out.length;
};

/** The receiver is a call result: no local root, cannot be attributed, refused. */
export const pushCallResultInForOf = (a: number[], make: () => number[]): number => {
  for (const y of a) {
    make().push(y);
  }
  return a.length;
};

/** Escape then mutate: `o` is stored into another value before the write. */
export const escapeThenMutate = (bag: Array<{ v: number }>): number => {
  const o = { v: 0 };
  bag[0] = o;
  o.v = 1;
  return bag.length;
};

/** Alias then mutate: the write goes through a name bound to another value. */
export const aliasMutate = (): number => {
  const src = { v: 0 };
  const alias = src;
  alias.v = 1;
  return src.v;
};

/** Wrap escape: `inner` is stored inside the returned record, then mutated. */
export const wrapEscape = (): { inner: { v: number } } => {
  const inner = { v: 0 };
  const wrapped = { inner: inner };
  inner.v = 1;
  return wrapped;
};

/** Parameter field mutation: out of scope here, marked for T-P3-05. */
export const paramMutation = (b: { v: number }): number => {
  b.v = b.v + 1;
  return b.v;
};
