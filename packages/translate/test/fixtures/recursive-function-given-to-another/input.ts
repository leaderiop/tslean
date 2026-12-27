/** T-P6-358: a recursive function that is given to another function, named, chosen or kept in a record first. */
import { app, each, few, givesOne, listed, several, small, unused, viaAbsent, viaBoth, viaCarried, viaChanging, viaEither, viaEven, viaFinally, viaFirst, viaFourth, viaFourthToo, viaInner, viaLibrary, viaLocals, viaLoops, viaOdd, viaOther, viaPartly, viaRecord, viaSecond, viaSelf, viaSwap, viaSwitch, viaTruth, viaTry, viaTurns, viaTypeof, viaUnread, ε } from "./takers.ts"

interface Box {
  readonly step: (n: number) => number
}

export const down = (n: number): number => (n <= 0 ? 0 : 1 + app(down, n - 1))
export const inLambda = (n: number): number => (n <= 0 ? 0 : app((m) => inLambda(m) + 1, n - 1))
export const isEven = (n: number): number => (n <= 0 ? 1 : app(isOdd, n - 1))
export const isOdd = (n: number): number => (n <= 0 ? 0 : app(isEven, n - 1))

export const other = (n: number): number => (n <= 0 ? 0 : viaOther(other, n - 1))
export const self = (n: number): number => (n <= 0 ? 0 : viaSelf(self, 2, n - 1))
export const changing = (n: number): number => (n <= 0 ? 0 : viaChanging(changing, 2, n - 1))
export const inTurn = (n: number): number => (n <= 0 ? 0 : 1 + viaEven(inTurn, n - 1))
export const loops = (n: number): number => (n <= 0 ? 0 : viaLoops(loops, n - 1))
export const finallyDone = (n: number): number => (n <= 0 ? 0 : 1 + viaFinally(finallyDone, n - 1))
export const locals = (n: number): number => (n <= 0 ? 0 : viaLocals(locals, n - 1))
export const record = (n: number): number => (n <= 0 ? 0 : 1 + viaRecord(record, n - 1))
export const switched = (n: number): number => (n <= 0 ? 0 : 1 + viaSwitch(switched, n - 1))
export const library = (n: number): number => (n <= 0 ? 0 : 1 + viaLibrary(library, n - 1))
export const list = (n: number): number => (n <= 0 ? 1 : listed([n - 1, n - 2], list).reduce((a, b) => a + b, 0))

export const both = (n: number): number => (n <= 0 ? 0 : viaBoth((x) => both(n - 1) + x, 2, (x) => x + n) + (n > 9 ? viaBoth(both, 1, both) : 0))
export const swap = (n: number): number => (n <= 0 ? 0 : viaSwap((x) => swap(n - 1) + x, (x) => x * 2, 2) + (n > 9 ? viaSwap(swap, swap, 1) : 0))
export const turns = (n: number): number => (n <= 0 ? 0 : 1 + viaTurns(3, (x) => turns(n - 1) + x))
export const tried = (n: number): number => (n <= 0 ? 0 : 1 + viaCarried((x) => tried(n - 1) + x, 2))
export const greek = (n: number): number => (n <= 0 ? 0 : 1 + ε(greek, 1, greek, n - 1, 0))

export const deeper = (n: number): number => (n <= 0 ? 0 : 1 + viaInner(deeper, n - 1))
export const first = (n: number): number => (n <= 0 ? 0 : 1 + viaFirst(first, (x) => x, n - 1))
export const second = (n: number): number => (n <= 0 ? 0 : 1 + viaFirst((x) => x, second, n - 1) * 0)
export const third = (n: number): number => (n <= 0 ? 0 : n > 1 ? 1 : 1 + viaFirst(third, (x) => x, n - 1) + viaSecond(third, 0))
export const fourth = (n: number): number => (n <= 0 ? 0 : 1 + viaFourth(fourth, (x) => x, n - 1) + viaFourthToo(fourth, 0))
export const oneOf = (n: number): number => (n <= 0 ? 0 : 1 + viaEither(oneOf, (x) => x, n - 1))
export const oneOfToo = (n: number): number => (n <= 0 ? 0 : 1 + viaEither((x) => x, oneOfToo, n - 1))
export const partly = (n: number): number => (n <= 0 ? 0 : 1 + viaPartly((x) => (x > 9 ? partly(x) : partly(n - 1)), (x) => x, 2))
export const odd = (n: number): number => (n <= 0 ? 0 : 1 + viaOdd(n - 1, odd, (x) => x))
/** The function is one of two, and has no name of its own here. */
export const picked = (n: number): number => (n <= 0 ? 0 : 1 + app(n > 2 ? (x: number): number => x : picked, n - 1))

