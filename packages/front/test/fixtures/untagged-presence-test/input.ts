// T-P6-178: `"f" in x` on records with no tag, and the reads that a test, an assignment or a predicate narrows.
export type S = "full" | "long"
export type StyleObj = { date: S; time: S } | { date: S } | { time: S }
export type Bound = { v: string; min: number; o?: number } | { v: string; max: number; o?: number }

export const tested = (x: StyleObj): boolean => "date" in x
export const testedByTemplate = (x: StyleObj): boolean => `date` in x
export const testedInParens = (x: StyleObj): boolean => "date" in (x)
export const branches = (x: StyleObj): string => ("date" in x ? x.date : x.time)
export const beside = (x: string | StyleObj): string => (typeof x !== "string" && "time" in x ? x.time : "")
export const caller = (x: StyleObj): string => branches(x)
export const commonRead = (b: Bound): string => ("min" in b ? b.v : "")
/** Built here: every key of the value is known, so nothing is assumed. */
export function builtHere(): string {
  const x: StyleObj = { date: "full" }
  return "time" in x ? "" : x.date
}
export const inParens = (x: StyleObj): string => ("date" in x && "time" in (x) ? (x).time : "")
/** A chain whose receiver the test proves present. */
export const chainOfPresent = (h: { f?: StyleObj }): string => (h?.f !== undefined && "date" in h?.f ? h?.f?.date : "")
export const chained = (h: { f?: StyleObj }): string => (h.f !== undefined && "date" in h.f ? (h?.f?.date ?? "") : "")
/** A field every member requires at `S | undefined`, read at that type in a branch. */
export type Nil = { n: S | undefined; a: S } | { n: S | undefined; b: S }
export const nilRead = (x: Nil): boolean => ("a" in x ? x.n === undefined : false)
const isDate = (x: StyleObj): x is { date: S } => true
export const byPredicate = (x: StyleObj): string => (isDate(x) ? x.date : "")
export const element = (xs: readonly StyleObj[]): string => {
  for (const x of xs) if ("date" in x) return x.date
  return ""
}
/** A generic body tests the field of its instance as `in` does. */
export function generic<T extends { v: string; min?: number }>(t: T): number {
  return t.min !== undefined ? t.min : undefined === t.min ? 1 : 2
}
export const genericAt = (b: Bound): number => generic(b)
/** `in` at a type parameter: the parameter names no members, so TSL-E201 at the instance. */
export function genericIn<T extends Bound>(t: T): boolean {
  return "min" in t
}
export const genericInAt = (b: Bound): boolean => genericIn(b)
/** The whole value where the union itself is asked for, absent or not, alone or beside a string. */
const lengthOf = (x: string | StyleObj | undefined): number => (typeof x === "string" ? x.length : 0)
export const passedOn = (x: StyleObj): string => ("date" in x ? branches(x) : "")
export const passedBeside = (x: StyleObj): number => ("date" in x ? lengthOf(x) : 1)
export const passedFrom = (x?: string | StyleObj): number => (typeof x === "object" && "date" in x ? lengthOf(x) : 1)

/** A generic body that compares the field with another constant reads its value. */
export function compared<T extends { v: string; min?: number }>(t: T): boolean {
  return t.min === Infinity
}
export const comparedAt = (b: Bound): boolean => compared(b)

// Another key: TSL-E201.
export const requiredByAll = (b: Bound): boolean => "v" in b
export const optionalInMembers = (b: Bound): boolean => "o" in b
export const declaredByNone = (x: StyleObj): boolean => "zone" in x
export const inherited = (x: StyleObj): boolean => "toString" in x
export const computed = (x: StyleObj, k: string): boolean => k in x
export const numericKey = (x: StyleObj): boolean => 0 in x
/** Another object: TSL-E201. */
export const closed = (x: { date?: S; time?: S }): boolean => "date" in x
export type Tagged = { k: "a"; x: number } | { k: "b"; y: number }
export const tagged = (t: Tagged): boolean => "x" in t

