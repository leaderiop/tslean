/** T-P6-358: uses of a recursive function that Lean cannot define it with. */
import { app, viaBox, viaListed, viaRest, viaSibling } from "./takers.ts"

type Step = (n: number) => number
const boom = (n: number): number => {
  if (n > 3) throw new Error("large")
  return n
}
interface Cell {
  step: Step
}
interface Box {
  readonly step: Step
}

export const listed = (n: number): number => {
  let sum = 0
  if (n > 0) for (const f of [listed]) sum += f(n - 1)
  return sum
}

const optional = (n: number, f?: Step): number => (f === undefined ? 0 : f(n))
export const absent = (n: number): number => (n <= 0 ? 0 : optional(n - 1, absent))

const adder = (f: Step): Step => (n) => f(n) + 1
export const returned = (n: number): number => {
  const g = adder(returned)
  return n <= 0 ? 0 : g(n - 1)
}

const same = (f: Step, n: number): number => {
  let g = f
  if (n > 1) g = (x) => x
  return g(n)
}
export const assigned = (n: number): number => (n <= 0 ? 0 : same(assigned, n - 1))

/** Continuations: `sums` gives itself a function that calls `sums`. */
export const sums = (n: number, k: Step): number => (n <= 1 ? k(n) : sums(n - 1, (a) => sums(n - 2, (b) => k(a + b))))

export const unmodelled = (n: number): number => (n <= 0 ? 0 : [n - 1].findIndex((x) => unmodelled(x) === 0))

const passed = (g: (f: Step, n: number) => number, f: Step, n: number): number => g(f, n)
export const givenAway = (n: number): number => (n <= 0 ? 0 : passed(app, givenAway, n - 1))

/** The function it is given to is recursive, and takes its callbacks as one. */
export const beside = (n: number): number => (n <= 0 ? 0 : viaListed(beside, (x) => x, 1))

export const sibling = (n: number): number => (n <= 0 ? 0 : viaSibling(sibling, n - 1))
export const boxed = (n: number): number => (n <= 0 ? 0 : viaBox({ step: boxed }, n - 1))
export const rest = (n: number): number => (n <= 0 ? 0 : viaRest(n, rest))
export const pushed = (n: number): number => {
  const fs: Step[] = []
  if (n > 0) fs.push(pushed)
  return fs.length
}
export const maybe = (n: number): number => {
  const f: Step | undefined = maybe
  return f === undefined || n <= 0 ? 0 : f(n - 1)
}
export const oneOfTwo = (n: number): number => {
  const box: Box = n > 1 ? { step: oneOfTwo } : { step: (x) => x }
  const g = box.step
  return n <= 0 ? 0 : g(n - 1)
}
export const curried = (n: number): number => (n <= 0 ? 0 : [n - 1].map(() => curried).length)
/** What is kept is a function that only names it, one that calls it, and one that has another inside. */
export const names = (n: number): number => (n <= 0 ? 0 : [(x: number): number => app(names, x)].length)
export const calls = (n: number): number => (n <= 0 ? 0 : [(x: number): number => calls(x) + [x].map((y) => y).length].length)
export const tests = (n: number): number => ([tests].length > n ? 0 : 1)
export const throws = (n: number): number => {
  if (n > 0) throw new RangeError(String([throws].length))
  return 0
}
export const replaced = (n: number): number => {
  let g: Step = (x) => x
  if (n > 0) g = replaced
  return n <= 0 ? 0 : g(n - 1)
}
export const refilled = (n: number): number => {
  let box: Cell = { step: refilled }
  box.step = (x: number): number => x
  const g = box.step
  return n <= 0 ? 0 : g(n - 1)
}

/** Given to a callback taker of the library, but not as its callback. */
export const start = (n: number): number => {
  const f = [1].reduce((g: Step, _: number): Step => g, start)
  return n <= 0 ? 0 : f(n - 1)
}

/** Refused for the test of its type. */
const isSmall = (x: unknown): x is number => typeof x === "number"
export const asked = (n: number): number => (isSmall(asked) ? asked(n - 1) : [asked].length)

export const uses = (n: number): number => absent(n)

