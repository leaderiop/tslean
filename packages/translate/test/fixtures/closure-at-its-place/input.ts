// T-P6-722: a closure stands in a place that wants a type: a field, an argument, an element, a result, a branch. `make…` builds
// it (Lean compiles the definition); `…Read` calls what was built, so that Node and Lean can be compared.
export type F = () => number
export interface One { readonly get: F }
export interface Maybe { readonly get?: F }
export interface Many { readonly all: readonly F[] }
export interface Two { readonly two: readonly [F, F] }
export interface ByName { readonly by: ReadonlyMap<string, F> }
export interface Outer { readonly inner: One }
export interface Maker { readonly make: (n: number) => F }

const later = (n: number): F => () => n
const thrower = (n: number): F => () => {
  if (n > 1) throw 7
  return n
}
const deep = (n: number): ((m: number) => F) => (m) => () => n + m
const many = (n: number): readonly F[] => [() => n, () => n + 1]
const maybe = (n: number): F | undefined => (n > 0 ? () => n : undefined)

const read = (o: One): number => {
  const g = o.get
  return g()
}
const readMaybe = (o: Maybe): number => {
  const g = o.get
  return g === undefined ? -1 : g()
}
const sum = (fs: readonly F[]): number => {
  let t = 0
  for (const f of fs) t = t * 10 + f()
  return t
}
const readMade = (o: Maker): number => {
  const make = o.make
  const g = make(5)
  return g()
}

// ---- a field takes what a call gives
export const makeField = (n: number): One => ({ get: later(n) })
export const makeThrower = (n: number): One => ({ get: thrower(n) })
export const makeMaybe = (n: number): Maybe => ({ get: later(n) })
export const makeFromMaybe = (n: number): Maybe => {
  const m = maybe(n)
  return m === undefined ? {} : { get: m }
}
export const makeNested = (n: number): Outer => ({ inner: { get: later(n) } })
export const makeNestedCall = (n: number): Outer => ({ inner: makeField(n) })
export const makeSpread = (n: number, o: One): One => ({ ...o, get: later(n) })
export const makeCurriedStep = (n: number): One => {
  const d = deep(n)
  const e = d(1)
  return { get: e }
}
export const makeOrElse = (n: number): One => ({ get: maybe(n) ?? later(9) })
export const makeMaker = (n: number): Maker => ({ make: deep(n) })
export const makeMakerOfModule = (): Maker => ({ make: later })
export const makeMakerInLambda = (n: number): Maker => ({ make: (m) => later(n + m) })
// ---- an element
export const makeMany = (n: number): Many => ({ all: many(n) })
export const makeManyOfCalls = (n: number): Many => ({ all: [later(n), () => 1] })
export const makeMapped = (ns: readonly number[]): Many => ({ all: ns.map(later) })
export const makeMappedInLambda = (ns: readonly number[]): Many => ({ all: ns.map((n) => later(n)) })
export const makeMappedLocal = (ns: readonly number[]): Many => {
  const all = ns.map(later)
  return { all }
}
export const makeTwo = (n: number): Two => ({ two: [later(n), () => 2] })
export const makeByName = (n: number): ByName => ({ by: new Map([["a", later(n)]]) })
export const makeElement = (n: number): One => ({ get: many(n)[1]! })
// ---- a branch, a captured name
export const makeChoice = (n: number): One => ({ get: n > 1 ? later(n) : () => 0 })
export const makeChoiceLocal = (n: number): One => {
  const g = n > 1 ? later(n) : () => 0
  return { get: g }
}
export const makeCaptured = (n: number): One => {
  const g = later(n)
  return { get: () => g() + 1 }
}

// ---- the same, called
export const fieldRead = (n: number): number => read(makeField(n))
export const throwerRead = (n: number): number => read(makeThrower(n))
export const throwerCaught = (n: number): number => {
  const o = makeThrower(n)
  try {
    return read(o)
  } catch {
    return -1
  }
}
export const maybeRead = (n: number): number => readMaybe(makeMaybe(n)) + readMaybe(makeFromMaybe(n))
export const nestedRead = (n: number): number => read(makeNested(n).inner) + read(makeNestedCall(n).inner)
export const spreadRead = (n: number): number => read(makeSpread(n, makeField(1)))
export const curriedRead = (n: number): number => read(makeCurriedStep(n))
export const orElseRead = (n: number): number => read(makeOrElse(n))
export const makerRead = (n: number): number => readMade(makeMaker(n)) + readMade(makeMakerOfModule()) + readMade(makeMakerInLambda(n))
export const manyRead = (n: number): number => sum(makeMany(n).all) + sum(makeManyOfCalls(n).all)
export const mappedRead = (n: number): number => sum(makeMapped([n, 1]).all) + sum(makeMappedInLambda([n, 2]).all) + sum(makeMappedLocal([n, 3]).all)
export const twoRead = (n: number): number => {
  const [a, b] = makeTwo(n).two
  return a() * 10 + b()
}
export const byNameRead = (n: number): number => {
  const g = makeByName(n).by.get("a")
  return g === undefined ? -1 : g()
}
export const elementRead = (n: number): number => read(makeElement(n))
export const choiceRead = (n: number): number => read(makeChoice(n)) + read(makeChoiceLocal(n))
export const capturedRead = (n: number): number => read(makeCaptured(n))