/** A thrower: its error type is not the variable of the others. */
export const thrower = (n: number): number => {
  if (n < 0) throw new RangeError("below")
  return n === 0 ? 0 : 1 + viaTry(thrower, n - 3)
}
export const throwsThrough = (n: number): number => {
  if (n < 0) throw new RangeError("below")
  return n === 0 ? 0 : 1 + app(throwsThrough, n - 2)
}

/** It returns nothing: what is seen of it is what it throws. */
const visit = (n: number): void => {
  if (n === 4) throw new RangeError("four")
  if (n > 0) each([n - 2, n - 3], visit)
}
export const visited = (n: number): number => {
  visit(n + 3)
  return n
}
/** The same in a group, one of the two with no result. */
const silent = (n: number): void => {
  if (n > 0) each([n - 1], (m) => { counted(m) })
}
export const counted = (n: number): number => {
  silent(n - 1)
  return n <= 0 ? 0 : n + app(counted, n - 1)
}

const text = (b: boolean, n: number): string => (b ? "+" : "-") + String(n)
export const two = (n: number): number => (n <= 0 ? 0 : several("ab", (b, m) => (b ? text(b, m) : text(b, two(m - 1))), () => two(n - 1)).length)

/** Named, chosen, kept in a record of its own; then called or given. */
export const named = (n: number): number => {
  const f = named
  return n <= 0 ? 0 : 1 + f(n - 1) + app(f, n - 2)
}
export const chosen = (n: number): number => {
  const f = n > 1 ? chosen : (x: number): number => x
  return n <= 0 ? 0 : f(n - 1) + app(n > 2 ? chosen : f, n - 1)
}
export const kept = (n: number): number => {
  const box: Box = { step: (x) => kept(x) + 1 }
  const g = box.step
  return n <= 0 ? 0 : g(n - 1) + app(g, 0)
}

/** It calls itself where the locals of a `try` are carried. */
export const carried = (n: number): number => {
  if (n <= 0) return 0
  let sum = 0
  try {
    sum = carried(n - 1)
  } catch {
    sum = 1
  } finally {
    sum += app(carried, 0) + 1
  }
  return sum
}

export const replaced = (n: number): string => (n <= 0 ? "x" : "axa".replaceAll(/x/g, (m) => m + replaced(n - 1)) + "x".replace(/x/, () => replaced(0)))

/** The function it gives itself to gives it a function. */
const withStep = (g: (n: number) => number, n: number): number => (n <= 0 ? 0 : g(givesOne(withStep, n - 1)))
export const step = (n: number): number => withStep((x) => x * 2, n)

export const plain = (n: number): number => unused((x) => x * 2, n)

type Step = (n: number) => number
interface Cell {
  step: Step
  k: number
}

/** It is only asked whether it is there: the type answers, and the function is not in the text. */
export const truth = (n: number): number => {
  if (truth) return n <= 0 ? 0 : truth(n - 1) + 1
  return 9
}
export const negated = (n: number): number => (!negated ? 5 : n <= 0 ? 0 : negated(n - 1) + 1)
export const kind = (n: number): number => (typeof kind === "function" ? (n <= 0 ? 0 : kind(n - 1) + 1) : 9)
export const kindText = (n: number): string => {
  const t = typeof kindText
  return n <= 0 ? t : kindText(n - 1) + "a"
}
export const present = (n: number): number => (present !== undefined && n > 0 ? present(n - 1) + 1 : 0)
export const askedInside = (n: number): number => (n <= 0 ? 0 : [n].map((x) => (typeof askedInside === "function" ? askedInside(x - 1) : 0)).length)
export const guarded = (n: number): number => (n <= 0 ? 0 : 1 + viaTypeof(guarded, n - 1) + viaTruth(guarded, 0))

