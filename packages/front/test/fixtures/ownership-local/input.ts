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

// --- T-P0-39: escape into a call whose RESULT is a primitive -----------------
// JS keeps the alias `item` inside the receiver / callee's store whatever the
// call returns (`push` returns the new length); the value model copies.

export type Item = { n: number };
export type Box = { n: number };

/** e2d (T-P0-38 review probe): push returns a number, `item` still escapes. */
export const e2d = (): Item[] => {
  const item: Item = { n: 0 };
  const arr: Item[] = [];
  arr.push(item);
  item.n = 5;
  return arr;
};

/** `unshift` returns a number too. */
export const unshiftEscape = (): Item[] => {
  const item: Item = { n: 0 };
  const arr: Item[] = [];
  arr.unshift(item);
  item.n = 5;
  return arr;
};

/** `splice` returns the removed elements (an array), the receiver keeps `item`. */
export const spliceEscape = (): Item[] => {
  const item: Item = { n: 0 };
  const arr: Item[] = [];
  arr.splice(0, 0, item);
  item.n = 5;
  return arr;
};

/** `Map#set` returns the map. */
export const setEscape = (): Map<string, Item> => {
  const item: Item = { n: 0 };
  const m = new Map<string, Item>();
  m.set("k", item);
  item.n = 5;
  return m;
};

/** `Set#add` returns the set. */
export const addEscape = (): Set<Item> => {
  const item: Item = { n: 0 };
  const s = new Set<Item>();
  s.add(item);
  item.n = 5;
  return s;
};

/** `fill` returns the array. */
export const fillEscape = (): Item[] => {
  const item: Item = { n: 0 };
  const arr: Item[] = [{ n: 1 }];
  arr.fill(item);
  item.n = 5;
  return arr;
};

/** The retaining call sits inside a primitive-typed expression. */
export const pushInArithmetic = (): number => {
  const item: Item = { n: 0 };
  const arr: Item[] = [];
  const total = arr.push(item) + 1;
  item.n = 5;
  return total;
};

/** The retaining call sits in a comparison. */
export const pushInComparison = (): number => {
  const item: Item = { n: 0 };
  const arr: Item[] = [];
  const first = arr.push(item) === 1 ? arr.length : 0;
  item.n = 5;
  return first;
};

/** A user function that RETAINS its parameter, returning a primitive. */
const keep = (bag: Item[], it: Item): number => bag.push(it);
/** ... and one that only forwards to it (retention is transitive). */
const keepVia = (bag: Item[], it: Item): number => keep(bag, it);
/** A user function that only reads its parameter. */
const peek = (it: Item): number => it.n;
/** Recursive and read-only: the optimistic fixpoint must not invent retention. */
const spin = (it: Item, k: number): number => (k > 0 ? spin(it, k - 1) : it.n);

export const viaKeep = (): Item[] => {
  const item: Item = { n: 0 };
  const arr: Item[] = [];
  keep(arr, item);
  item.n = 5;
  return arr;
};

export const viaKeepTransitive = (): Item[] => {
  const item: Item = { n: 0 };
  const arr: Item[] = [];
  keepVia(arr, item);
  item.n = 5;
  return arr;
};

/** Control: a callee whose summary says it does not retain. */
export const viaPeek = (): number => {
  const item: Item = { n: 0 };
  peek(item);
  spin(item, 2);
  item.n = 5;
  return item.n;
};

/** Controls: pure library reads and reads of primitive chains do not retain. */
export const pureReads = (s: string): number => {
  const item: Item = { n: 0 };
  const arr: Item[] = [];
  const a = Math.max(item.n, 1);
  const b: number = arr.includes(item) ? 1 : 0;
  const c = arr.length;
  const d: number = s.startsWith("a") ? 1 : 0;
  const e = s.indexOf("b");
  item.n = a + b + c + d + e;
  return item.n;
};

/** The spec's own counterexample (007 section 3): a PARAMETER stored, then mutated. */
export const paramStoredThenMutated = (o: Item, result: Item[]): number => {
  result.push(o);
  o.n = 0;
  return result.length;
};

// --- T-P0-39: throw before the mutation inside a loop ------------------------

const boom = (n: number): number => {
  if (n < 0) {
    throw { tag: "neg" };
  }
  return n;
};

/** c6 (T-P0-38 review probe): iteration 2 throws with iteration 1's write kept. */
export const c6 = (b: Box): void => {
  for (let i = 0; i < 2; i = i + 1) {
    boom(b.n - 1);
    b.n = b.n - 1;
  }
};

