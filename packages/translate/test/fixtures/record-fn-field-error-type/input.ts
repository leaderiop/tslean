// T-OUT-11 (C10.8): a function that applies, passes on or returns a function value read from a record field. The shape
// of the record is a plain `structure`, so its function-typed field is `n -> JsResult TslValue _`; the reader meets that
// type, so its own error type is `TslValue` (it is not generic in `ε`). The entry points the Lean test runs take numbers
// only (the record is built inside, so every case goes through the front end).
export type Fn = (n: number) => number

export interface Holder {
  readonly g: Fn
  readonly k: number
}

export interface MaybeHolder {
  readonly g?: Fn
  readonly k: number
}

export type Fns = ReadonlyArray<Fn>

export interface Aliased {
  readonly fs: Fns
}

export interface Named {
  readonly m: ReadonlyMap<string, Fn>
}

export interface Last {
  readonly a: number
  readonly z: Fn
}

export interface Many {
  readonly fs: ReadonlyArray<Fn>
}

export interface Pair {
  readonly t: readonly [Fn, number]
}

export interface Nested {
  readonly h: Holder
}

const dbl = (n: number): number => n * 2
const inc = (n: number): number => n + 1
const thrower = (n: number): number => {
  if (n < 0) throw 7
  return n
}

// ---- the readers --------------------------------------------------------------------------------------------------------------
export const viaLocal = (o: Holder, n: number): number => {
  const g = o.g
  return g(n)
}
export const viaTypedLocal = (o: Holder, n: number): number => {
  const h: Fn = o.g
  return h(n) + 1
}
export const viaOptional = (o: MaybeHolder, n: number): number => {
  const g = o.g
  return g === undefined ? -1 : g(n)
}
export const viaOptionalEarly = (o: MaybeHolder, n: number): number => {
  const g = o.g
  if (g === undefined) return -2
  return g(n)
}
export const viaMap = (o: Holder, xs: ReadonlyArray<number>): ReadonlyArray<number> => xs.map(o.g)
export const viaLambdaMap = (o: Holder, xs: ReadonlyArray<number>): ReadonlyArray<number> => {
  const g = o.g
  return xs.map((x) => g(x) + o.k)
}
export const returned = (o: Holder): Fn => o.g
export const returnedLocal = (o: Holder): Fn => {
  const g = o.g
  return g
}
export const viaNested = (o: Nested, n: number): number => {
  const g = o.h.g
  return g(n)
}
export const viaClosure = (o: Holder, n: number): number => {
  const run = (m: number): number => {
    const g = o.g
    return g(m)
  }
  return run(n) + run(n + 1)
}
export const viaLoop = (o: Holder, n: number): number => {
  let sum = 0
  for (let i = 0; i < n; i++) {
    const g = o.g
    sum += g(i)
  }
  return sum
}
// A reader that reads the field and also throws itself.
export const viaThrowing = (o: Holder, n: number): number => {
  if (n > 1000) throw 9
  const g = o.g
  return g(n)
}
// A caller of a reader: the closure of the program.
export const callsReader = (o: Holder, n: number): number => viaLocal(o, n) + 1
export const callsReaderTwice = (o: Holder, n: number): number => callsReader(o, n) + callsReader(o, n + 1)
// A callee that throws, called through the field.
export const viaThrowingField = (o: Holder, n: number): number => {
  const g = o.g
  return g(n)
}

// An array and a tuple of functions held by a record.
export const manyFirst = (o: Many, n: number): number => {
  const f = o.fs[0]
  return f === undefined ? -1 : f(n)
}
export const manyLoop = (o: Many, n: number): number => {
  let sum = 0
  for (const f of o.fs) sum += f(n)
  return sum
}
export const pairFirst = (o: Pair, n: number): number => {
  const f = o.t[0]
  return f(n)
}

// A field whose type reaches a function through an alias, and through a map: the read alone meets the `TslValue` field.
export const viaAliased = (o: Aliased, n: number): number => {
  const fs = o.fs
  const f = fs[0]
  return f === undefined ? -1 : f(n)
}
export const viaMapField = (o: Named): ReadonlyMap<string, Fn> => o.m

