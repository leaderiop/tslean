/**
 * The shapes T-SRC-04 admits (D-09 "SRC: value sources"): the three freshness
 * predicates (the old allocation predicate, the old fresh-temporary predicate, the old fresh-argument predicate) collapse
 * into `isFreshStorage` / `isUniquelyOwned` of `value-sources.ts`, and every shape
 * the old hand-listed cases refused although it allocates fresh storage is now
 * accepted. One exported function per shape; the first line of its comment names
 * the code the shape drew before T-SRC-04 and the owning test.
 *
 * Lowered with `keepReceiverMutation` where the shape is a receiver mutation on a
 * LOCAL or PARAMETER (production still refuses those at TSL-E313 until the
 * backward-function work is wired, so the ownership passes are exercised on the IR
 * they will see); the TSL-E313 admissions (a mutation of a fresh TEMPORARY) are
 * extracted as they are, no flag.
 */

export type Item = { n: number }
export type Wrap = { inner: Item }

// --- TSL-E300 (ownership-local.test.ts): a local allocated by a fresh value --------

/** Was TSL-E300: the old allocation predicate had no `cond`. */
export const condFresh = (c: boolean): number[] => {
  const t: number[] = c ? [] : []
  t.push(1)
  return t
}

/** Was TSL-E300: the old allocation predicate had no fresh-container result. */
export const sliceFresh = (xs: number[]): number[] => {
  const t = xs.slice()
  t.push(1)
  return t
}

/** Was TSL-E300: the old allocation predicate had no `assumeCast`. */
export const castFresh = (): number[] => {
  const t = [1, 2] as number[]
  t.push(3)
  return t
}

/** Was TSL-E300: the old allocation predicate had no `logic`. The left operand is a call: `[...xs] || x` is TS2872 ("always truthy"). */
export const logicFresh = (xs: number[]): number[] => {
  const t = xs.slice() || [1]
  t.push(2)
  return t
}

/** Was TSL-E300: a fresh-container result of a library call (`concat`). */
export const concatFresh = (a: number[], b: number[]): number[] => {
  const t = a.concat(b)
  t.push(1)
  return t
}

/** Was TSL-E300: a fresh-container result (`map`, with a callback). */
export const mapFresh = (xs: number[]): number[] => {
  const t = xs.map((x) => x + 1)
  t.push(1)
  return t
}

/** Was TSL-E300: a returns-the-operand mutator over a fresh operand is that fresh operand. */
export const sortFresh = (): number[] => {
  const t = [3, 1, 2].sort()
  t.push(4)
  return t
}

/** Was TSL-E300: every reaching definition allocates, through a conditional. */
export const reassignFresh = (c: boolean): number[] => {
  let t: number[] = []
  t = c ? [] : [1]
  t.push(2)
  return t
}

/** Was TSL-E300: a `when` test (`...(t ? a : b)`) is read, not stored in the merged object. */
export const whenTestRead = (): { a?: number } => {
  const t: number[] = []
  const o = { ...(t ? { a: 1 } : {}) }
  t.push(1)
  return o
}

/** Control (stays refused, TSL-E300): the branch VALUE of a conditional is kept, so `t` escapes into `o`. */
export const condArmKept = (): number[][] => {
  const t: number[] = []
  const o = [t ? t : t]
  t.push(1)
  return o
}

/** Control (stays NOT owned): a closure is fresh storage, but a function value has no slots a write reaches. */
export const closureLocal = (): number => {
  const f = (x: number): number => x + 1
  return f(1)
}

/** Control (stays accepted): a literal. */
export const literalFresh = (): number[] => {
  const t: number[] = []
  t.push(1)
  return t
}

/** Control (stays refused, TSL-E300): a conditional with a shared arm. */
export const condShared = (c: boolean, xs: number[]): number[] => {
  const t = c ? xs : [0]
  t.push(1)
  return t
}

/** Control (stays refused, TSL-E300): the copy is a fresh container, but its ELEMENT is `items`'s. */
export const sliceElementWrite = (items: Item[], item: Item): number => {
  const t = items.slice()
  t.push(item)
  const first = t[0]
  if (first === undefined) return 0
  first.n = 1
  return items.length
}

/** Control (stays refused, TSL-E300): `sort` returns its operand, which is the parameter. */
export const sortShared = (xs: number[]): number[] => {
  const t = xs.sort()
  t.push(1)
  return t
}

/** Control (stays refused, TSL-E300): a non-primitive field read hands out a value the root HOLDS (T-P3-08). */
export const fieldReadAlias = (): number => {
  const o = { a: { n: 1 } }
  const e = o.a
  o.a.n = 7
  return e.n
}

/** Control (stays refused, TSL-E300): a cast does not make a shared value fresh. */
export const castShared = (xs: number[]): number[] => {
  const t = xs as number[]
  t.push(1)
  return t
}

/** Control (stays refused, TSL-E300): a whole reassignment to a shared value. */
export const reassignShared = (c: boolean, xs: number[]): number[] => {
  let t: number[] = []
  t = c ? [0] : xs
  t.push(2)
  return t
}

// --- TSL-E313 (receiver-mutation.test.ts): a mutation of a fresh TEMPORARY -------------

/** Was TSL-E313: the old fresh-temporary predicate had no `logic`. The value is the pushed length. */
export const logicTemp = (xs: readonly number[]): number => (xs.slice() || [1]).push(2)

/** Was TSL-E313: the old fresh-temporary predicate had no `logic`; `||` returns its left operand when truthy. */
export const logicTempSorted = (xs: readonly number[]): number[] => (xs.slice() || [0]).sort()