// The narrowed value itself, whole or in parts, is no value of the model: TSL-E305.
const dateOf = (x: { date: S }): string => x.date
export const passed = (x: StyleObj): string => ("date" in x ? dateOf(x) : "")
export const returned = (x: StyleObj): { date: S } | undefined => ("date" in x ? x : undefined)
export const destructured = (x: StyleObj): string => {
  if (!("date" in x)) return ""
  const { date } = x
  return date
}
/** An option read at the field of every member that declares it: nothing says that the field is present. */
export const optionalRead = (b: Bound): number => ("min" in b ? (b.o ?? 0) : 1)
/** A predicate that gives the field another type than the union does. */
const isFull = (x: StyleObj): x is { date: "full" } => true
export const narrowerField = (x: StyleObj): string => (isFull(x) ? x.date : "")
/** A predicate that adds a field the union does not declare. */
const isZoned = (x: StyleObj): x is { date: S; zone: string } => true
export const addedField = (x: StyleObj): string => (isZoned(x) ? x.zone : "")
/** An element is narrowed in its array: its place has no name. */
export const indexed = (xs: readonly StyleObj[]): string => (xs[0] !== undefined && "date" in xs[0] ? xs[0].date : "")
/** The narrowed value at another union that has its fields. */
export type Zoned = { date: S } | { zone: S }
const zoneOf = (x: Zoned): boolean => "zone" in x
export const intoOther = (x: StyleObj): boolean => ("time" in x ? false : zoneOf(x))
/** The receiver may be absent, so the field's own `undefined` is not the only one. */
const isAOrNone = (x: Nil | undefined): x is { n: S | undefined; a: S } | undefined => true
export const chainOfAbsent = (x?: Nil): boolean => (isAOrNone(x) ? x?.n === undefined : false)
/** A wider value at a member: the test would answer for a field the value has and its type does not. */
export const wide = (y: { date: S; other: number }): boolean => tested(y)
export const wider = (y: { time: S }): boolean => tested(y)

// An object spread of a narrowed value. A variable or a property that is read where its whole union is expected is read at the union, and
// the copy has every key of the value; any other operand is at the narrowed type, whose keys are not those of the value: TSL-E305.
const timed = (x: StyleObj): boolean => "time" in x
/** Two members are left, and the union is expected: the value is read at the union and keeps every key. */
export const spreadByPredicate = (x: StyleObj): boolean => (isDate(x) ? timed({ ...x }) : false)
export const spreadAfterTest = (x: StyleObj): StyleObj => ("date" in x ? { ...x } : x)
export function spreadAssigned(): StyleObj {
  const x: StyleObj = { date: "full" }
  return { ...x }
}
export const spreadField = (h: { f: StyleObj }): StyleObj => ("date" in h.f ? { ...h.f } : h.f)
export const spreadBeside = (x: StyleObj): StyleObj => ("date" in x ? { ...x, date: "long" } : x)
export const spreadInParens = (x: StyleObj): StyleObj => ("date" in x ? { ...((x)) } : x)
export const spreadNested = (x: StyleObj): StyleObj => ("date" in x ? { ...{ ...x } } : x)
export const spreadSatisfies = (x: StyleObj): StyleObj => ("date" in x ? { ...(x satisfies StyleObj) } : x)
/** Narrowed to records with no tag that are no single member. */
export type Three = { a: number; t: number } | { b: number } | { c: number }
export const spreadConditional = (x: Three, k: boolean): Three => ("a" in x ? x : { ...(k ? x : x) })
export const spreadNonNull = (x: Three): Three => ("a" in x ? x : { ...x! })
export const spreadOperand = (x: Three, y?: { b: number } | { c: number }): Three => ("a" in x ? x : { ...(y ?? x) })
/** Not narrowed, or typed as the union by a cast: the literal is the union's. */
export const spreadWhole = (x: StyleObj): StyleObj => ({ ...x })
export const spreadCast = (x: StyleObj): StyleObj => ("date" in x ? { ...(x as StyleObj) } : x)
