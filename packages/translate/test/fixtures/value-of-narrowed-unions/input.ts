/** T-P6-97: the value of an absent value of a union after the checker narrowed the union to fewer members. */

export type Text = string | Date | undefined

export interface Holder {
  readonly nullable: string | Date | null
  readonly optional?: string | number
  readonly both: string | Date | null | undefined
}

// A returned value: one nil, the other, both, both less one.
export function retNull(x: string | Date | null): string | null {
  if (x instanceof Date) return "d"
  return x
}
export function retUndef(x: string | Date | undefined): string | undefined {
  if (x instanceof Date) return "d"
  return x
}
export function retBoth(x: string | Date | null | undefined): string | null | undefined {
  if (x instanceof Date) return "d"
  return x
}
export function retLessNull(x: string | Date | null | undefined): string | undefined {
  if (x instanceof Date || x === null) return "d"
  return x
}
export function retLessUndef(x: string | Date | null | undefined): string | null {
  if (x instanceof Date || x === undefined) return "d"
  return x
}

// Narrowed to the `Date`, to a number, to a smaller union, and back at the declared union.
export function retDate(x: string | Date | undefined): number {
  if (typeof x === "string") return 100
  const d: Date | undefined = x
  return d === undefined ? 0 : d.getTime()
}
export function retNumber(x: string | number | null): number | null {
  if (typeof x === "string") return 100
  return x
}
export function retSub(x: string | number | boolean | null): number | boolean | null {
  if (typeof x === "string") return 100
  return x
}
export function retWider(x: string | Date | null): string | Date | null {
  if (x instanceof Date) return "d"
  return x
}
export function subBoth(x: string | number | boolean | null | undefined): string {
  if (x !== null && x !== undefined && typeof x === "string") return "s"
  return x === null ? "null" : x === undefined ? "undefined" : typeof x === "number" ? "n" : "b"
}

// An argument.
function lengthOf(x: string | null): number {
  return x === null ? -1 : x.length
}
function lengthOfBoth(x: string | null | undefined): number {
  return x === null ? -1 : x === undefined ? -2 : x.length
}
export function argNull(x: string | Date | null): number {
  if (x instanceof Date) return 100
  return lengthOf(x)
}
export function argBoth(x: string | Date | null | undefined): number {
  if (x instanceof Date) return 100
  return lengthOfBoth(x)
}

// `||`, `&&`, `??`, `?.`.
export function orNull(x: string | Date | null): string {
  if (x instanceof Date) return "d"
  return x || "none"
}
export function orUndef(x: string | Date | undefined): string {
  if (x instanceof Date) return "d"
  return x || "none"
}
export function orBoth(x: string | Date | null | undefined): string {
  if (x instanceof Date) return "d"
  return x || "none"
}
export function andNull(x: string | Date | null, y: string | null): string | null {
  if (x instanceof Date) return "d"
  return x && y
}
export function andUndef(x: string | Date | undefined, y: string | undefined): string | undefined {
  if (x instanceof Date) return "d"
  return x && y
}
export function andRight(x: string | Date | undefined, y: string | undefined): string | undefined {
  if (x instanceof Date) return "d"
  return y && x
}
export function nullishNull(x: string | Date | null): string {
  if (x instanceof Date) return "d"
  return x ?? "none"
}
export function nullishUndef(x: string | Date | undefined): string {
  if (x instanceof Date) return "d"
  return x ?? "none"
}
export function nullishBoth(x: string | Date | null | undefined): string {
  if (x instanceof Date) return "d"
  return x ?? "none"
}
export function nullishRight(x: string | Date | undefined, y: string | undefined): string | undefined {
  if (x instanceof Date) return "d"
  return y ?? x
}
export function chainNull(x: string | Date | null): number | undefined {
  if (x instanceof Date) return 100
  return x?.length
}
export function chainUndef(x: string | Date | undefined): number | undefined {
  if (x instanceof Date) return 100
  return x?.length
}
export function chainBoth(x: string | Date | null | undefined): number | undefined {
  if (x instanceof Date) return 100
  return x?.length
}
export function chainCall(x: string | Date | undefined): boolean | undefined {
  if (x instanceof Date) return true
  return x?.includes("a")
}

// A binding, an assertion, an equality, an alias, a module constant.
export function bound(x: string | Date | undefined): number {
  if (x instanceof Date) return 100
  const y = x
  return y === undefined ? 0 : y.length
}
export function equal(x: string | Date | undefined, y: string): boolean {
  if (x instanceof Date) return false
  return x === y
}
export function aliased(x: Text): string {
  if (x instanceof Date) return "d"
  return x ?? "none"
}
export const TITLE: string | number | null = "title"
export function constant(): string {
  if (typeof TITLE === "number") return "n"
  return TITLE ?? "none"
}

