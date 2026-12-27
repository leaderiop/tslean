/** T-P6-399: each place where TypeScript tests a value, against each kind of value it can test. */

export interface Out {
  readonly a: number
  readonly b?: number
  readonly c?: number
}

const pos = (n: number): number => {
  if (n < 0) throw new Error("negative")
  return n
}
const yes = (n: number): boolean => n === 1
const told = (o: Out): string => `${o.a}${o.b === undefined ? "-" : `${o.b}`}${o.c === undefined ? "-" : `${o.c}`}`

/** The answer of each place that tests a value, one letter each. */
function places<T>(x: T): string {
  let r = ""
  if (x) {
    r = r + "i"
  } else {
    r = r + "."
  }
  r = r + (x ? "c" : ".")
  r = r + (!x ? "." : "n")
  r = r + (x ? (pos(1) > 0 ? "t" : "?") : ".")
  let n = 0
  while (x) {
    n = n + 1
    if (n > 1) break
  }
  for (let i = 0; x; i = i + 1) {
    n = n + 1
    if (i > 1) break
  }
  do {
    n = n + 1
    if (n > 7) break
  } while (x)
  r = r + `${n}`
  const inside = (y: T): string => (y ? "f" : ".")
  r = r + inside(x)
  r = r + `${[1, 2].filter((k) => (x ? k > 1 : false)).length}`
  try {
    if (x) n = pos(-1)
    r = r + "."
  } catch {
    r = r + "e"
  }
  // A value of a type that only the branches say, and that Lean knows late.
  const made = x ? { p: pos(1) } : { p: 2 }
  r = r + `${made.p}`
  const listed = x ? [pos(1)] : [2, 3]
  return r + `${listed.length}`
}

/** The same for the test of a conditional spread: few and many of them, with a step that may throw and without. */
function spreads<T>(x: T): string {
  const plain: Out = { a: 0, ...(x ? { b: 5 } : {}) }
  const other: Out = { a: 0, ...(x ? {} : { b: 5 }) }
  const negated: Out = { a: 0, ...(!x ? { b: 5 } : {}) }
  const steps: Out = { a: 0, ...(x ? { b: pos(5) } : {}), ...(x ? {} : { c: pos(6) }) }
  const both: Out = { a: 0, ...(x ? { b: pos(5) } : { b: pos(6) }) }
  const nested: Out = { a: 0, ...(x ? { b: 5, ...(x ? { c: 7 } : {}) } : { c: 8 }) }
  const many: Out = { a: 0, ...(x ? { b: 1 } : {}), ...(x ? { c: 2 } : {}), ...(x ? { b: 3 } : {}), ...(x ? {} : { c: 4 }) }
  const manySteps: Out = { a: 0, ...(x ? { b: pos(1) } : {}), ...(x ? { c: 2 } : {}), ...(x ? { b: 3 } : {}), ...(x ? {} : { c: pos(4) }) }
  return [plain, other, negated, steps, both, nested, many, manySteps].reduce((all, o) => `${all} ${told(o)}`, "")
}

export interface Obj {
  readonly v: number
}
export type Tagged = { readonly k: "a"; readonly n: number } | { readonly k: "b" }
type Bit = 0 | 1
type Letter = "" | "a" | "b"

const numberAt = (i: number): number => (i === 0 ? 0 : i === 1 ? -0 : i === 2 ? NaN : i === 3 ? 2.5 : i === 4 ? -3 : Infinity)
const textAt = (i: number): string => (i === 0 ? "" : i === 1 ? "0" : "a")

export const ofNumber = (i: number): string => {
  const x: number = numberAt(i)
  return places<number>(x) + spreads<number>(x)
}
export const ofText = (i: number): string => {
  const x: string = textAt(i)
  return places<string>(x) + spreads<string>(x)
}
export const ofBoolean = (i: number): string => {
  const x: boolean = i > 0
  return places<boolean>(x) + spreads<boolean>(x)
}
export const ofBit = (i: number): string => {
  const x: Bit = i === 0 ? 0 : 1
  return places<Bit>(x) + spreads<Bit>(x)
}
export const ofLetter = (i: number): string => {
  const x: Letter = i === 0 ? "" : "a"
  return places<Letter>(x) + spreads<Letter>(x)
}
export const ofNumberOrAbsent = (i: number): string => {
  const x: number | undefined = i > 5 ? undefined : numberAt(i)
  return places<number | undefined>(x) + spreads<number | undefined>(x)
}
export const ofNumberOrNull = (i: number): string => {
  const x: number | null = i > 5 ? null : numberAt(i)
  return places<number | null>(x) + spreads<number | null>(x)
}
export const ofTextOrAbsent = (i: number): string => {
  const x: string | undefined = i > 2 ? undefined : textAt(i)
  return places<string | undefined>(x) + spreads<string | undefined>(x)
}
export const ofBooleanOrNil = (i: number): string => {
  const x: boolean | null | undefined = i > 2 ? null : i > 1 ? undefined : i > 0
  return places<boolean | null | undefined>(x) + spreads<boolean | null | undefined>(x)
}
export const ofTextOrNumber = (i: number): string => {
  const x: string | number = i > 2 ? numberAt(i - 3) : textAt(i)
  return places<string | number>(x) + spreads<string | number>(x)
}
export const ofTextOrNumberOrNil = (i: number): string => {
  const x: string | number | null | undefined = i > 9 ? null : i > 8 ? undefined : i > 2 ? numberAt(i - 3) : textAt(i)
  return places<string | number | null | undefined>(x) + spreads<string | number | null | undefined>(x)
}
export const ofObject = (i: number): string => {
  const x: Obj = { v: i }
  return places<Obj>(x) + spreads<Obj>(x)
}
export const ofObjectOrText = (i: number): string => {
  const x: Obj | string = i > 2 ? { v: 0 } : textAt(i)
  return places<Obj | string>(x) + spreads<Obj | string>(x)
}
export const ofTaggedOrNull = (i: number): string => {
  const x: Tagged | null = i === 0 ? { k: "a", n: 0 } : i === 1 ? { k: "b" } : null
  return places<Tagged | null>(x) + spreads<Tagged | null>(x)
}
export const ofList = (i: number): string => {
  const x: readonly number[] = i === 0 ? [] : [0]
  return places<readonly number[]>(x) + spreads<readonly number[]>(x)
}
export const ofDateOrNull = (i: number): string => {
  const x: Date | null = i === 0 ? new Date(0) : null
  return places<Date | null>(x) + spreads<Date | null>(x)
}

