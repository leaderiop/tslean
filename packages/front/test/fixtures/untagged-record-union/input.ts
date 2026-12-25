// T-P6-160: records with no tag, told apart by the presence of their fields.
export type S = "full" | "long"
export interface Point {
  readonly x: number
}
export type StyleObj = { date: S; time: S } | { date: S } | { time: S }
export type StyleObjAgain = { time: S } | { date: S } | { time: S; date: S }

// Mapped.
export const alone = (x: StyleObj): boolean => (x ? true : false)
export const again = (x: StyleObjAgain): boolean => (x ? true : false)
export const beside = (x: S | (string & {}) | StyleObj): boolean => typeof x === "string"
export const besideText = (x: string | Date | { a: string } | { b: string }): boolean => typeof x === "string"
export const common = (x: { v: string; o?: number; a: Point } | { v: string; o?: number; b: string }): string => x.v
export const optionalOther = (x: { a?: string } | { b: string }): boolean => (x ? true : false)
export const sameTag = (x: { kind: "k"; a: string } | { kind: "k"; b: string }): string => x.kind
export const nilEverywhere = (x: { n: string | null; a: string } | { n: string | null; b: string }): string => x.n ?? "none"
export interface Tree {
  readonly next: { leaf: string } | { sub: Tree }
}
export const recursive = (t: Tree): boolean => (t.next ? true : false)
/** The fields of the union's record, all of them the object's own: another declaration. */
export const exactTwin = (x: { date?: S; time?: S }): string => x.date ?? "none"
/** A conditional the checker types as another union keeps that type, whatever its context. */
export const ownType = (c: boolean): string => (c ? "a" : "b")
/** No record in the context of the merge: it keeps the open record. */
export const mergedAsUnknown = (c: boolean): unknown => {
  const x = { a: "1" }
  const y = { b: "2" }
  return { ...(c ? x : y) }
}

// The members are not told apart, or the record does not hold what the union says: TSL-E103.
export const bothOptional = (x: { a?: string } | { b?: string }): boolean => (x ? true : false)
export const sameKeys = (x: { a: string } | { a: number }): boolean => (x ? true : false)
export const thirdPair = (x: { a: string } | { b: string } | { a: string; c?: string }): boolean => (x ? true : false)
export const twoTypes = (x: { v: string; a: string } | { v: number; b: string }): boolean => (x ? true : false)
export const twoOptionalities = (x: { v: string; a: string } | { v?: string; b: string }): boolean => (x ? true : false)
export const nilInOne = (x: { a: string | null } | { b: string }): boolean => (x ? true : false)
export const undefInOne = (x: { a: string | undefined } | { b: string }): boolean => (x ? true : false)
export const unknownInOne = (x: { a: unknown } | { b: string }): boolean => (x ? true : false)
export class Cell {
  readonly at: number = 0
  time(): string {
    return "t"
  }
}
export const besideClass = (x: Cell | { b: string }): boolean => (x ? true : false)
/** An alias that names itself has no declaration to refer to while its members map: TSL-E118. */
export type Loop = { a: Loop } | { b: string }
export const besideMap = (x: Map<string, number> | { b: string }): boolean => (x ? true : false)
export const besideList = (x: readonly string[] | { b: string }): boolean => (x ? true : false)
// Beside a primitive.
export const textFlows = (x: string | { a: string } | { readonly length: number }): boolean => typeof x === "string"
export const besideTagged = (x: "t" | { k: "a"; a: string } | { k: "b"; b: string }): boolean => typeof x === "string"

// A member or a field refused for itself keeps its code.
export const badField = (x: { a: symbol } | { b: string }): boolean => (x ? true : false)
export const inheritedName = (x: { toLocaleString: string } | { b: string }): boolean => (x ? true : false)
export interface WithAccessor {
  get a(): string
}
export type AccessorUnion = WithAccessor | { b: string }
declare const key: unique symbol
export interface WithSymbol {
  readonly [key]: string
  readonly a: string
}
export type SymbolUnion = WithSymbol | { b: string }
export interface WithBadField {
  readonly s: symbol
}
export type BadFieldUnion = WithBadField | { b: string }
type LoneName = { readonly [K in "\uD800"]: string }
export interface WithLoneName extends LoneName {
  readonly a: string
}
export type LoneNameUnion = WithLoneName | { b: string }