/** A local that may be absent, matched: the call is in an arm. */
export const orElse = (n: number): number => {
  if (n <= 0) return 0
  const x = small(n)
  return x ?? orElse(n - 1) + 10
}
export const chained = (n: number): number => {
  if (n <= 0) return 0
  const xs = few(n)
  return (xs?.map(chained).length ?? 4) + 1
}
export const chainedNamed = (n: number): number => {
  const f = chainedNamed
  const xs = few(n)
  if (n <= 0) return 0
  return xs?.map(f).length ?? 9
}
export const inLoop = (n: number): number => {
  let sum = 0
  for (const k of [n, 1]) {
    let x = small(k)
    if (k > 8) x = 1
    if (k > 1) sum += x ?? inLoop(k - 1)
  }
  return sum
}
export const absent = (n: number): number => (n <= 0 ? 0 : 1 + viaAbsent(absent, n))

/** Nothing reads the local, or it gets another value before anything does. */
export const never = (n: number): number => {
  const fs = [never]
  const box = { step: never, all: [never] }
  const count = (x: number): number => [never].length + x
  return n <= 0 ? 0 : never(n - 1) + 1
}
export const neverSet = (n: number): number => {
  let g: Step = neverSet
  if (n > 1) g = (x) => x
  let box: Cell = { step: (x) => x, k: 1 }
  box.step = neverSet
  return n <= 0 ? 0 : neverSet(n - 1) + 1
}
export const setAgain = (n: number): number => {
  let g: Step = setAgain
  try {
    g = (x) => x + 1
  } catch {
    return 7
  }
  let h: Step = (x) => x
  h = setAgain
  h = (x) => x + 2
  return n <= 0 ? g(0) + h(0) : setAgain(n - 1)
}
export const inTurnOnly = (n: number): number => {
  let sum = 0
  for (const x of [1, 2]) {
    let g: Step = (y) => y
    if (x > 1) g = inTurnOnly
    if (n > 0) sum += inTurnOnly(n - 1) + x
  }
  return sum
}
/** Of a record that holds one, a field that is no function. */
export const besideIt = (n: number): number => {
  const box = { step: besideIt, k: 1 }
  const g = box.step
  return n <= 0 ? 0 : g(n - 1) + box.k
}
/** One of two functions, and only asked whether it is there. */
export const eitherAsked = (n: number): number => {
  if (n <= 0) return 0
  const f = eitherAsked(n - 1) > 1 ? eitherAsked : (x: number): number => x
  return typeof (eitherAsked(n - 1) > 1 ? eitherAsked : (x: number): number => x) === "function" ? eitherAsked(n - 1) + 1 : 9
}
const less = (n: number): number | undefined => (n > 2 ? undefined : n)
const boom = (n: number): number => {
  if (n > 3) throw new Error("large")
  return n
}
/** A match on a local that has a value, with no call in an arm. */
export const matchedAside = (n: number): number => {
  if (n <= 0) return 0
  const x = less(n)
  const y = x ?? boom(2)
  return matchedAside(n - 1) + y
}
/** A match on what a step gives. */
export const matchedStep = (n: number): number => (n <= 0 ? 0 : (less(n) ?? matchedStep(n - 1)) + 1)
export const matchedInTurn = (n: number): number => {
  if (n <= 0) return 0
  const x = less(n)
  return x ?? matchedInTurnToo(n - 1)
}
export const matchedInTurnToo = (n: number): number => {
  if (n <= 0) return 1
  const x = less(n + 1)
  return x ?? matchedInTurn(n - 1)
}
/** Another value on every way, before the first one is read. */
export const setOnEveryWay = (n: number): number => {
  let g: Step = setOnEveryWay
  if (n > 4) return 3
  else if (n > 1) g = (x) => x
  else g = (x) => x + 1
  return n <= 0 ? g(1) : setOnEveryWay(n - 1)
}
export const setAtOnce = (n: number): number => {
  let g: Step = setAtOnce
  try {
    const ten = 10
    g = (x) => x
    if (n > ten) throw new Error("large")
  } catch {
    return g(0)
  } finally {
    if (n > 50) g(1)
  }
  return n <= 0 ? 0 : setAtOnce(n - 1)
}
/** Named, and only asked whether it is there; the name is a part of another word of the test. */
export const askedByName = (n: number): number => {
  const t = askedByName
  return !t ? 9 : n <= 0 ? 0 : askedByName(n - 1) + 1
}
export const askedOnTheRight = (n: number): number => (undefined !== askedOnTheRight && n > 0 ? askedOnTheRight(n - 1) + 1 : 0)
export const matchedList = (n: number): number => {
  if (n <= 0) return 0
  const fs: readonly Step[] | undefined = n === 2 ? undefined : [(x) => x]
  return fs?.map((f) => matchedList(f(n - 1))).length ?? matchedList(n - 1)
}
export const setInEveryCase = (n: number): number => {
  let g: Step = setInEveryCase
  switch (n) {
    case 1:
      g = (x) => x
      break
    default:
      g = (x) => x + 1
  }
  return n <= 0 ? g(1) : setInEveryCase(n - 1)
}
export const setInside = (n: number): number => {
  let g: Step = setInside
  try {
    try {
      g = (x) => x
    } finally {
      boom(1)
    }
  } catch {
    return 3
  }
  return n <= 0 ? g(1) : setInside(n - 1)
}
export const matchedTyped = (n: number): number => {
  if (n <= 0) return 0
  let x: number | undefined
  if (n > 1) x = less(n)
  return (x ?? matchedTyped(n - 1)) + 1
}
/** What stands before the other value runs, and cannot throw. */
export const setAfterSteps = (n: number): number => {
  let g: Step = setAfterSteps
  const h: Step | undefined = (x) => x
  try {
    const twice = (y: number): number => {
      return y * 2
    }
    const list = new Map([["a", twice(n)]])
    let sum = small(1) ?? list.size
    for (const y of [1, 2]) sum = plus(sum + y)
    const all = sum
    if (n > 1) g = h
    else g = (x) => x + all
  } catch {
    return 3
  }
  return n <= 0 ? g(1) : setAfterSteps(n - 1)
}
const plus = (n: number): number => n + 1