// ---- a local takes a function that gives functions
export const eitherMaker = (n: number): number => {
  const f = later(n)
  const a = () => () => 1
  const b = () => f
  const h = n > 1 ? a : b
  const g = h()
  return g()
}
export const makerOfMakers = (n: number): number => {
  const a = () => () => () => n
  const b = a()
  const c = b()
  return c()
}
export const listOfMakers = (n: number): number => {
  const fs = [() => () => n, () => later(n)]
  let t = 0
  for (const f of fs) {
    const g = f()
    t = t * 10 + g()
  }
  return t
}
export const storedMaker = (n: number): number => {
  let g = () => () => 0
  if (n > 1) g = () => later(n)
  const h = g()
  return h()
}
export const neverCalled = (n: number): number => {
  const g = () => () => n
  const h = [g]
  return h.length
}
export const argument = (n: number): number => {
  const take = (g: F): number => g()
  return take(later(n))
}
export const argumentMaker = (n: number): number => {
  const take = (g: () => F): number => {
    const h = g()
    return h()
  }
  return take(() => later(n))
}
export const inTryAndAfter = (n: number): number => {
  const g = () => thrower(n)
  let t = 0
  try {
    const h = g()
    t = h()
  } catch {
    t = -1
  }
  const k = g()
  return t + k()
}
const makeResult = (n: number): F => {
  const g = later(n)
  return g
}
export const resultRead = (n: number): number => {
  const g = makeResult(n)
  return g()
}
// A lambda in a field has locals of its own, and one that nothing reads.
export const makeLocalsOfALambda = (n: number): One => ({
  get: () => {
    const g = later(n)
    const unread = () => 3
    return g()
  },
})
export const localsOfALambdaRead = (n: number): number => read(makeLocalsOfALambda(n))
export const makeUnreadInALambda = (n: number): One => ({
  get: () => {
    const unread = () => 3
    return n
  },
})
export const unreadInALambdaRead = (n: number): number => read(makeUnreadInALambda(n))
// Neither puts a closure of its own block into the field, so both take the error type of their caller.
const double = (n: number): number => n * 2
export interface Counted { readonly get: F; readonly n: number }
export const plainCall = (n: number): Counted => ({ get: () => double(n), n: double(n) })
export const plainMap = (ns: readonly number[]): Counted => ({ get: () => ns.map(double).length, n: 0 })
export const iterated = (n: number): number => {
  let t = 0
  for (const f of [() => () => n, () => () => 1]) t = t + 1
  return t
}

// ---- a library function is handed the name of one that gives a closure: in a choice, in a cast, after a `??`
// (`externals.ts` has the library functions that are externals)
type Mk = (n: number) => F
const next = (n: number): F => () => n + 1
export const makeMappedChoice = (ns: readonly number[], up: boolean): Many => ({ all: ns.map(up ? next : later) })
export const makeMappedCast = (ns: readonly number[]): Many => ({ all: ns.map(later as Mk) })
export const makeMappedOrElse = (ns: readonly number[], k: Mk | undefined): Many => ({ all: ns.map(k ?? next) })
// Only one side is a name; the other is a lambda, which has the type of its place.
export const makeMappedThen = (ns: readonly number[], up: boolean): Many => ({ all: ns.map(up ? next : (n) => () => n) })
export const makeMappedElse = (ns: readonly number[], up: boolean): Many => ({ all: ns.map(up ? (n) => () => n : later) })
export const oneSideRead = (n: number): number =>
  sum(makeMappedThen([n], n > 1).all) + sum(makeMappedElse([n], n > 1).all)
export const handedNameRead = (n: number): number =>
  sum(makeMappedChoice([n, 1], n > 1).all) + sum(makeMappedCast([n, 2]).all) + sum(makeMappedOrElse([n], undefined).all)