/** The common use: the value that is tested is the value of the property. */
interface Given {
  readonly o?: number
  readonly s?: string
  readonly n: number | null
  readonly in?: Given
  readonly xs?: readonly number[]
  readonly u?: string | number
}
const given = (i: number): Given =>
  i === 0 ? { n: null } : i === 1 ? { n: 0, o: 0, s: "", xs: [], u: "" } : i === 2 ? { n: 3, o: 4, s: "xy", xs: [1], u: 7, in: { n: 1, o: 9 } } : { n: NaN, o: NaN, s: "y", in: { n: 0 }, u: "q" }

export const optional = (i: number): string => {
  const x = given(i)
  return told({ a: 0, ...(x.o ? { b: x.o } : {}) })
}
export const several = (i: number): string => {
  const x = given(i)
  const o: Out = { a: 0, ...(x.n ? { b: x.n } : {}), ...(x.in?.o ? { c: x.in.o } : {}) }
  const many: Out = { a: 0, ...(x.o ? { b: x.o } : {}), ...(x.s ? { c: x.s.length } : {}), ...(x.u ? { b: 1 } : {}), ...(x.xs?.length ? { c: x.xs.length } : {}) }
  return `${told(o)} ${told(many)}`
}
/** Tests that are no single value of one Lean type: only their truth is read. */
export const joined = (i: number): string => {
  const x = given(i)
  const and: Out = { a: 0, ...(x.o && x.s ? { b: 1 } : {}), ...(x.xs && x.xs.length > 0 ? { c: 1 } : {}) }
  const or: Out = { a: 0, ...(x.o || x.s ? { b: 1 } : {}), ...(x.u || x.s ? { c: pos(1) } : {}) }
  const not: Out = { a: 0, ...(!x.o && x.s ? { b: 1 } : {}), ...((x.o ?? x.n) ? { c: 1 } : {}) }
  const step: Out = { a: 0, ...(x.s && yes(pos(1)) ? { b: 1 } : {}), ...((x.o ? x.s : x.n) ? { c: 1 } : {}) }
  return `${told(and)} ${told(or)} ${told(not)} ${told(step)}`
}
/** The step after a test runs only where the branch is taken. */
export const thrown = (n: number): string => told({ a: n, ...(n ? { b: pos(n) } : {}) })

/** An `if` whose type only its branches say (the test of a number, once more). */
export const late = (x: number): string => {
  const record = x ? { a: pos(1), b: 2 } : { a: pos(2), b: 3 }
  const list = x ? [pos(1)] : [pos(2), 3]
  const absent = x ? { a: pos(1) } : undefined
  const table = x ? new Map([["a", pos(1)]]) : new Map<string, number>()
  const within = { o: x ? { a: pos(3) } : { a: 4 } }
  const inner = x ? (x - 1 ? { a: pos(1) } : { a: pos(2) }) : { a: pos(3) }
  let set = { a: 0 }
  set = x ? { a: pos(1) } : { a: pos(2) }
  let n = 0
  for (const k of x ? [pos(1), 2] : [pos(3)]) n = n + k
  return `${record.b} ${list.length} ${absent ? absent.a : 5} ${table.size} ${within.o.a} ${inner.a} ${set.a} ${n} ${(x ? { a: pos(1) } : { a: pos(2) }).a}`
}

/** The value of `&&` and `||` over booleans is their test. */
export const values = (i: number): string => {
  const [a, b] = [i > 0, i > 1]
  const and = a && b
  const or = b || a
  const step = a && pos(i) > 1
  return `${and} ${or} ${step}`
}

const CONFIG: Given = { n: 1, o: 0, s: "conf" }
export const FROM_NUMBER: Out = { a: 0, ...(CONFIG.o ? { b: 4 } : {}), ...(CONFIG.n ? { c: 4 } : {}) }
export const FROM_TEXT: Out = { a: 0, ...(CONFIG.s && CONFIG.n ? { b: 4 } : {}), ...(CONFIG.o || CONFIG.in ? { c: 4 } : {}) }
const twice = (n: number): number => n * 2
/** One with a step: the translator runs it to know that it ends. */
export const FROM_RUN: Out = { a: 0, ...(CONFIG.s && CONFIG.n ? { b: twice(4) } : {}), ...(CONFIG.o ? { c: twice(1) } : {}) }
/** The test reads the value where it is held, so it does not ask whether a claim about it is true. */
const isText = (u: string | number | undefined): u is string | undefined => u !== ""
const claimed = (u: string | number | undefined): Out => (isText(u) ? { a: 0, ...(u ? { b: twice(4) } : {}) } : { a: 1 })
export const FROM_CLAIM: Out = claimed(3)
export const claims = (i: number): string => told(claimed(i === 0 ? 0 : i === 1 ? 3 : i === 2 ? "t" : i === 3 ? "" : undefined))
export const constants = (i: number): string => `${i}${told(FROM_NUMBER)} ${told(FROM_TEXT)} ${told(FROM_RUN)} ${told(FROM_CLAIM)}`