// ---- the other direction: a function typed under the function's own error type is written into a field ---------------------------
export const storeParam = (f: Fn, n: number): Holder => ({ g: f, k: n })
export const storeParamLambda = (f: Fn, n: number): Holder => ({ g: (x) => f(x) + n, k: 1 })
export const storeTypedLocal = (n: number): Holder => {
  const h: Fn = (x) => x + n
  return { g: h, k: 1 }
}
export const storeInferredLocal = (n: number): Holder => {
  const h = (x: number): number => {
    const y = x + n
    return y * 2
  }
  return { g: h, k: 1 }
}
export const storeTernary = (f: Fn, n: number): Holder => ({ g: n > 0 ? f : dbl, k: 1 })
export const storeUpdate = (o: Holder, f: Fn): Holder => ({ ...o, g: f })
export const callsStore = (f: Fn, n: number): number => storeParam(f, n).k + 1
// A local function CALLED to give a number written into a field is not a function written into it.
export const buildsFromCall = (f: Fn, n: number): Holder => ({ g: dbl, k: f(n) })
// Not a function typed under the function's own error type: a lambda that closes over numbers only, a module function.
export const storeLambda = (n: number): Holder => ({ g: (x) => x + n, k: 1 })
export const storeModuleFn = (n: number): Holder => ({ g: inc, k: n })
export const storeIntoArray = (f: Fn): ReadonlyArray<Fn> => [f, dbl]

// ---- module constants -------------------------------------------------------------------------------------------------------------
// (A constant that names a module function is emitted before it: T-OUT-13, so the values here are lambdas, and the lambda
// is the last field of its record: a lambda that needs a `do` block before another field does not parse as a constant.)
export const HOLDER: Last = { a: 1, z: (x) => x }
// A constant of a function type is `_ → JsResult ε _` with an auto-bound `ε`: one that reads a field is typed under `TslValue`,
// and so is everything that reads it.
export const FROM_FIELD: Fn = HOLDER.z
export const CHAINED: Fn = FROM_FIELD
export const FIELDS: ReadonlyArray<Fn> = [HOLDER.z, HOLDER.z]
export const MAKE: (f: Fn) => Holder = (f) => ({ g: f, k: 1 })
export const PLAIN: Fn = (x) => x * 2
export const viaFromField = (n: number): number => FROM_FIELD(n)
export const viaChained = (n: number): number => CHAINED(n) + 1
export const viaFields = (n: number): number => {
  const f = FIELDS[1]
  return f === undefined ? -1 : f(n)
}
export const viaMake = (n: number): number => {
  const h = MAKE((x) => x)
  const g = h.g
  return g(n)
}
export const viaPlain = (n: number): number => PLAIN(n)

// A caller of a thrower is a TslValue function with no record in sight (the thrown-value closure, unchanged).
export const callsThrower = (n: number): number => thrower(n) + 1

// ---- the controls: no function-typed field is read -------------------------------------------------------------------------------
export const readsOther = (o: Holder, n: number): number => o.k + n
export const noRecord = (n: number): number => n * 3
export const buildsOnly = (n: number): Holder => ({ g: dbl, k: n })