/** Was TSL-E313: `&&` returns its right operand when the left is truthy. */
export const logicAndTempSorted = (xs: readonly number[]): number[] => (xs.slice() && xs.slice().reverse()).sort()

/**
 * Was TSL-E313 (through `logic`): a mutation of fresh storage is not a write of any object the function reflects on, so
 * `o` stays exact and `Object.keys(o)` is accepted (R-Exact, `ownership/exact.ts#writesObjects`).
 */
export const exactAfterFreshMutation = (xs: readonly number[]): string[] => {
  const o = { a: 1, b: 2 }
  ;(xs.slice() || [0]).sort()
  return Object.keys(o)
}

/** Control (stays accepted): the old fresh-temporary predicate already had `cond`. */
export const condTemp = (c: boolean): number => (c ? [0] : [1]).push(2)

/** Control (stays accepted): a cast of a fresh literal. */
export const castTemp = (): number[] => ([3, 1, 2] as number[]).sort()

/** Control (stays refused, TSL-E313): a conditional with a shared arm. */
export const condSharedTemp = (c: boolean, xs: number[]): number => (c ? xs : [0]).push(1)

/** Control (stays refused, TSL-E313): `||` of a shared array. */
export const logicSharedTemp = (xs: number[]): number => (xs || [1]).push(2)

/** Control (stays refused, TSL-E313): `sort` returns its operand, here shared. */
export const sortSharedTemp = (xs: number[]): number => xs.sort().push(1)

// --- TSL-E301 (ownership-params.test.ts): a fresh argument for a mutated parameter -------
//
// One callee per call site: a callee is refused when ANY of its call sites passes a non-owned argument,
// so a shared callee would hide which site decided.

const touchCtor = (m: Map<string, number>): void => {
  m.set("k", 1)
}
const touchCond = (a: number[]): void => {
  a.push(1)
}
const touchCast = (a: number[]): void => {
  a.push(1)
}
const touchLogic = (a: number[]): void => {
  a.push(1)
}
const touchSort = (a: number[]): void => {
  a.push(1)
}
const touchSet = (m: Map<string, number>): void => {
  m.set("k", 1)
}
const touchLiteral = (b: Item): void => {
  b.n = 1
}
const touchWrap = (w: Wrap): void => {
  w.inner.n = 1
}
const touchCondShared = (a: number[]): void => {
  a.push(1)
}
const touchCastShared = (a: number[]): void => {
  a.push(1)
}
const touchSlice = (xs: Item[]): void => {
  xs.push({ n: 1 })
}
const touchMapSet = (m: Map<string, Item>): void => {
  m.set("k", { n: 1 })
}
const touchFill = (xs: Item[]): void => {
  xs.push({ n: 1 })
}
const touchConcat = (rows: number[][]): void => {
  rows.push([1])
}

/** Was TSL-E301: the old fresh-argument predicate had no constructor. */
export const ctorArg = (): number => {
  touchCtor(new Map<string, number>())
  return 1
}

/** Was TSL-E301: the old fresh-argument predicate had no `cond`. */
export const condArg = (c: boolean): number => {
  touchCond(c ? [0] : [1])
  return 1
}

/** Was TSL-E301: the old fresh-argument predicate had no cast. */
export const castArg = (): number => {
  touchCast([1] as number[])
  return 1
}

/** Was TSL-E301: the old fresh-argument predicate had no `logic`. */
export const logicArg = (): number => {
  touchLogic([3, 1].sort() || [0])
  return 1
}

/** Was TSL-E301: a returns-the-operand mutator over a fresh operand is that fresh operand. */
export const sortArg = (): number => {
  touchSort([3, 1].sort())
  return 1
}

/** Was TSL-E301: same, with `Map#set` over primitive operands (nothing shared is stored). */
export const setArg = (): number => {
  touchSet(new Map<string, number>().set("a", 1))
  return 1
}

/** Control (stays accepted): a literal. */
export const literalArg = (): number => {
  touchLiteral({ n: 0 })
  return 1
}

/** Control (stays refused, TSL-E301): fresh storage around a shared value (55baac12): `touchWrap` writes `a`. */
export const wrapArg = (a: Item): number => {
  touchWrap({ inner: a })
  return a.n
}

/** Control (stays refused, TSL-E301): a conditional with a shared arm. */
export const condSharedArg = (c: boolean, xs: number[]): number => {
  touchCondShared(c ? xs : [0])
  return xs.length
}

/** Control (stays refused, TSL-E301): a cast of a shared value. */
export const castSharedArg = (xs: number[]): number => {
  touchCastShared(xs as number[])
  return xs.length
}

/** Control (stays refused, TSL-E301): the fresh copy holds its source's elements. */
export const sliceHoldsArg = (xs: Item[]): number => {
  touchSlice(xs.slice())
  return xs.length
}

/** Control (stays refused, TSL-E301): `Map#set` returns the fresh map, which now HOLDS the shared `a`. */
export const mapSetHoldsArg = (a: Item): number => {
  touchMapSet(new Map<string, Item>().set("k", a))
  return a.n
}

/** Control (stays refused, TSL-E301): `fill` stores the shared `a` into the fresh array. */
export const fillHoldsArg = (a: Item): number => {
  touchFill([{ n: 0 }].fill(a))
  return a.n
}

/** Control (stays refused, TSL-E301): `concat` copies the shared `a` into the fresh array. */
export const concatHoldsArg = (a: number[], b: number[]): number => {
  touchConcat([b].concat([a]))
  return a.length
}