/** Read before it gets another value, by the assignment itself and by the `finally`. */
export const wrapped = (n: number): number => {
  let g: Step = wrapped
  g = twice(g)
  return n <= 0 ? 0 : g(n - 1)
}
const twice = (f: Step): Step => (n) => f(f(n))
export const atLast = (n: number): number => {
  let g: Step = atLast
  try {
    boom(n)
    g = (x) => x
  } finally {
    if (n > 9) app(g, 0)
  }
  return n <= 0 ? 0 : atLast(n - 1)
}
/** Nothing needs the function, but a step of the text gives it: the choice has a branch that calls. */
export const choice = (n: number): number => {
  if (n <= 0) return 0
  return typeof (n > 1 ? (choice(n - 1) > 0 ? choice : (x: number): number => x) : (x: number): number => x) === "function" ? 1 : 2
}
export const setOnOneWay = (n: number): number => {
  let g: Step = setOnOneWay
  if (n > 1) g = (x) => x
  return n <= 0 ? 0 : g(n - 1)
}
/** The text of the test has the value: it is wrapped in an option. */
export const inOption = (n: number): number => {
  if (n <= 0) return 0
  return (inOption as Step | undefined) ? inOption(n - 1) + 1 : 7
}
export const askedMaybe = (n: number): number => {
  if (n <= 0) return 0
  const f = askedMaybe as Step | undefined
  return f ? askedMaybe(n - 1) + 1 : 2
}
/** The loop is left before the variable gets another value. */
export const brokenOff = (n: number): number => {
  let g: Step = (x) => x
  for (const k of [1, 2]) {
    g = brokenOff
    if (k > n) break
    g = (x) => x
  }
  return n <= 0 ? 0 : g(n - 1)
}
export const testedFirst = (n: number): number => {
  if (n <= 0) return 0
  let g: Step = testedFirst
  if (g(n - 1) > 1) g = (x) => x
  else g = (x) => x + 1
  return g(n)
}
export const setInOneCase = (n: number): number => {
  let g: Step = setInOneCase
  switch (n) {
    case 1:
      g = (x) => x
  }
  return n <= 0 ? 0 : g(n - 1)
}
export const askedHeld = (n: number): number => {
  if (n <= 0) return 0
  const g: Step | undefined = askedHeld
  return !g ? 9 : askedHeld(n - 1) + 1
}
export const eitherHeld = (n: number): number => {
  if (n <= 0) return 0
  const g: Step | undefined = eitherHeld
  return typeof (n > 1 ? g : (x: number): number => x) === "function" ? eitherHeld(n - 1) + 1 : 9
}
export const askedAfter = (n: number): number => {
  if (n <= 0) return 0
  let g: Step | undefined = undefined
  if (n > 1) g = askedAfter
  return g ? askedAfter(n - 1) + 1 : 2
}
export const parsedFirst = (n: number): number => {
  let g: Step = parsedFirst
  try {
    const v: unknown = JSON.parse("1")
    g = (x) => x
  } finally {
    if (n > 50) g(1)
  }
  return n <= 0 ? g(0) : parsedFirst(n - 1)
}
/** A long chain runs its tests as steps, though each branch is a name. */
export const longChain = (n: number): number => {
  if (n <= 0) return 0
  const x: Step = (y) => y
  const f = n > 9 ? x : n > 8 ? x : n > 7 ? x : n > 6 ? x : n > 5 ? x : n > 4 ? x : n > 3 ? x : n > 2 ? x : n > 1 ? longChain : x
  return f(n - 1)
}
/** The type answers, but the test inside has a list of it. */
export const chosenByList = (n: number): number => {
  if (n <= 0) return 0
  return typeof ([chosenByList].length > n ? inc : (x: number): number => x) === "function" ? chosenByList(n - 1) + 1 : 9
}
const inc: Step = (x) => x + 1
/** The answer is known by the type, and the text still takes the function out of its option. */
export const askedWhenSet = (n: number): number => {
  let g: Step | undefined = undefined
  g = askedWhenSet
  if (typeof g !== "function") return 9
  return n <= 0 ? 0 : askedWhenSet(n - 1) + 1
}
// A tuple of a type that has no value to start from.
export const tupleOfMap = (n: number): number => {
  let p: readonly [Step, ReadonlyMap<string, number>] = [tupleOfMap, new Map([["a", 1]])]
  if (n > 1) p = [inc, new Map([["b", n]])]
  else p = [inc, new Map([["c", n]])]
  const g = p[0]
  return n <= 0 ? 0 : g(p[1].size) + tupleOfMap(n - 1)
}
// Read where it may have no value: Node throws a `TypeError`.
export const unsetRead = (n: number): number => {
  let xs!: number[]
  if (n < 2) xs = [1]
  const c = { step: unsetRead, k: xs[0] }
  return n <= 0 ? 0 : unsetRead(n - 1)
}
