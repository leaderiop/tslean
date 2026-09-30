/**
 * Fixtures for the ownership integration (T-P3-08): each wired pass refuses
 * its declaration through extraction, with a located diagnostic and a
 * `refused` outcome. The mutation shapes (TSL-E300/E301/E306/E307) are
 * refused at lowering today (TSL-E313/E314); the tests extract them with the
 * test-only `keepReceiverMutation` to show the passes still catch them.
 */

export interface Box {
  readonly n: number
}

export interface Rec {
  readonly id: string
}

// --- R-Identity, collection half (TSL-E304) --------------------------------

export const includesRecord = (xs: ReadonlyArray<Rec>, r: Rec): boolean => xs.includes(r)
export const indexOfRecord = (xs: ReadonlyArray<Rec>, r: Rec): number => xs.indexOf(r)
export const setOfRecords = (a: Rec, b: Rec): number => new Set([a, b]).size
/** A user of a refused declaration is refused in turn (TSL-E217). */
export const usesIncludesRecord = (xs: ReadonlyArray<Rec>, r: Rec): boolean => includesRecord(xs, r)
/** Controls: primitive membership. */
export const includesString = (xs: ReadonlyArray<string>, k: string): boolean => xs.includes(k)
export const setOfStrings = (a: string, b: string): number => new Set([a, b]).size

// --- R-LiveIteration over a fresh temporary (no finding) --------------------

/** `[...ys].sort()` writes a fresh copy, not the iterated array: accepted. */
export const sortedCopyInLoop = (xs: ReadonlyArray<number>, ys: ReadonlyArray<number>): number => {
  let total = 0
  for (const x of xs) {
    total = total + x + ([...ys].sort()[0] ?? 0)
  }
  return total
}

// --- R-Exact (TSL-E305): enforced since T-P3-11 ------------------------------

/** A first-position spread of a declared record: admitted under realm
 * assumption 6 (spec 007 §6), with a located reliance. */
export const spreadOfParam = (b: Box): Box => ({ ...b, n: 1 })
export const spreadOfLiteral = (): Box => ({ ...{ n: 0 }, n: 1 })
/** Relies on realm assumption 6 through `spreadOfParam`. */
export const usesSpreadOfParam = (b: Box): Box => spreadOfParam(b)
/** Reflection over a parameter: refused with TSL-E305, and its user with TSL-E217. */
export const keysOfBox = (b: Box): ReadonlyArray<string> => Object.keys(b)
export const usesKeysOfBox = (b: Box): number => keysOfBox(b).length

// --- mutation shapes (kept only with keepReceiverMutation) -----------------

/** R-Escape: stored into another value, then written. */
export const escapeThenPush = (): ReadonlyArray<ReadonlyArray<number>> => {
  const out: number[] = []
  const keep = [out]
  out.push(1)
  return keep
}

/** R-LiveIteration: the loop pushes onto the array it iterates. */
export const liveIteration = (): number => {
  const a = [1, 2]
  let n = 0
  for (const x of a) {
    if (x < 3) a.push(x + 3)
    n = n + 1
  }
  return n
}

/** R-UniqueParam: exported, unknown callers, mutates its parameter. */
export const touch = (xs: number[]): void => {
  xs.push(1)
}

/** R-ThrowPath: writes its parameter, then may throw. */
export interface Cell {
  n: number
}
const setThenCheck = (c: Cell, n: number): void => {
  c.n = n
  if (n < 0) throw "negative"
}
export const callsSetThenCheck = (n: number): number => {
  const c: Cell = { n: 0 }
  setThenCheck(c, n)
  return n
}

/** Control: a local builder moved out at the return. */
export const localBuilder = (): ReadonlyArray<number> => {
  const out: number[] = []
  out.push(1)
  return out
}

// --- thrown types (TSL-E240) through the same post-lowering refusal ----------

export const throwsTwo = (n: number): number => {
  if (n < 0) throw "a"
  if (n > 9) throw 42
  return n
}
export const callsThrowsTwo = (n: number): number => throwsTwo(n)

// --- clean controls ----------------------------------------------------------

export const plain = (b: Box): number => {
  const xs = [b.n, 2]
  return xs.length + b.n
}

/** A parameter REBINDING changes only the callee's binding: not a parameter
 * mutation (it was counted as one in the effect summary, and R-UniqueParam
 * then refused the exported function with TSL-E301 once wired). */
export const rebindParam = (x: number): number => {
  x = x + 1
  return x
}
export const rebindArrayParam = (xs: ReadonlyArray<number>): number => {
  xs = [...xs, 1]
  return xs.length
}
