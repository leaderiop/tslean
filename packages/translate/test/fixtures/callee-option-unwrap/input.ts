// T-FLOW-17 (C01.13): a call whose callee has an Option type. Every function is type-valid TypeScript; the entry points the
// Lean test runs take numbers only (the function-valued data is built inside, so every case goes through the front end).
export interface Rec {
  readonly n: number
}

export interface Wide {
  readonly n: number
  readonly m: number
}

export type Fn = (n: number) => number

const dbl = (n: number): number => n * 2
const inc = (n: number): number => n + 1
const recN = (r: Rec): number => r.n + 100
const thrower = (n: number): number => {
  if (n < 0) throw 7
  return n
}

// ---- the seven forms of the T-FLOW-15 sweep, each with the callee present and absent ------------------------------------
// (1) a local from an index read
export const viaIndex = (gs: ReadonlyArray<Fn>, i: number, n: number): number => {
  const g = gs[i]
  return g === undefined ? -1 : g(n)
}
export const indexPresent = (n: number): number => viaIndex([dbl, inc], 1, n)
export const indexAbsent = (n: number): number => viaIndex([dbl, inc], 2, n)
// (2) a local from `Map#get`
export const viaMapGet = (m: ReadonlyMap<string, Fn>, k: string, n: number): number => {
  const g = m.get(k)
  return g === undefined ? -1 : g(n)
}
const fnMap = (): ReadonlyMap<string, Fn> => new Map<string, Fn>([["d", dbl]])
export const mapPresent = (n: number): number => viaMapGet(fnMap(), "d", n)
export const mapAbsent = (n: number): number => viaMapGet(fnMap(), "z", n)
// (3) a local from `find`
export const viaFind = (gs: ReadonlyArray<Fn>, t: number, n: number): number => {
  const g = gs.find((h) => h(1) > t)
  if (g === undefined) return -1
  return g(n)
}
export const findPresent = (n: number): number => viaFind([inc, dbl], 1, n)
export const findAbsent = (n: number): number => viaFind([inc, dbl], 5, n)
// (4) a local from a property. A function-typed record field has the error type `TslValue` in Lean (a shape cannot be
// generic in `ε`), so the reader's own error type is `TslValue` too (T-OUT-11), without any `throw`.
export const viaProperty = (o: { readonly g?: Fn }, n: number): number => {
  const g = o.g
  return g === undefined ? -1 : g(n)
}
export const propertyPresent = (n: number): number => viaProperty({ g: dbl }, n)
export const propertyAbsent = (n: number): number => viaProperty({}, n)
// (5) an optional parameter
export const viaParameter = (g: Fn | undefined, n: number): number => (g === undefined ? -1 : g(n))
export const paramPresent = (n: number): number => viaParameter(dbl, n)
export const paramAbsent = (n: number): number => viaParameter(undefined, n)
// (6) a `for…of` binding over `(F | undefined)[]`
export const viaForOf = (gs: ReadonlyArray<Fn | undefined>, n: number): number => {
  let sum = 0
  for (const g of gs) {
    if (g !== undefined) sum = sum + g(n)
  }
  return sum
}
export const forOfMixed = (n: number): number => viaForOf([dbl, undefined, inc], n)
export const forOfNone = (n: number): number => viaForOf([undefined, undefined], n)
// (7) a module constant `T | undefined`
const ENABLED: boolean = true
// (The lambdas are pure terms: a constant whose initialiser needs a `do` block is several lines in one declaration, which
// the translator's line bookkeeping for the later declarations does not follow, a gap of its own.)
const CONSTANT: Fn | undefined = ENABLED ? (n: number): number => n : undefined
const ABSENT: Fn | undefined = ENABLED ? undefined : (n: number): number => n
export const viaConstant = (n: number): number => (CONSTANT === undefined ? -1 : CONSTANT(n))
export const viaAbsentConstant = (n: number): number => (ABSENT === undefined ? -1 : ABSENT(n))
// The constant narrowed and passed on (not called): the unwrap of a narrowed variable, on a constant.
export const constantPassed = (n: number): number => (CONSTANT === undefined ? -1 : apply(CONSTANT, n))
export const absentPassed = (n: number): number => (ABSENT === undefined ? -1 : apply(ABSENT, n))