// ---- the entry points ----------------------------------------------------------------------------------------------------------
export const localDbl = (n: number): number => viaLocal({ g: dbl, k: 0 }, n)
export const typedLocalInc = (n: number): number => viaTypedLocal({ g: inc, k: 0 }, n)
export const optionalPresent = (n: number): number => viaOptional({ g: dbl, k: 0 }, n)
export const optionalAbsent = (n: number): number => viaOptional({ k: 0 }, n)
export const earlyPresent = (n: number): number => viaOptionalEarly({ g: inc, k: 0 }, n)
export const earlyAbsent = (n: number): number => viaOptionalEarly({ k: 0 }, n)
export const mapDbl = (n: number): ReadonlyArray<number> => viaMap({ g: dbl, k: 0 }, [n, n + 1, 3])
export const lambdaMapDbl = (n: number): ReadonlyArray<number> => viaLambdaMap({ g: dbl, k: 5 }, [n, 1])
export const returnedApplied = (n: number): number => {
  const f = returned({ g: inc, k: 0 })
  return f(n)
}
export const returnedLocalApplied = (n: number): number => {
  const f = returnedLocal({ g: dbl, k: 0 })
  return f(n)
}
export const nestedDbl = (n: number): number => viaNested({ h: { g: dbl, k: 0 } }, n)
export const closureDbl = (n: number): number => viaClosure({ g: dbl, k: 0 }, n)
export const loopInc = (n: number): number => viaLoop({ g: inc, k: 0 }, n)
export const throwingOk = (n: number): number => viaThrowing({ g: dbl, k: 0 }, n)
export const throwingThrows = (n: number): number => viaThrowing({ g: dbl, k: 0 }, n + 2000)
export const fieldThrows = (n: number): number => viaThrowingField({ g: thrower, k: 0 }, n)
export const callerOfReader = (n: number): number => callsReaderTwice({ g: dbl, k: 0 }, n)
export const otherRead = (n: number): number => readsOther({ g: dbl, k: 4 }, n)
export const plain = (n: number): number => noRecord(n)
export const builtApplied = (n: number): number => {
  const h = buildsOnly(n)
  return h.k + 1
}
export const manyFirstApplied = (n: number): number => manyFirst({ fs: [dbl, inc] }, n)
export const manyEmpty = (n: number): number => manyFirst({ fs: [] }, n)
export const manyLoopApplied = (n: number): number => manyLoop({ fs: [dbl, inc, dbl] }, n)
export const pairFirstApplied = (n: number): number => pairFirst({ t: [inc, 1] }, n)
export const storedParam = (n: number): number => {
  const h = storeParam(inc, n)
  const g = h.g
  return g(n) + h.k
}
export const storedParamLambda = (n: number): number => {
  const h = storeParamLambda(dbl, n)
  const g = h.g
  return g(n)
}
export const storedTypedLocal = (n: number): number => {
  const g = storeTypedLocal(n).g
  return g(1)
}
export const storedInferredLocal = (n: number): number => {
  const g = storeInferredLocal(n).g
  return g(1)
}
export const storedTernary = (n: number): number => {
  const g = storeTernary(inc, n).g
  return g(10)
}
export const storedUpdate = (n: number): number => {
  const g = storeUpdate({ g: dbl, k: 0 }, inc).g
  return g(n)
}
export const storedViaCaller = (n: number): number => callsStore(dbl, n)
export const storedLambda = (n: number): number => {
  const g = storeLambda(n).g
  return g(2)
}
export const storedModuleFn = (n: number): number => {
  const h = storeModuleFn(n)
  const g = h.g
  return g(h.k)
}
export const storedIntoArray = (n: number): number => {
  const fs = storeIntoArray(inc)
  const g = fs[0]
  return g === undefined ? -1 : g(n)
}
export const aliasedApplied = (n: number): number => viaAliased({ fs: [inc] }, n)
export const buildsFromCallApplied = (n: number): number => {
  const h = buildsFromCall(inc, n)
  return h.k
}
export const callsThrowerApplied = (n: number): number => callsThrower(n)

// ---- a DECLARED thrown type does not escape it: the field is `_ -> JsResult TslValue _` whatever the function throws -----------------
export interface Err {
  readonly _tag: "Err"
  readonly code: number
}
export const typedRead = (o: Holder, n: number): number => {
  const g = o.g
  if (n < 0) throw { _tag: "Err", code: n } as Err
  return g(n)
}
export const typedStore = (f: Fn, n: number): number => {
  if (n < 0) throw { _tag: "Err", code: n } as Err
  const o: Holder = { g: f, k: 0 }
  return n + o.k
}
export const typedPlain = (n: number): number => {
  if (n < 0) throw { _tag: "Err", code: n } as Err
  return n
}
export const typedReadApplied = (n: number): number => typedRead({ g: dbl, k: 0 }, n)
export const typedStoreApplied = (n: number): number => typedStore(dbl, n)
export const typedCaught = (n: number): number => {
  try {
    return typedReadApplied(n)
  } catch (e) {
    return -1
  }
}
