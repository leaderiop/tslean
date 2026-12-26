/** T-P6-259: calls of a function that a module constant holds, most of them with no argument. Node runs every export. */
import { far, farMaybe } from "./elsewhere.ts"

type Thunk = () => number
type Tagged = { readonly tag: "a"; readonly n: number } | { readonly tag: "b"; readonly s: string }

const five = (): number => 5
const refuses = (): number => {
  throw new Error("no")
}
const looping = (): number => {
  let i = 0
  while (i < 3) i = i + 1
  return i
}
const makeInc = (): ((n: number) => number) => (n) => n + 1
const nothing = (): void => {}
const absent = (): undefined => undefined
const perhaps = (): number | undefined => 7
const optional = (n?: number): number => (n === undefined ? 1 : n)
const many = (...ns: readonly number[]): number => ns.length
const tagged = (): Tagged => ({ tag: "a", n: 9 })

const held: () => number = five
const aliased: Thunk = five
const again: () => number = held
const fromList: () => number = [five][0] ?? five
const maybe: (() => number) | undefined = five
const orNull: (() => number) | null = five
const orBoth: (() => number) | null | undefined = five
const OFF = false
const none: (() => number) | undefined = OFF ? five : undefined
const heldRefuses: () => number = refuses
const heldMake: () => (n: number) => number = makeInc
const apply = (f: (n: number) => number, n: number): number => f(n)
const pick = (): ((f: (n: number) => number, n: number) => number) => apply
const heldApply: (f: (n: number) => number, n: number) => number = apply
const heldPick: () => (f: (n: number) => number, n: number) => number = pick
const heldLoop: () => number = looping
const heldNothing: () => void = nothing
const heldAbsent: () => undefined = absent
const heldPerhaps: () => number | undefined = perhaps
const heldOptional: (n?: number) => number = optional
const heldMany: (...ns: readonly number[]) => number = many
const heldTagged: () => Tagged = tagged

// ---- in the initialiser of a constant --------------------------------------------------------------------------------
export const zero: number = held() + 1
export const opt: number = maybe === undefined ? 0 : maybe() + 1
export const cAliased: number = aliased() + 1
export const cAgain: number = again() + 1
export const cList: number = fromList() + 1
export const cNull: number = orNull === null ? 0 : orNull() + 1
export const cBoth: number = orBoth === null || orBoth === undefined ? 0 : orBoth() + 1
export const cNone: number = none === undefined ? 0 : none() + 1
export const cPerhaps: number = (heldPerhaps() ?? 0) + 1
export const cOptional: number = heldOptional() + 1
export const cMany: number = heldMany() + 1
export const cFar: number = far() + 1
export const cFarMaybe: number = farMaybe === undefined ? 0 : farMaybe() + 1

// ---- in a function -----------------------------------------------------------------------------------------------------
export function inFunction(): number { return held() + 1 }
export function inOptional(): number { return maybe === undefined ? 0 : maybe() + 1 }
export function inNull(): number { return orNull === null ? 0 : orNull() + 1 }
export function inBoth(): number { return orBoth === null || orBoth === undefined ? 0 : orBoth() + 1 }
export function inFar(): number { return far() + (farMaybe === undefined ? 0 : farMaybe()) }
export function inCallback(): number { return [1, 2].map((n) => n + held()).length + ([1, 2].map((n) => n + held())[1] ?? 0) }
export function inLambda(): number {
  const f = (): number => held() + 1
  return f()
}
export function inLoop(): number {
  let sum = 0
  for (const n of [1, 2, 3]) sum += n * held()
  return sum
}
export function inCondition(): number { return held() === 5 ? again() : aliased() }
export function inStatement(): number {
  held()
  heldNothing()
  return 3
}
export function inAbsent(): number { return heldAbsent() === undefined ? 1 : 2 }
export function inPerhaps(): number { return heldPerhaps() ?? 0 }
export function inOptionalParameter(): number { return heldOptional() + heldMany() }
export function inMake(): number {
  const inc = heldMake()
  return inc(2)
}
export function inTagged(): number {
  const t = heldTagged()
  return t.tag === "a" ? t.n : 0
}
export function inTry(): number {
  let seen = 1
  try {
    seen = 2
    const inc = heldMake()
    seen = inc(seen)
    seen += heldRefuses()
  } catch {
    return seen * 10
  }
  return seen
}
export function inTryOne(): number {
  try {
    return heldRefuses()
  } catch {
    return held()
  }
}
export function inTryLoop(): number {
  let k = 0
  try {
    k = heldLoop()
    const inc = heldMake()
    k = inc(k)
  } catch {
    k = 9
  }
  return k
}
export function inList(): number {
  const made = [heldMake()]
  const f = made[0]
  return f === undefined ? 0 : f(1)
}
export function inNullish(): number {
  const f = heldMake() ?? makeInc()
  return f(1)
}
const handOn = (h: (n: number) => number): number => {
  let k = 0
  try {
    k = 1
    k = heldApply(h, k)
    const run = heldPick()
    k = run(h, k)
  } catch {
    k = 9
  }
  return k
}
export function inTryHanded(): number { return handOn((n) => n + 1) }