// ---- other spellings of the same type ---------------------------------------------------------------------------------
export const viaNull = (g: Fn | null, n: number): number => (g === null ? -1 : g(n))
export const nullPresent = (n: number): number => viaNull(inc, n)
export const nullAbsent = (n: number): number => viaNull(null, n)
export type MaybeFn = Fn | undefined
export const viaAlias = (g: MaybeFn, n: number): number => (g === undefined ? -1 : g(n))
export const aliasPresent = (n: number): number => viaAlias(inc, n)
export const aliasAbsent = (n: number): number => viaAlias(undefined, n)
// A type that is both `null` and `undefined` has no Lean carrier (TSL-E123): it never reaches an optional callee.
export const viaBoth = (g: Fn | null | undefined, n: number): number => (g === null || g === undefined ? -1 : g(n))
export const optBoth = (g: Fn | null | undefined, n: number): number | undefined => g?.(n)

// A local initialised by a conditional, and a lambda parameter.
export const localCond = (n: number): number => {
  const g = n > 0 ? dbl : undefined
  return g === undefined ? -1 : g(n)
}
export const lambdaParam = (n: number): ReadonlyArray<number> => [dbl, undefined, inc].map((h) => (h === undefined ? 0 : h(n)))
// The callee is passed on.
export const apply = (g: Fn, n: number): number => g(n)
export const passOn = (g: Fn | undefined, n: number): number => (g === undefined ? -1 : apply(g, n))
export const passOnPresent = (n: number): number => passOn(dbl, n)
export const passOnAbsent = (n: number): number => passOn(undefined, n)

// ---- narrowing shapes -------------------------------------------------------------------------------------------------
export const earlyReturn = (g: Fn | undefined, n: number): number => {
  if (g === undefined) return -1
  return g(n) + g(n + 1)
}
export const earlyPresent = (n: number): number => earlyReturn(dbl, n)
export const earlyAbsent = (n: number): number => earlyReturn(undefined, n)
export const neNarrow = (g: Fn | undefined, n: number): number => {
  if (g !== undefined) {
    return g(n)
  }
  return -2
}
export const nePresent = (n: number): number => neNarrow(inc, n)
export const neAbsent = (n: number): number => neNarrow(undefined, n)
export const truthy = (g: Fn | undefined, n: number): number => (g ? g(n) : -3)
export const truthyPresent = (n: number): number => truthy(dbl, n)
export const truthyAbsent = (n: number): number => truthy(undefined, n)
export const andCall = (g: Fn | undefined, n: number): number | undefined => g && g(n)
export const andPresent = (n: number): number | undefined => andCall(dbl, n)
export const andAbsent = (n: number): number | undefined => andCall(undefined, n)
// Which nil the absent callee gives: 1 `null`, 2 `undefined`, 0 neither.
export const nilOf = (r: number | null | undefined): number => (r === null ? 1 : r === undefined ? 2 : 0)
export const andNullCall = (g: Fn | null, n: number): number | null => g && g(n)
export const andNull = (n: number): number | null => andNullCall(null, n)
export const andNullAsked = (n: number): number => { const r = andNullCall(null, n); return r === null ? 1 : r === undefined ? 2 : 0 }
export const andUndefinedAsked = (n: number): number => { const r = andCall(undefined, n); return r === null ? 1 : r === undefined ? 2 : 0 }
export const andPresentAsked = (n: number): number => { const r = andNullCall(dbl, n); return r === null ? 1 : r === undefined ? 2 : 0 }
export const andBothNull = (n: number): number => nilOf(andNullCall(null, n))
export const andBothUndefined = (n: number): number => nilOf(andCall(undefined, n))

// ---- a record argument that needs widening: the unwrapped callee's parameter type is the target ---------------------------
// The argument is fresh (a `Wide` built at the call): `g`'s body is not in the program, so handing it a record another name
// holds is refused by R-External (T-P3-10, TSL-E309; `viaRecordShared` in refused.ts).
export const viaRecord = (g: ((r: Rec) => number) | undefined, n: number, m: number): number => (g === undefined ? -1 : g({ ...{ n, m } }))
export const recPresent = (n: number, m: number): number => viaRecord(recN, n, m)
export const recAbsent = (n: number, m: number): number => viaRecord(undefined, n, m)