/** The same shape as a for-of and a while. */
export const c6ForOf = (b: Box, xs: number[]): void => {
  for (const x of xs) {
    boom(x - 1);
    b.n = b.n - 1;
  }
};

export const c6While = (b: Box): void => {
  let i = 0;
  while (i < 2) {
    boom(b.n - 1);
    b.n = b.n - 1;
    i = i + 1;
  }
};

/** Throw guard BEFORE the loop: no iteration can throw after a write. */
export const guardBeforeLoop = (b: Box): void => {
  boom(b.n - 1);
  for (let i = 0; i < 2; i = i + 1) {
    b.n = b.n - 1;
  }
};

/** A loop that mutates and never throws, then a throw-free tail. */
export const loopNoThrow = (b: Box): void => {
  for (let i = 0; i < 2; i = i + 1) {
    b.n = b.n - 1;
  }
};

// --- T-P0-42: mutation through a container that holds another name's value ----

export type Wrap = { inner: Item };

/** The T-P0-42 probe: `item` is stored into `w`, then written THROUGH `w`: JS 5. */
export const viaWrap = (): number => {
  const item: Item = { n: 0 };
  const w: Wrap = { inner: item };
  w.inner.n = 5;
  return item.n;
};

/** A reassigned `let` holds another value: not every definition allocates. */
export const viaReassign = (p: Item): number => {
  let o: Item = { n: 0 };
  o = p;
  o.n = 1;
  return o.n;
};

/** The container holds a call result of unknown origin. */
const pick = (w: Wrap): Item => w.inner;
export const viaUnknown = (src: Wrap): number => {
  const w: Wrap = { inner: pick(src) };
  w.inner.n = 5;
  return w.inner.n;
};

/** Controls: a fresh inner value, a depth-1 store, a container of primitives. */
export const freshInner = (): Wrap => {
  const w: Wrap = { inner: { n: 0 } };
  w.inner.n = 5;
  return w;
};

export const slotStore = (): Wrap => {
  const item: Item = { n: 0 };
  const w: Wrap = { inner: item };
  w.inner = { n: 5 };
  return w;
};

export const primitiveContainer = (): number => {
  const item: Item = { n: 3 };
  const w: Item = { n: item.n };
  w.n = 5;
  return item.n + w.n;
};

// --- T-P0-43: a last-use argument that another reference still reaches ---------

/** Mutates its parameter; called only below. */
const touch = (b: Item): void => {
  b.n = 1;
};

/** Mutates its first parameter and reads its second. */
const touchRead = (a: Item, b: Item): number => {
  a.n = 1;
  return b.n;
};

/** The T-P0-43 probes: JS 1, and the stored / wrapped value is changed. */
export const aliasBefore = (): number => {
  const x: Item = { n: 0 };
  const y = x;
  touch(x);
  return y.n;
};

export const storedBefore = (): Item[] => {
  const x: Item = { n: 0 };
  const bag: Item[] = [];
  bag.push(x);
  touch(x);
  return bag;
};

export const wrappedBefore = (): { inner: Item } => {
  const x: Item = { n: 0 };
  const w = { inner: x };
  touch(x);
  return w;
};

/** The same object as both parameters of one call: JS returns 1. */
export const sameTwice = (): number => {
  const x: Item = { n: 0 };
  return touchRead(x, x);
};

/** A local bound to a part of another value: the other value observes it. */
export const partOfOther = (w: { inner: Item }): number => {
  const x = w.inner;
  touch(x);
  return w.inner.n;
};

/** Controls: a fresh local, a read-only earlier use, the accepted v0 residual
 * (a store after the call is dead in the model: `x` is not read again). */
export const freshArg = (): number => {
  const x: Item = { n: 0 };
  touch(x);
  return 0;
};

export const readBefore = (): number => {
  const x: Item = { n: 0 };
  const k = x.n;
  touch(x);
  return k;
};

export const deadStoreAfter = (): number => {
  const x: Item = { n: 0 };
  touch(x);
  x.n = 2;
  return 0;
};

// --- T-P0-44: an escape has a position (spec 007 R-Escape "precedes") ----------

/** The T-P0-44 probe: the item is filled, THEN published. Legal per spec. */
export const buildThenPush = (): Item[] => {
  const it: Item = { n: 0 };
  it.n = 1;
  const out: Item[] = [];
  out.push(it);
  return out;
};