/** Nothing reads the variable, or nothing reads it before it gets another value: the text of a loop, a `try` or a function inside does not have what it was given. */
export const attempted = (n: number): number => {
  let g: Step = attempted
  try {
    if (n > 1) g = (x) => x
  } catch {
    return 1
  }
  return n <= 0 ? 0 : attempted(n - 1)
}
export const boundFirst = (n: number): number => {
  let g: Step = boundFirst
  try {
    const k = boom(n)
    g = (x) => x + k
  } catch {
    return 5
  }
  return n <= 0 ? g(0) : boundFirst(n - 1)
}
export const otherFirst = (n: number): number => {
  let g: Step = otherFirst
  let k = 0
  try {
    k = 1
    boom(n)
    g = (x) => x
  } catch {
    return k
  }
  return n <= 0 ? g(0) : otherFirst(n - 1)
}
export const returnedFirst = (n: number): number => {
  let g: Step = returnedFirst
  try {
    if (n > 1) return 7
    g = (x) => x
  } catch {
    return 5
  }
  return n <= 0 ? g(0) : returnedFirst(n - 1)
}
export const thrownFirst = (n: number): number => {
  let g: Step = thrownFirst
  try {
    boom(n)
    g = (x) => x
  } catch {
    return 5
  }
  return n <= 0 ? g(0) : thrownFirst(n - 1)
}
export const thrownWithin = (n: number): number => {
  let g: Step = thrownWithin
  try {
    if (n > 40) throw new Error("large")
    g = (x) => x
  } catch {
    return 5
  }
  return n <= 0 ? g(0) : thrownWithin(n - 1)
}
export const mappedFirst = (n: number): number => {
  let g: Step = mappedFirst
  try {
    const k = [n, 1].map((y) => y + 1)
    g = (x) => x + k.length
  } catch {
    return 5
  }
  return n <= 0 ? g(0) : mappedFirst(n - 1)
}
export const localFirst = (n: number): number => {
  let g: Step = localFirst
  try {
    const h = (y: number): number => boom(y)
    const k = h(1)
    g = (x) => x + k
  } catch {
    return 5
  }
  return n <= 0 ? g(0) : localFirst(n - 1)
}
export const givenFirst = (n: number): number => {
  let g: Step = givenFirst
  try {
    const k = app(boom, 1)
    g = (x) => x + k
  } catch {
    return 5
  }
  return n <= 0 ? g(0) : givenFirst(n - 1)
}
export const askedFirst = (n: number): number => {
  let g: Step = askedFirst
  try {
    if (boom(n) > 1) g = (x) => x
    else g = (x) => x + 1
  } catch {
    return 5
  }
  return n <= 0 ? g(0) : askedFirst(n - 1)
}
export const loopedFirst = (n: number): number => {
  let g: Step = loopedFirst
  try {
    for (const y of [1, 2]) if (y > n) return 3
    g = (x) => x
  } catch {
    return 5
  }
  return n <= 0 ? g(0) : loopedFirst(n - 1)
}
export const otherCalled = (n: number): number => {
  let g: Step = otherCalled
  try {
    let h = (y: number): number => y
    if (n > 1) h = boom
    const k = h(1)
    g = (x) => x + k
  } catch {
    return 5
  }
  return n <= 0 ? g(0) : otherCalled(n - 1)
}
export const setByAStep = (n: number): number => {
  let g: Step = setByAStep
  try {
    g = boom(n) > 1 ? (x) => x : (x) => x + 1
  } catch {
    return 5
  }
  return n <= 0 ? g(0) : setByAStep(n - 1)
}
export const setOrThrown = (n: number): number => {
  let g: Step = setOrThrown
  if (n > 4) throw new Error("large")
  else g = (x) => x
  return n <= 0 ? g(1) : setOrThrown(n - 1)
}
export const looped = (n: number): number => {
  let g: Step = (x) => x
  for (const x of [1, 2]) if (x > 1) g = looped
  return n <= 0 ? 0 : looped(n - 1)
}
export const countedOff = (n: number): number => {
  let g: Step = countedOff
  for (let i = 0; i < 2; i++) g = (x) => x
  return n <= 0 ? 0 : countedOff(n - 1)
}
export const chosenNever = (n: number): number => {
  if (n <= 0) return 0
  const f = n > 1 ? (chosenNever(n - 1) > 0 ? chosenNever : (x: number): number => x) : (x: number): number => x
  return chosenNever(n - 1) + 1
}
const inc: Step = (x) => x + 1
export const unreadInLoop = (n: number): number => {
  let i = 0
  while (i < 2) {
    i++
    let f: Step = inc
    if (n > 1) {
      f = unreadInLoop
      i++
    } else {
      i += 3
    }
    i++
  }
  return n <= 0 ? i : unreadInLoop(n - 1) + i
}
export const unreadInSwitch = (n: number): number => {
  let sum = 0
  for (const k of [1, 2, 3]) {
    let f: Step = unreadInSwitch
    switch (k) {
      case 1:
        f = inc
        sum += 1
        break
      case 2: {
        f = unreadInSwitch
        if (n > 1) continue
        sum += 2
        break
      }
      default:
        if (n > 2) return sum + unreadInSwitch(n - 1)
        f = (x) => unreadInSwitch(x)
    }
    sum += 10
  }
  return n <= 0 ? sum : unreadInSwitch(n - 1) + sum
}
export const unreadInTry = (n: number): number => {
  let sum = 0
  try {
    let f: Step = unreadInTry
    if (n > 1) {
      f = inc
      sum += boom(n)
    } else {
      f = unreadInTry
      sum += 1
    }
    sum += 5
  } catch {
    sum += 7
  } finally {
    let f: Step = inc
    if (n > 1) f = unreadInTry
    sum += 100
  }
  return n <= 0 ? sum : unreadInTry(n - 1) + sum
}
export const unreadInLambda = (n: number): number => {
  const h = (y: number): number => {
    let f: Step = inc
    let z = y
    if (y > 1) {
      f = unreadInLambda
      z += 1
    }
    return z
  }
  return n <= 0 ? h(n) : unreadInLambda(n - 1) + h(n)
}
/** Read, and then given another value in the same block. */
export const calledThenSet = (n: number): number => {
  let g: Step = calledThenSet
  const a = n <= 0 ? 0 : g(n - 1)
  g = (x) => x
  return a + g(n)
}
export const readOnOneWay = (n: number): number => {
  if (n <= 0) return 0
  let g: Step = readOnOneWay
  if (n > 4) return g(n - 1)
  g = (x) => x
  return g(n)
}
export const calledThenChosen = (n: number): number => {
  let g: Step = calledThenChosen
  const a = n <= 0 ? 0 : g(n - 1)
  g = (x) => x
  if (n > 1) g = inc
  return a + g(n)
}
/** A value nothing uses, of each kind. */
export const deadStore = (n: number): number => {
  let g: Step = inc
  const a = g(n)
  g = deadStore
  return n <= 0 ? a : deadStore(n - 1) + a
}
export const continuedFirst = (n: number): number => {
  let sum = 0
  for (const k of [1, 2]) {
    let g: Step = continuedFirst
    if (k > n) continue
    g = inc
    sum += g(k)
  }
  return n <= 0 ? sum : continuedFirst(n - 1) + sum
}
export const unreadLists = (n: number): number => {
  const all = [[unreadLists], [inc, unreadLists]]
  const some = n > 1 ? [unreadLists] : [inc]
  const box = { step: unreadLists, more: [unreadLists] }
  return n <= 0 ? 0 : unreadLists(n - 1) + 1
}
export const kindOfBoth = (n: number): number => {
  const a: Box = { step: kindOfBoth }
  const b: Box = { step: inc }
  return typeof a.step === typeof b.step ? (n <= 0 ? 1 : kindOfBoth(n - 1) + 1) : 9
}
/** The value is gone, what it does when it is made is not: it calls, throws, and is chosen. */
const pick = (n: number): Step => {
  if (n > 2) throw new Error("large")
  return inc
}
export const stillThrown = (n: number): number => {
  let g: Step = n > 1 ? pick(n) : stillThrown
  g = inc
  return n <= 0 ? g(n) : stillThrown(0) + 1
}
export const stillCaught = (n: number): number => {
  let sum = 0
  try {
    const both = [stillCaught, pick(n)]
    sum += 1
    const box: Box = { step: n > 1 && boom(n + 1) > 0 ? stillCaught : inc }
    sum += 2
  } catch {
    sum += 10
  }
  return n <= 0 ? sum : stillCaught(n - 1) * 20 + sum
}
export const stillChosen = (n: number): number => {
  let g: Step = n < 2 ? stillChosen : pick(n)
  g = { step: [inc, pick(1)][0] ?? inc }.step
  const unread = n > 1 ? stillChosen : { step: pick(n + 2) }.step
  return n <= 0 ? g(n) : stillChosen(0) + g(0)
}
/** The head of the loop gives the variable what its body replaces. */
export const setInHead = (n: number): number => {
  let sum = 0
  for (let g: Step = setInHead, k = 0; k < 2; k++) {
    g = inc
    sum += g(k)
  }
  return n <= 0 ? sum : setInHead(n - 1) + sum
}
/** The loop leaves the function with a value and has a state, and a call in the handler of a `try` in a `try`. */
export const leftWithin = (n: number): number => {
  let sum = 0
  for (const k of [1, 2]) {
    if (k > n) return sum
    sum += k
  }
  return sum + leftWithin(n - 1)
}
export const handledWithin = (n: number): number => {
  if (n <= 0) return 1
  let sum = 0
  try {
    try {
      sum += boom(n + 1)
    } catch {
      sum += handledWithin(n - 1)
    }
  } catch {
    return sum
  }
  return sum + 1
}
/** Every way out of a block leads to what reads the variable there. Each function holds itself first, so that its values are looked at. */
export const brokenInSwitch = (n: number): number => {
  let sum = 0
  for (const k of [1, 2]) {
    let g: Step = brokenInSwitch
    switch (k) {
      case 1:
        g = inc
        break
      default:
        g = (x) => x + 2
    }
    sum += g(k)
  }
  return n <= 0 ? sum : brokenInSwitch(n - 1) + sum
}
export const continuedInSwitch = (n: number): number => {
  let sum = 0
  for (const k of [1, 2]) {
    let g: Step = continuedInSwitch
    switch (k) {
      case 1:
        continue
      default:
        g = inc
    }
    sum += g(k)
  }
  return n <= 0 ? sum : continuedInSwitch(n - 1) + sum
}
export const continuedOuter = (n: number): number => {
  let sum = 0
  let g: Step = continuedOuter
  g = inc
  outer: for (const k of [1, 2, 3]) {
    sum = sum * 10 + g(1)
    for (const j of [1, 2]) {
      g = (x) => x + 4
      if (j < k) continue outer
      g = (x) => x + 5
    }
    g = inc
  }
  return n <= 0 ? sum : continuedOuter(n - 1) + sum
}
export const continuedNext = (n: number): number => {
  let sum = 0
  let g: Step = continuedNext
  g = inc
  for (const k of [1, 2, 3]) {
    sum = sum * 10 + g(1)
    g = (x) => x + 4
    if (k > n) continue
    g = inc
  }
  return n <= 0 ? sum : continuedNext(n - 1) + sum
}
export const thrownRead = (n: number): number => {
  let sum = 0
  let g: Step = thrownRead
  try {
    g = (x) => x + 2
    if (n > 1) throw new Error("large")
    g = inc
  } catch {
    sum += g(1)
  }
  return n <= 0 ? sum : thrownRead(n - 1) * 5 + sum
}
export const brokenThroughFinally = (n: number): number => {
  let sum = 0
  let g: Step = brokenThroughFinally
  g = inc
  for (const k of [1, 2, 3]) {
    try {
      g = (x) => x + 4
      if (k > n) break
    } finally {
      sum += 1
    }
    g = inc
  }
  sum = sum * 10 + g(1)
  return n <= 0 ? sum : brokenThroughFinally(n - 1) + sum
}
export const thrownThroughFinally = (n: number): number => {
  let sum = 0
  let g: Step = thrownThroughFinally
  try {
    try {
      g = (x) => x + 3
      sum += boom(n + 2)
    } finally {
      sum += 1
    }
    g = inc
  } catch {
    sum += g(1)
  }
  return n <= 0 ? sum : thrownThroughFinally(n - 1) * 5 + sum
}
export const brokenRead = (n: number): number => {
  let sum = 0
  for (const k of [1, 2, 3]) {
    let g: Step = brokenRead
    try {
      g = (x) => x + 4
      if (k > n) break
      g = inc
    } finally {
      sum = sum * 10 + g(1)
    }
  }
  return n <= 0 ? sum : brokenRead(n - 1) + sum
}
export const returnedRead = (n: number): number => {
  let g: Step = returnedRead
  try {
    g = (x) => x + 2
    if (n > 1) return 5
    g = inc
  } finally {
    boom(g(n))
  }
  return n + 1
}
/** Nothing uses it, in a value of each type. */
type Either = { readonly kind: "one"; readonly step: Step } | { readonly kind: "none" }
export const unreadKinds = (n: number): number => {
  let maybeOne: Step | undefined = unreadKinds
  if (n > 1) maybeOne = undefined
  const pair: readonly [Step, number] = [unreadKinds, 1]
  const either: Either = { kind: "one", step: unreadKinds }
  return n <= 0 ? 0 : unreadKinds(n - 1) + 1
}
/** The number beside the function is read, and used no further. */
export const besideRead = (n: number): number => {
  const cell = { step: besideRead, k: 1 }
  const k = cell.k
  return n <= 0 ? 0 : besideRead(n - 1) + 1
}
/** Which way was taken is known by the type, and a step takes the function out of its option. */
export const unwrapped = (n: number): number => {
  let g: Step | undefined = undefined
  if (n > 5) g = unwrapped
  g = inc
  if (typeof g !== "function") return 9
  return n <= 0 ? 0 : unwrapped(n - 1) + 1
}
/** Only a call can throw, not the function that has it; and a call of a local, or one that is given a function, can. */
export const madeFirst = (n: number): number => {
  let sum = 0
  let g: Step = madeFirst
  try {
    const h = (y: number): number => boom(y)
    g = (x) => x + 2
    sum += h(n)
  } catch {
    sum += g(5)
  }
  return n <= 0 ? sum : madeFirst(n - 1) + sum
}
export const localThrew = (n: number): number => {
  let sum = 0
  let g: Step = localThrew
  try {
    let h = (y: number): number => y
    if (n > 1) h = boom
    g = (x) => x + 2
    sum += h(n + 2)
    g = inc
  } catch {
    sum += g(5)
  }
  return n <= 0 ? sum : localThrew(n - 1) * 3 + sum
}
export const givenThrew = (n: number): number => {
  let sum = 0
  let g: Step = givenThrew
  try {
    g = (x) => x + 2
    sum += app(boom, n + 2)
    g = inc
  } catch {
    sum += g(5)
  }
  return n <= 0 ? sum : givenThrew(n - 1) * 3 + sum
}
export const stillThrownLater = (n: number): number => {
  let g: Step = inc
  const a = g(1)
  g = n > 5 ? stillThrownLater : pick(n)
  return n <= 0 ? a : stillThrownLater(0) + 1
}
/** The first is given what the second gets later. */
export const givenOn = (n: number): number => {
  let i = 0
  let a: Step = inc
  while (i < 3) {
    let b: Step = inc
    if (i > 0) b = a
    if (n > 1) a = givenOn
    i++
  }
  return n <= 0 ? i : givenOn(n - 1) + i
}
export const unreadGiven = (n: number): number => (n <= 0 ? 0 : 1 + viaUnread(unreadGiven, n - 1))
/** A map of functions is given to a function that calls one. */
const useMap = (all: ReadonlyMap<string, Step>, n: number): number => {
  const f = all.get("a")
  return f === undefined ? 0 : f(n)
}
export const mapThrew = (n: number): number => {
  let sum = 0
  let g: Step = mapThrew
  try {
    g = (x) => x + 2
    sum += useMap(new Map([["a", boom]]), n + 2)
    g = inc
  } catch {
    sum += g(5)
  }
  return n <= 0 ? sum : mapThrew(n - 1) * 3 + sum
}
/** Only the type of what is made is asked. */
export const askedInList = (n: number): number => {
  if (n <= 0) return 0
  return typeof [askedInList] === "object" ? askedInList(n - 1) + 1 : 9
}
export const askedInRecord = (n: number): number => {
  if (n <= 0) return 0
  return typeof { step: askedInRecord } === "object" ? askedInRecord(n - 1) + 1 : 9
}
export const castUnread = (n: number): number => {
  const f = castUnread as Step | undefined
  const g = f as Step
  return n <= 0 ? 0 : castUnread(n - 1) + 1
}
/** Not recursive, and given nothing: its text stays as it is, though `g` is given another value. */
export const keptAsIs = (n: number): number => {
  let g: Step = (x) => x + 41
  g = inc
  return g(n)
}
/** A record that is replaced as a whole. */
interface Many {
  readonly step: Step
  readonly count: number
  readonly name: string
  readonly ready: boolean
  readonly all: readonly number[]
  readonly kind: "many"
  readonly more?: ReadonlyMap<string, number>
}
export const replacedWhole = (n: number): number => {
  let many: Many = { step: replacedWhole, count: 1, name: "a", ready: true, all: [n], kind: "many", more: new Map([["a", n]]) }
  if (n > 1) many = { step: inc, count: 2, name: "bc", ready: true, all: [n, n], kind: "many" }
  else many = { step: (x) => x + 2, count: 3, name: "", ready: false, all: [], kind: "many" }
  const g = many.step
  return n <= 0 ? g(many.name.length) : replacedWhole(n - 1) + g(many.all.length) + (many.ready ? many.count : 0)
}