// A field, a field through a chain, a tuple member, an array element.
export function fieldRet(h: Holder): string | null {
  if (h.nullable instanceof Date) return "d"
  return h.nullable
}
export function fieldBoth(h: Holder): string | null | undefined {
  if (h.both instanceof Date) return "d"
  return h.both
}
export function fieldArg(h: Holder): number {
  if (h.nullable instanceof Date) return 100
  return lengthOf(h.nullable)
}
export function fieldOr(h: Holder): number {
  if (typeof h.optional === "string") return 100
  return h.optional || 7
}
export function fieldAnd(h: Holder, y: string | null): string | null {
  if (h.nullable instanceof Date) return "d"
  return h.nullable && y
}
export function fieldNullish(h: Holder): string {
  if (h.both instanceof Date) return "d"
  return h.both ?? "none"
}
export function fieldChain(h: Holder): number | undefined {
  if (h.nullable instanceof Date) return 100
  return h.nullable?.length
}
export function chained(h: Holder | undefined): number {
  if (typeof h?.optional === "string") return 100
  return h?.optional ?? 7
}
export function memberRet(t: readonly [number, string | Date | null]): string | null {
  if (t[1] instanceof Date) return "d"
  return t[1]
}
export function memberBoth(t: readonly [number, string | Date | null | undefined]): string {
  if (t[1] instanceof Date) return "d"
  return t[1] ?? "none"
}
export function memberArg(t: readonly [number, string | Date | null]): number {
  if (t[1] instanceof Date) return 100
  return lengthOf(t[1])
}
export function memberOr(t: readonly [number, string | Date | null]): string {
  if (t[1] instanceof Date) return "d"
  return t[1] || "none"
}
export function memberAnd(t: readonly [number, string | Date | null], y: string | null): string | null {
  if (t[1] instanceof Date) return "d"
  return t[1] && y
}
export function memberChain(t: readonly [number, string | Date | null]): number | undefined {
  if (t[1] instanceof Date) return 100
  return t[1]?.length
}
export function elementRet(xs: readonly (string | Date)[]): string | undefined {
  if (xs[0] instanceof Date) return "d"
  return xs[0]
}
export function elementArg(xs: readonly (string | Date)[]): number {
  if (xs[0] instanceof Date) return 100
  return lengthOf(xs[0] ?? null)
}
export function elementOr(xs: readonly (string | Date)[]): string {
  if (xs[0] instanceof Date) return "d"
  return xs[0] || "none"
}
export function elementAnd(xs: readonly (string | Date)[], y: string | undefined): string | undefined {
  if (xs[0] instanceof Date) return "d"
  return xs[0] && y
}
export function elementChain(xs: readonly (string | Date)[]): number | undefined {
  if (xs[0] instanceof Date) return 100
  return xs[0]?.length
}

// Nil tests of a narrowed value.
export function nilTests(x: string | Date | null, h: Holder): number {
  if (x instanceof Date || h.nullable instanceof Date) return 100
  if (x === null) return h.nullable === null ? 0 : 1
  return h.nullable !== null ? 2 : 3
}

// A second type test of an already narrowed union that may still be absent.
export function secondTypeof(x: string | number | boolean | null): string {
  if (typeof x === "string") return "s"
  if (typeof x === "boolean") return "b"
  return x === null ? "null" : "n"
}
export function secondOr(x: string | number | boolean | null): string {
  if (typeof x === "string" || typeof x === "boolean") return "sb"
  return x === null ? "null" : "n"
}
export function secondUndef(x: string | number | boolean | undefined): string {
  if (typeof x === "string") return "s"
  return typeof x
}
export function lastTypeof(x: string | number | undefined): string {
  if (typeof x === "string") return "s"
  return typeof x
}
export function secondField(h: { readonly f: string | number | boolean | null }): string {
  if (typeof h.f === "string") return "s"
  return typeof h.f === "boolean" ? "b" : "other"
}
export function secondMember(t: readonly [number, string | number | boolean | null]): string {
  if (typeof t[1] === "string") return "s"
  return typeof t[1] === "boolean" ? "b" : "other"
}
export function secondElement(xs: readonly (string | number | boolean)[]): string {
  if (typeof xs[0] === "string") return "s"
  return typeof xs[0]
}
export function secondInstanceof(x: string | number | Date | null): string {
  if (typeof x === "string") return "s"
  return x instanceof Date ? "d" : x === null ? "null" : "n"
}
export function secondInstanceofBoth(x: string | number | Date | null | undefined): string {
  if (x !== null && x !== undefined && typeof x === "string") return "s"
  return x instanceof Date ? "d" : "other"
}
export function secondIsArray(x: string | number | readonly string[] | undefined): string {
  if (typeof x === "number") return "n"
  return Array.isArray(x) ? "a" : "other"
}

// Other places the value lands: a loop, a closure, an object, an array, a conditional, a long chain, a `switch`.
export function loop(y: string | Date | null): number {
  let x: string | Date | null = y
  let n = 0
  if (x instanceof Date) return 100
  while (x !== null) {
    n = n + x.length + 1
    x = null
  }
  return n
}
export function closure(x: string | Date | null, ys: readonly string[]): readonly boolean[] {
  if (x instanceof Date) return []
  return ys.map((y) => (x ?? "z") === y)
}
export function object(x: string | Date | null): { readonly a: string | null } {
  if (x instanceof Date) return { a: "d" }
  return { a: x }
}
export function list(x: string | Date | null): readonly (string | null)[] {
  if (x instanceof Date) return ["d"]
  return [x, x]
}
export function either(x: string | Date | null, c: boolean): string | null {
  if (x instanceof Date) return "d"
  return c ? x : null
}
export function long(x: string | Date | undefined, y: string | undefined): string {
  if (x instanceof Date) return "d"
  return x ?? y ?? x ?? y ?? x ?? y ?? x ?? y ?? x ?? "z"
}
export function chainedElement(xs: readonly (string | Date)[] | undefined): string | undefined {
  if (xs?.[0] instanceof Date) return "d"
  return xs?.[0]
}
export function secondSwitch(x: string | number | boolean | undefined): string {
  if (typeof x === "string") return "s"
  switch (typeof x) {
    case "number":
      return "n"
    case "boolean":
      return "b"
    default:
      return "u"
  }
}

// A predicate that lies: the narrowed read of a `Date` is a model failure, never a string.
function claimsText(x: string | Date | null): x is string | null {
  return x !== null
}
export function lied(x: string | Date | null): string | null {
  return claimsText(x) ? x : null
}