/** The T-P0-44 probe: element mutation of a parameter array is a mutation of
 * the parameter's interior (pending for T-P3-05), not a name bound elsewhere. */
export const bumpAll = (xs: Item[]): void => {
  for (const it of xs) {
    it.n = it.n + 1;
  }
};

/** Nested element bindings resolve to the parameter too. */
export const bumpGrid = (grid: Item[][]): void => {
  for (const row of grid) {
    for (const cell of row) {
      cell.n = 0;
    }
  }
};

/** A fresh allocation per iteration: each item is written before its own push. */
export const freshPerIteration = (xs: number[]): Item[] => {
  const out: Item[] = [];
  for (const x of xs) {
    const it: Item = { n: 0 };
    it.n = x;
    out.push(it);
  }
  return out;
};

/** A parameter mutated, THEN stored: pending, not TSL-E300. */
export const paramMutatedThenStored = (o: Item, result: Item[]): number => {
  o.n = 0;
  result.push(o);
  return result.length;
};

/** A `let` rebound to another value AFTER its write. */
export const writeThenRebind = (p: Item): number => {
  let o: Item = { n: 0 };
  o.n = 1;
  const k = o.n;
  o = p;
  return k + o.n;
};

/** The container receives a shared value AFTER the deep write. */
export const deepWriteThenShare = (item: Item): Wrap => {
  const w: Wrap = { inner: { n: 0 } };
  w.inner.n = 5;
  w.inner = item;
  return w;
};

/** Refused: the loop back-edge runs the write after the previous iteration's push. */
export const writeThenPushInLoop = (xs: number[]): Item[] => {
  const it: Item = { n: 0 };
  const out: Item[] = [];
  for (const x of xs) {
    it.n = x;
    out.push(it);
  }
  return out;
};

/** Refused: an element published, then written (the element is the parameter's). */
export const elementPushedThenBumped = (xs: Item[], out: Item[]): void => {
  for (const it of xs) {
    out.push(it);
    it.n = it.n + 1;
  }
};

/** Refused: written, then published, in a loop: `xs` may hold the same item twice. */
export const elementBumpedThenPushed = (xs: Item[], out: Item[]): void => {
  for (const it of xs) {
    it.n = it.n + 1;
    out.push(it);
  }
};

/** Refused: every element published by an earlier loop, then written. */
export const elementsPublishedThenBumped = (xs: Item[], out: Item[]): void => {
  for (const it of xs) {
    out.push(it);
  }
  for (const it of xs) {
    it.n = 0;
  }
};

/** T-P0-63 D1, accepted: the publication and the write are in exclusive arms. */
export const publishOrBump = (flag: boolean, out: Item[]): Item => {
  const o: Item = { n: 0 };
  if (flag) {
    out.push(o);
  } else {
    o.n = 1;
  }
  return o;
};

/** T-P0-63 D1, refused: a loop runs both arms, the write after the publication (Node: `out[0].n` is 1). */
export const publishOrBumpInLoop = (flags: boolean[], out: Item[]): Item => {
  const o: Item = { n: 0 };
  for (const flag of flags) {
    if (flag) {
      out.push(o);
    } else {
      o.n = 1;
    }
  }
  return o;
};

/** T-P0-63 D2, accepted: a local array of fresh elements written through a binding. */
export const bumpLocal = (): Item[] => {
  const xs: Item[] = [{ n: 0 }, { n: 1 }];
  for (const it of xs) {
    it.n = it.n + 1;
  }
  return xs;
};

/** T-P0-63 D2, refused: one element is in two slots (Node: `xs[0].n` is 2). */
export const bumpLocalTwice = (): Item[] => {
  const xs: Item[] = [{ n: 0 }];
  xs.push(xs[0] as Item);
  for (const it of xs) {
    it.n = it.n + 1;
  }
  return xs;
};

export type Two = { a: Item; b: Item };

/** T-P0-63 D3 and D5, accepted: `item` and `e` are below `a`; the write is below `b`. */
export const writeOtherField = (item: Item): Item => {
  const w: Two = { a: { n: 0 }, b: { n: 0 } };
  w.a = item;
  const e = w.a;
  w.b.n = 5;
  return e;
};

/** T-P0-63 D5, refused: the write is below the field `e` reads (Node: `e.n` is 5). */
export const writeReadField = (): Item => {
  const w: Two = { a: { n: 0 }, b: { n: 0 } };
  const e = w.a;
  w.a.n = 5;
  return e;
};