// A field a member leaves out is never read at the type another gives it: TSL-E305.
export interface Both {
  readonly date?: S
  readonly time?: S
}
export type Tagged = { kind: "k"; a?: string } | { kind: "other" }
export const intoRecord = (x: StyleObj): Both => x
export const intoList = (x: StyleObj): readonly Both[] => [x]
export const intoFunction = (f: (b: Both) => string): ((o: StyleObj) => string) => f
export const intoVariant = (x: { kind: "k"; a: string } | { kind: "k"; b: string }): Tagged => x
export const intoMember = (x: StyleObj): { date: S } => x as { date: S }
export const intoLibrary = (x: StyleObj): readonly Both[] => Array.of<Both>(x)
export const throughUnion = (x: string | StyleObj): string | Both => x
export const intoNarrower = (x: { v: string; a: string } | { v: string; b: string }): { v: string } => x
export const intoWider = (x: { a: string } | { b: string }): { a: string } | { b: string } | { c: string } => x
export const intoSome = (x: StyleObj): { date: S; time: S } | { date: S } => x as { date: S; time: S } | { date: S }
/** The choice is typed by its literals: another open record of the same fields. */
export const fromChoice = (b: boolean): StyleObj => (b ? { date: "full" } : { time: "long" })
/** An optional field of a record that is no such union is that field. */
export const fromExact = (x: { date?: S; n: number }): { date?: S } => x

// A wider value at each member: TSL-E305 where the member leaves a field out.
export const fromDate = (x: { date: S }): StyleObj => x
export const fromTime = (x: { time: S }): StyleObj => x
export const fromWhole = (x: { date: S; time: S }): StyleObj => x
export const fromLiteral = (): StyleObj => ({ time: "full" })
export const intoBeside = (x: { date: S }): string | StyleObj => x

// The checker narrows a read to a member the model does not hold: TSL-E305.
const isDate = (x: StyleObj): x is { date: S } => true
export function assigned(): S {
  const x: StyleObj = { date: "full" }
  return x.date
}
export const parameter = (x: StyleObj): string => (isDate(x) ? x.date : "")
export const optionalParameter = (x?: StyleObj): string => (x !== undefined && isDate(x) ? x.date : "")
export const fieldRead = (h: { readonly f: StyleObj }): string => (isDate(h.f) ? h.f.date : "")
export const besideParameter = (x: string | StyleObj): string => (typeof x === "object" && isDate(x) ? x.date : "")
export const optionalFieldRead = (h?: { readonly f: StyleObj }): string => (h?.f !== undefined && isDate(h.f) ? h.f.date : "")
export const indexRead = (h: { readonly xs: readonly StyleObj[] }): string => (h.xs[0] !== undefined && isDate(h.xs[0]) ? h.xs[0].date : "")
export const elementRead = (xs: readonly StyleObj[]): string => {
  for (const x of xs) if (isDate(x)) return x.date
  return ""
}
export const lambdaRead = (xs: readonly StyleObj[]): readonly string[] => xs.map((x) => (isDate(x) ? x.date : ""))
export const tupleRead = (t: readonly [StyleObj, string]): string => (isDate(t[0]) ? t[0].date : "")
const HELD: StyleObj = { date: "full" }
export const constantRead = (): string => (isDate(HELD) ? HELD.date : "")
const isDateOrNone = (x: StyleObj | undefined): x is { date: S } | undefined => true
export const chainedField = (h?: { readonly f: StyleObj }): string => (isDateOrNone(h?.f) ? (h?.f?.date ?? "") : "")
export const chainedElement = (xs?: readonly StyleObj[]): string => (isDateOrNone(xs?.[0]) ? (xs?.[0]?.date ?? "") : "")
/** A record that is no such union, narrowed by a predicate: not this rule's. */
interface Dated {
  readonly date: S
}
const isDated = (x: Both): x is Dated => x.date !== undefined
export const exactRead = (x: Both): boolean => (isDated(x) ? x.date === "full" : false)
export const presence = (x: StyleObj): boolean => "date" in x