// ---- a call whose own argument or callee context holds another optional callee ---------------------------------------------
export const nested = (g: Fn | undefined, h: Fn | undefined, n: number): number => (g === undefined || h === undefined ? -1 : g(h(n)))
export const nestedBoth = (n: number): number => nested(dbl, inc, n)
export const nestedOne = (n: number): number => nested(dbl, undefined, n)
export const twice = (g: Fn | undefined, n: number): number => (g === undefined ? -1 : g(g(n)))
export const twicePresent = (n: number): number => twice(dbl, n)
export const twiceAbsent = (n: number): number => twice(undefined, n)

// ---- in a closure, a loop and a try ------------------------------------------------------------------------------------------
export const inClosure = (g: Fn | undefined, xs: ReadonlyArray<number>): ReadonlyArray<number> => xs.map((x) => (g === undefined ? 0 : g(x)))
export const closurePresent = (n: number): ReadonlyArray<number> => inClosure(dbl, [n, n + 1])
export const closureAbsent = (n: number): ReadonlyArray<number> => inClosure(undefined, [n, n + 1])
export const inLoop = (g: Fn | undefined, k: number): number => {
  let acc = 0
  for (let i = 0; i < k; i++) {
    if (g !== undefined) acc = acc + g(i)
  }
  return acc
}
export const loopPresent = (k: number): number => inLoop(inc, k)
export const loopAbsent = (k: number): number => inLoop(undefined, k)
export const inTry = (g: Fn | undefined, n: number): number => {
  try {
    return g === undefined ? -1 : g(n)
  } catch {
    return -9
  }
}
export const tryPresent = (n: number): number => inTry(thrower, n)
export const tryAbsent = (n: number): number => inTry(undefined, n)

// ---- a callee that throws, and a generic callee ------------------------------------------------------------------------------
export const throwing = (g: Fn | undefined, n: number): number => (g === undefined ? -1 : g(n))
export const throwPresent = (n: number): number => throwing(thrower, n)
export const throwAbsent = (n: number): number => throwing(undefined, n)
export const generic = <T>(g: ((t: T) => T) | undefined, t: T): T => (g === undefined ? t : g(t))
export const genericPresent = (n: number): number => generic(dbl, n)
export const genericAbsent = (n: number): number => generic(undefined, n)