export type Boxed = { a: Item };
export type Deep = { a: { k: Item } };

/** T-P0-63 review F1, refused: a store through a binding fills an element of `xs` (Node: the caller's `p.n` is 1). */
export const storeThenWriteViaBinding = (p: Item): Boxed[] => {
  const xs: Boxed[] = [{ a: { n: 0 } }];
  for (const it of xs) {
    it.a = p;
  }
  for (const it of xs) {
    it.a.n = 1;
  }
  return xs;
};

/** T-P0-63 review F1, refused: the store and the write in one body (Node: `p.n` is 1). */
export const storeAndWriteViaBinding = (p: Item): Boxed[] => {
  const xs: Boxed[] = [{ a: { n: 0 } }];
  for (const it of xs) {
    it.a = p;
    it.a.n = 1;
  }
  return xs;
};

/** T-P0-63 review F1, refused: a push through a row binding (Node: `p.n` is 1). */
export const pushThenWriteViaBinding = (p: Item): Item[][] => {
  const xs: Item[][] = [[]];
  for (const row of xs) row.push(p);
  for (const row of xs) for (const c of row) c.n = 1;
  return xs;
};

/** T-P0-63 review F1, refused: one local stored in two elements (Node: `xs[0].a.n` is 7, value semantics 6). */
export const storeLocalTwiceViaBinding = (): Boxed[] => {
  const xs: Boxed[] = [{ a: { n: 0 } }, { a: { n: 0 } }];
  const first: Item = { n: 5 };
  for (const it of xs) it.a = first;
  for (const it of xs) it.a.n += 1;
  return xs;
};

/** T-P0-63 review F1, refused: a store two fields below the binding (Node: `p.n` is 1). */
export const storeDeepViaBinding = (p: Item): Deep[] => {
  const xs: Deep[] = [{ a: { k: { n: 0 } } }];
  for (const it of xs) it.a.k = p;
  for (const it of xs) it.a.k.n = 1;
  return xs;
};

export type Fields = { a: Item[]; b: Boxed[] };

/** T-P0-63 review F2, refused: the write through a binding over `w.b` is below `w.b`, where `p` was pushed (Node: `p.n` is 1). */
export const pushFieldThenWriteViaBinding = (p: Boxed): Fields => {
  const w: Fields = { a: [{ n: 0 }], b: [{ a: { n: 0 } }] };
  w.b.push(p);
  for (const it of w.b) it.a.n = 1;
  return w;
};

/** T-P0-63 review F3, refused: a store through a nested binding (two chain steps) fills an element of `g` (Node: the caller's `p.n` is 1). */
export const storeThenWriteViaNestedBinding = (p: Item): Boxed[][] => {
  const g: Boxed[][] = [[{ a: { n: 0 } }]];
  for (const row of g) for (const c of row) c.a = p;
  for (const row of g) for (const c of row) c.a.n = 1;
  return g;
};

const firstOr = (ps: Item[]): Item => ps[0] ?? { n: 0 };

/** T-P0-63 review F4, refused: a call result (unknown contents) stored through a binding (Node: the caller's `ps[0].n` is 1). */
export const storeCallThenWriteViaBinding = (ps: Item[]): Boxed[] => {
  const xs: Boxed[] = [{ a: { n: 0 } }];
  for (const it of xs) it.a = firstOr(ps);
  for (const it of xs) it.a.n = 1;
  return xs;
};

const sharedItem: Item = { n: 0 };
const mkShared = (): Item => sharedItem;

/** T-P0-63 review F5, refused: a module constant (unknown contents, no local) stored through a binding (Node: `sharedItem.n` is 1). */
export const storeConstThenWriteViaBinding = (): Boxed[] => {
  const xs: Boxed[] = [{ a: { n: 0 } }];
  for (const it of xs) it.a = sharedItem;
  for (const it of xs) it.a.n = 1;
  return xs;
};

/** T-P0-63 review F5, refused: a call with no local argument (unknown contents, no local) stored through a binding (Node: `sharedItem.n` is 1). */
export const storeNullaryCallThenWriteViaBinding = (): Boxed[] => {
  const xs: Boxed[] = [{ a: { n: 0 } }];
  for (const it of xs) it.a = mkShared();
  for (const it of xs) it.a.n = 1;
  return xs;
};
