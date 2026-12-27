/** T-P6-255: functions that a type predicate claims take a rest list where they are declared with one list, or the reverse, and constants
 * whose type says another way of calling than their initialiser. Each function is run in Node and compared with its emitted Lean: the
 * arguments of a call are given to the function as it is declared, whatever is claimed of it. */
type L = (xs: readonly unknown[]) => number
type R = (...xs: readonly unknown[]) => number
type RestAfter = (a: unknown, ...xs: readonly unknown[]) => number
type RestOptional = (a?: number, ...xs: readonly number[]) => number
type Two = (a: unknown, b: unknown) => number
type Pair = (a: number, xs: readonly unknown[]) => number
type PairRest = (a: number, ...xs: readonly unknown[]) => number
const isPairRest = (f: Pair, n: number): f is PairRest => n > 1
interface HoldsL { readonly f: L; readonly v: number }
interface HoldsR { readonly f: R; readonly v: number }
const isR = (f: L, n: number): f is R => n > 1
const takesL = (f: L): number => f([1, 2])
function assertR(f: L, n: number): asserts f is R { if (n < 2) throw new Error("no") }
const topList: L = (xs) => xs.length
const topOne: R = (x) => (typeof x === "number" ? 1 : 2)
const topNone: L = () => 3
const topOptional: RestOptional = (a, ...xs) => (a ?? 10) + xs.length
// Called while the module is made: the reference run of a constant gives its arguments in the same way.
const madeOfOne = topOne(1)
const madeOfList = isR(topList, 2) ? topList([1, 2, 3]) : 0
// Claimed to take a rest list, and given one list: what Node gives the list parameter.
export function listGiven(n: number): number { const f: L = (xs) => xs.length; if (isR(f, n)) return f([1, 2, 3]); return 0 }
export function notClaimed(n: number): number { const f: L = (xs) => xs.length; if (!isR(f, n)) return f([1, 2]); return 0 }
export function intersected(n: number): number { const f: L = (xs) => xs.length; const is = (a: L): a is R & { readonly q?: number } => n > 1; return is(f) ? f([1]) : 0 }
export function constantGiven(n: number): number { if (isR(topList, n)) return topList([1, 2]); return 0 }
export function assertedGiven(n: number): number { const f: L = (xs) => xs.length; if (n < 2) return 0; assertR(f, n); return f([1, 2]) }
export function prefixed(n: number): number { const f: L = (xs) => xs.length; const is = (a: L): a is L & RestAfter => n > 1; return is(f) ? f([1, 2]) : 0 }
export function pairGiven(n: number): number { const f: Pair = (a, xs) => a + xs.length; return isPairRest(f, n) ? f(1, [1, 2]) : 0 }
export function optionalGiven(n: number): number { const f: (a?: number, xs?: readonly unknown[]) => number = (a, xs) => (a ?? 5) + (xs === undefined ? 0 : xs.length); const is = (a: (a?: number, xs?: readonly unknown[]) => number): a is (a?: number, ...xs: readonly unknown[]) => number => n > 1; return is(f) ? f() + f(1) + f(1, [3, 4]) : 0 }
// Passed on where the declared type is taken.
export function passedBack(n: number): number { const f: L = (xs) => xs.length; return isR(f, n) ? takesL(f) : 0 }
// Claimed to be the nil, where the other way of calling is taken: a function that is there is no nil (`NIL_CLAIMS` in the test).
const takesOptional = (f: R | undefined): number => (f === undefined ? 7 : f([1], [2], [3]))
export function nilPassed(n: number): number { const f: L | undefined = n === 3 ? (xs) => xs.length : undefined; const is = (a: L | undefined): a is undefined => n > 1; return is(f) ? takesOptional(f) : 0 }
export function nilNamed(n: number): number { const f: L | undefined = n === 3 ? (xs) => xs.length : undefined; const is = (a: L | undefined): a is undefined => n > 1; if (is(f)) { const g: R | undefined = f; return takesOptional(g) } return 0 }
// Used for something else.
export function otherField(n: number): number { const h: HoldsL = { f: (x) => x.length, v: 1 }; const is = (a: HoldsL): a is HoldsR => n > 1; return is(h) ? h.v : 0 }
// Declared with a rest list, and claimed to take the same arguments one by one.
export function restTwo(n: number): number { const f: R = (...xs) => xs.length; const is = (a: R): a is Two & R => n > 1; if (is(f)) return f(1, 2); return 0 }
export function sameRest(n: number): number { const f: R = (...xs) => xs.length; const is = (a: R): a is R & ((...xs: readonly unknown[]) => 2) => n > 1; return is(f) ? f(1, 2) : 0 }
// A constant whose initialiser takes one parameter where its type says a rest list, and calls that omit an optional parameter before one.
export function oneGiven(n: number): number { return topOne(1) + n }
export function constantsMade(n: number): number { return madeOfOne + 10 * madeOfList + n }
export function optionalOmitted(n: number): number { return topOptional() + topOptional(n) + topOptional(n, 1, 2) }
// Called as it is declared.
export function argumentCalls(n: number): number { const f: L = (xs) => xs.length; return isR(f, n) ? f([f([1]), f([2, 3]), n]) : 0 }
export function plain(n: number): number { const f: L = (xs) => xs.length; if (n > 1) return f([1, 2]); return 0 }
export function plainRest(n: number): number { const f: R = (...xs) => xs.length; return n > 1 ? f() : f([1, 2]) + f(1, 2) }
// An argument past the last parameter is evaluated and dropped (T-P6-262).
export function listAndMore(n: number): number { const f: L = (xs) => xs.length; if (isR(f, n)) return f([1, 2, 3], 4); return 0 }
export function oneGivenTwo(n: number): number { return topOne(1, 2) + n }
export function noneGiven(n: number): number { return topNone([1, 2]) + n }
const failing = (n: number): number => { if (n === 2) throw new Error("two"); return n }
export function extraRuns(n: number): number { const f: L = (xs) => xs.length; try { return isR(f, n) ? f([1, 2], failing(n)) : 0 } catch { return 9 } }