// What is read after a loop that asks in its head.
export const afterWhile = (n: number): number => {
  const g: Step = afterWhile
  let i = 0
  while (i < 2) i++
  return n <= 0 ? i : g(n - 1) + i
}
export const afterFor = (n: number): number => {
  const g: Step = afterFor
  let t = 0
  for (let i = 0; i < n; i++) t += i
  return n <= 0 ? t : app(g, n - 1) + t
}
// A value that is replaced, in an option, in a tuple and in a list that is only asked for one element.
export const optionReplaced = (n: number): number => {
  let g: Step | undefined = optionReplaced
  g = n > 1 ? inc : undefined
  return n <= 0 ? 0 : (g === undefined ? 5 : g(n)) + optionReplaced(n - 1)
}
export const nullReplaced = (n: number): number => {
  let g: Step | null = nullReplaced
  g = n > 1 ? inc : null
  return n <= 0 ? 0 : (g === null ? 5 : g(n)) + nullReplaced(n - 1)
}
export const tupleReplaced = (n: number): number => {
  let p: readonly [Step, number] = [tupleReplaced, 1]
  if (n > 1) p = [inc, 2]
  else p = [(x) => x + 2, 3]
  const g = p[0]
  return n <= 0 ? 0 : g(p[1]) + tupleReplaced(n - 1)
}
export const elementUnread = (n: number): number => {
  const g = [elementUnread, inc][n]
  return n <= 0 ? 0 : 1 + elementUnread(n - 1)
}
// Every way out of a `try` reads the finalizer, and then what it leads to.
export const onEveryWayOut = (n: number): number => {
  if (n <= 0) return 1
  let t = 0
  let f: Step = onEveryWayOut
  try {
    t += onEveryWayOut(n - 1)
    f = inc
    t += 1
  } finally {
    t += 1
  }
  return t + f(n)
}
export const continuedToFinally = (n: number): number => {
  let t = 0
  let f: Step = continuedToFinally
  for (const k of [1, 2]) {
    f = inc
    try {
      if (k > 1) {
        f = (x) => x + 5
        continue
      }
      t += 1
    } finally {
      t += f(1)
    }
  }
  return n <= 0 ? t : t + continuedToFinally(n - 1)
}
export const indexStays = (n: number): number => {
  const g = [indexStays, inc][boom(n)]
  return n <= 0 ? 0 : 1 + indexStays(n - 1)
}