// ---- an optional call: `g?.(x)` ----------------------------------------------------------------------------------------------
export const callOpt = (f: Fn | undefined, x: number): number | undefined => f?.(x)
export const optPresent = (x: number): number | undefined => callOpt(dbl, x)
export const optAbsent = (x: number): number | undefined => callOpt(undefined, x)
export const callOptDefault = (f: Fn | undefined, x: number): number => f?.(x) ?? -1
export const defaultPresent = (x: number): number => callOptDefault(dbl, x)
export const defaultAbsent = (x: number): number => callOptDefault(undefined, x)
export const callNarrowed = (f: Fn | undefined, x: number): number => {
  if (f !== undefined) return f(x)
  return -1
}
export const narrowedPresent = (x: number): number => callNarrowed(dbl, x)
export const narrowedAbsent = (x: number): number => callNarrowed(undefined, x)
export const callOptNull = (f: Fn | null, x: number): number | undefined => f?.(x)
export const optNullPresent = (x: number): number | undefined => callOptNull(inc, x)
export const optNullAbsent = (x: number): number | undefined => callOptNull(null, x)
// A callee that is present but already narrowed: the `?.` is a no-op.
export const optNarrowed = (f: Fn | undefined, x: number): number => (f === undefined ? -1 : f?.(x))
export const optNarrowedPresent = (x: number): number => optNarrowed(dbl, x)
// An optional call whose value is discarded.
export const stmtOpt = (f: Fn | undefined, n: number): number => {
  f?.(n)
  return n
}
export const stmtOptPresent = (n: number): number => stmtOpt(dbl, n)
export const stmtOptAbsent = (n: number): number => stmtOpt(undefined, n)
// A callee that cannot be nullish: the `?.` is a no-op.
export const optPlain = (x: number): number | undefined => dbl?.(x)
export const optLocal = (f: Fn, x: number): number | undefined => f?.(x)
export const optLocalPresent = (x: number): number | undefined => optLocal(inc, x)
// An optional callee whose result is itself optional: one `undefined`.
export const callOptOpt = (f: ((n: number) => number | undefined) | undefined, x: number): number | undefined => f?.(x)
export const optOptSome = (x: number): number | undefined => callOptOpt((n) => n + 1, x)
export const optOptNone = (x: number): number | undefined => callOptOpt(() => undefined, x)
export const optOptAbsent = (x: number): number | undefined => callOptOpt(undefined, x)
// Its argument is evaluated only when the callee is present: `thrower(n)` throws for a negative `n`.
export const optArgThrows = (f: Fn | undefined, n: number): number => f?.(thrower(n)) ?? -1
export const optArgThrowsAbsent = (n: number): number => optArgThrows(undefined, n)
export const optArgThrowsPresent = (n: number): number => optArgThrows(dbl, n)
// The arguments are evaluated left to right, the callee's presence decided first.
export const optTwoArgs = (f: ((a: number, b: number) => number) | undefined, a: number, b: number): number => f?.(thrower(a), thrower(b)) ?? -1
export const twoArgsPresent = (a: number, b: number): number => optTwoArgs((x, y) => x - y, a, b)
export const twoArgsAbsent = (a: number, b: number): number => optTwoArgs(undefined, a, b)
// An optional call in a closure and a loop.
export const optInClosure = (f: Fn | undefined, xs: ReadonlyArray<number>): ReadonlyArray<number> => xs.map((x) => f?.(x) ?? 0)
export const optClosurePresent = (n: number): ReadonlyArray<number> => optInClosure(dbl, [n, n + 1])
export const optClosureAbsent = (n: number): ReadonlyArray<number> => optInClosure(undefined, [n, n + 1])
export const optInLoop = (f: Fn | undefined, k: number): number => {
  let acc = 0
  for (let i = 0; i < k; i++) acc = acc + (f?.(i) ?? 100)
  return acc
}
export const optLoopPresent = (k: number): number => optInLoop(inc, k)
export const optLoopAbsent = (k: number): number => optInLoop(undefined, k)
// A record argument widened at an optional call (fresh, as `viaRecord`; `optRecordShared` in refused.ts is TSL-E309).
export const optRecord = (g: ((r: Rec) => number) | undefined, n: number, m: number): number => g?.({ ...{ n, m } }) ?? -1
export const optRecPresent = (n: number, m: number): number => optRecord(recN, n, m)
export const optRecAbsent = (n: number, m: number): number => optRecord(undefined, n, m)

// A callback that returns `void`, whose result is dropped, or `undefined`: both arms of the conditional are the
// absent value, and Lean has nothing to infer the payload type of the `Option` from (it is ascribed).
const boom = (n: number): void => {
  if (n > 0) throw 3
}
export const voidArg = (cb: ((n: number) => void) | undefined, n: number): number => {
  cb?.(n)
  return n + 10
}
export const voidArgPresent = (n: number): number => voidArg(boom, n)
export const voidArgAbsent = (n: number): number => voidArg(undefined, n)
export const voidNone = (cb: (() => void) | undefined): number => {
  cb?.()
  return 1
}
export const voidNonePresent = (n: number): number => voidNone(() => {})
export const voidNoneAbsent = (n: number): number => voidNone(undefined)
export const voidKept = (cb: (() => undefined) | undefined): number => {
  const r = cb?.()
  return r === undefined ? 1 : 2
}
export const voidKeptPresent = (n: number): number => voidKept(() => undefined)
export const voidKeptAbsent = (n: number): number => voidKept(undefined)

// ---- the model failure: a user type guard that lies narrows what is not there --------------------------------------------------
const lying = (g: Fn | undefined): g is Fn => true
export const hole = (g: Fn | undefined, n: number): number => (lying(g) ? g(n) : -1)
export const holePresent = (n: number): number => hole(dbl, n)
export const holeAbsent = (n: number): number => hole(undefined, n)