// ---- a function that throws a record of its own gives the closure
const refusing = (n: number): F => {
  if (n > 3) throw { code: n }
  return () => n
}
export const makeFromRefusing = (n: number): One => ({ get: refusing(n) })
export const refusingRead = (n: number): number => read(makeFromRefusing(n))
export const refusingCaught = (n: number): number => {
  try {
    const g = refusing(n)
    return g()
  } catch {
    return -1
  }
}
// ---- an empty list of closures, and constants
export const makeEmpty = (n: number): Many => (n > 1 ? { all: [] } : { all: [later(n)] })
export const emptyRead = (n: number): number => sum(makeEmpty(n).all)
export const emptyConstant: Many = { all: [] }
export const mappedConstant: Many = { all: [1, 2].map((n) => () => n) }
export const constantsRead = (n: number): number => sum(emptyConstant.all) + sum(mappedConstant.all) + n
export const plainList = (n: number): Many => ({ all: [() => n, () => 2] })
// It throws a record and gives no function: the record stays its error type.
const refusingNumber = (n: number): number => {
  if (n > 3) throw { code: n }
  return n
}
// Nothing here meets a field, so the record stays the error type of all of it, the closures too.
const refusingAlone = (n: number): F => {
  if (n > 3) throw { code: n }
  return () => refusingNumber(n)
}
const takesClosure = (f: F): number => {
  const n = f()
  return refusingNumber(n)
}
const alone = (n: number): number => {
  try {
    const f = refusingAlone(n)
    return f() + refusingNumber(n) + takesClosure(refusingAlone(n))
  } catch {
    return -1
  }
}
// ---- what the block of a field calls beside it throws a record too
export interface Refusal { readonly _tag: "Refusal"; readonly n: number }
const refusal = (n: number): Refusal => ({ _tag: "Refusal", n })
const checked = (n: number): number => {
  if (n > 3) throw refusal(n)
  return n
}
const checkedMaker = (n: number): F => {
  if (n > 4) throw refusal(n)
  return () => checked(n)
}
const checkedOne = (n: number): One => {
  if (n > 3) throw refusal(n)
  return { get: () => n }
}
const checkedCall = (f: F): number => {
  const n = f()
  if (n > 1) throw refusal(n)
  return n
}
export const makeChecked = (n: number): One => ({ get: checkedMaker(checked(n)) })
export const checkedRead = (n: number): number => read(makeChecked(n))
export const besideACall = (n: number): number => {
  try {
    const f = checkedMaker(n)
    return f() + checked(n)
  } catch {
    return -1
  }
}
export const inAnArgument = (n: number): number => {
  try {
    return checkedCall(checkedMaker(n))
  } catch {
    return -1
  }
}
export const afterACall = (n: number): F => {
  const k = checked(n)
  return () => k
}
export const checkedOneRead = (n: number): number => read(checkedOne(n))
export const checkedElements = (n: number): readonly One[] => [{ get: later(n) }, checkedOne(n)]
// ---- the function in the field throws the record itself
const checkedNine = (): number => checked(9)
export interface Step { readonly at: (n: number) => number }
const readStep = (s: Step, n: number): number => {
  const at = s.at
  return at(n)
}
export const makeCheckedLambda = (n: number): One => ({ get: () => checked(n) })
export const makeCheckedName = (): Step => ({ at: checked })
export const makeCheckedCaught = (n: number): One => ({
  get: () => {
    try {
      if (n > 1) throw refusal(n)
      return n
    } catch {
      return -1
    }
  },
})
export const checkedInField = (n: number): number => read(makeCheckedLambda(n)) + readStep(makeCheckedName(), n) + read(makeCheckedCaught(n))
export const checkedConstant: One = { get: checkedNine }
export const checkedConstantRead = (n: number): number => (n > 1 ? read(checkedConstant) : n)
// Each of these throwers is met at one place alone, which nothing reads: a lambda, a name, a `throw`, a constant.
const inLambda = (n: number): number => {
  if (n > 3) throw refusal(n)
  return n
}
const byName = (n: number): number => {
  if (n > 3) throw refusal(n)
  return n
}
const byConstant = (n: number): number => {
  if (n > 3) throw refusal(n)
  return n
}
const holdsIt: (n: number) => number = byConstant
export const aloneInLambda = (n: number): One => ({ get: () => inLambda(n) })
export const aloneByName = (): Step => ({ at: byName })
export const aloneCaught = (n: number): One => ({
  get: () => {
    try {
      if (n > 1) throw refusal(n)
      return n
    } catch {
      return -1
    }
  },
})
export const aloneByConstant = (n: number): One => ({ get: later(holdsIt(n)) })
// ---- and so has what calls it, and what that calls
const second = (n: number): number => {
  if (n > 4) throw refusal(n)
  return n
}
export const bothChecks = (n: number): number => checked(n) + second(n)
export const secondAlone = (n: number): number => second(n) + 1
