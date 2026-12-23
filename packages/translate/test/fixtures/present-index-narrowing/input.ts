/** T-P6-104: a present array element or tuple member of a union, after the checker narrowed the union to fewer members
 * and excluded every nil. */

export type Mixed = string | Date

function lengthOf(x: string): number {
  return x.length
}

// An array element: a value.
export function elemRet(xs: readonly (string | Date)[]): string {
  if (xs[0] === undefined || xs[0] instanceof Date) return "d"
  return xs[0]
}
export function elemArg(xs: readonly (string | Date)[]): number {
  if (xs[0] === undefined || xs[0] instanceof Date) return 100
  return lengthOf(xs[0]) + xs[0].length
}
export function elemDate(xs: readonly (string | Date)[]): number {
  if (xs[0] === undefined || typeof xs[0] === "string") return 100
  return xs[0].getTime()
}
export function elemWider(xs: readonly (string | Date)[]): string | Date {
  if (xs[0] === undefined || xs[0] instanceof Date) return "d"
  return xs[0]
}
export function elemSub(xs: readonly (string | number | boolean)[]): number | boolean {
  if (xs[0] === undefined || typeof xs[0] === "string") return 100
  return xs[0]
}
export function elemBound(xs: readonly (string | Date)[]): number {
  if (xs[0] === undefined || xs[0] instanceof Date) return 100
  const y = xs[0]
  let z = xs[0]
  z = z + "!"
  return y.length + z.length
}
export function elemAt(xs: readonly (string | Date)[], i: number): string {
  if (xs[i] === undefined || xs[i] instanceof Date) return "d"
  return xs[i]
}
export function elemConstIndex(xs: readonly (string | number)[]): number {
  let n = 0
  for (const i of [0, 1, 2]) {
    if (typeof xs[i] === "number") n = n + xs[i]
  }
  return n
}
export function elemOptional(xs: readonly (string | Date | undefined)[]): string {
  if (xs[0] === undefined || xs[0] instanceof Date) return "d"
  return xs[0]
}
export function elemChained(xs: readonly (string | Date)[] | undefined): string {
  if (xs?.[0] === undefined || xs[0] instanceof Date) return "d"
  return xs[0]
}
export function elemAlias(xs: readonly Mixed[]): string {
  if (xs[0] === undefined || xs[0] instanceof Date) return "d"
  return xs[0]
}
// Its truthiness, and a second type test.
export function elemTruthy(xs: readonly (string | number)[]): number {
  if (xs[0] === undefined || typeof xs[0] === "string") return 100
  return xs[0] ? 1 : 0
}
export function elemOr(xs: readonly (string | Date)[]): string {
  if (xs[0] === undefined || xs[0] instanceof Date) return "d"
  return xs[0] || "none"
}
export function elemTypeof(xs: readonly (string | number | boolean)[]): string {
  if (xs[0] === undefined || typeof xs[0] === "string") return "s"
  return typeof xs[0]
}
export function elemInstanceof(xs: readonly (string | number | Date)[]): string {
  if (xs[0] === undefined || typeof xs[0] === "string") return "s"
  return xs[0] instanceof Date ? "d" : "n"
}

// A tuple member that is always there.
export function memberRet(t: readonly [number, string | Date]): string {
  if (t[1] instanceof Date) return "d"
  return t[1]
}
export function memberFirst(t: readonly [string | Date, number]): string {
  if (t[0] instanceof Date) return "d"
  return t[0]
}
export function memberOnly(t: readonly [string | Date]): string {
  if (t[0] instanceof Date) return "d"
  return t[0]
}
export function memberArg(t: readonly [number, string | Date]): number {
  if (t[1] instanceof Date) return 100
  return lengthOf(t[1]) + t[1].length
}
export function memberDate(t: readonly [number, string | Date]): number {
  if (typeof t[1] === "string") return 100
  return t[1].getTime()
}
export function memberList(t: readonly [number, string | readonly string[]]): number {
  if (typeof t[1] === "string") return 100
  return t[1].length
}
export function memberSub(t: readonly [number, string | number | boolean]): number | boolean {
  if (typeof t[1] === "string") return 100
  return t[1]
}
export function memberBound(t: readonly [number, string | Date]): number {
  if (t[1] instanceof Date) return 100
  const y = t[1]
  return y.length
}
export function memberTruthy(t: readonly [number, string | number]): number {
  if (typeof t[1] === "string") return 100
  return t[1] ? 1 : 0
}
export function memberAnd(t: readonly [number, string | Date], y: string): string {
  if (t[1] instanceof Date) return "d"
  return t[1] && y
}
export function memberTypeof(t: readonly [number, string | number | boolean]): string {
  if (typeof t[1] === "string") return "s"
  return typeof t[1]
}
export function memberInstanceof(t: readonly [number, string | number | Date]): string {
  if (typeof t[1] === "string") return "s"
  return t[1] instanceof Date ? "d" : "n"
}
export function memberSwitch(t: readonly [number, string | number | boolean]): number {
  switch (typeof t[1]) {
    case "string":
      return t[1].length
    case "number":
      return t[1]
    default:
      return 100
  }
}
export function memberField(h: { readonly t: readonly [number, string | Date] }): string {
  return h.t[1] instanceof Date ? "d" : h.t[1]
}
export function memberClosure(t: readonly [number, string | Date], ys: readonly string[]): readonly boolean[] {
  return ys.map((y) => !(t[1] instanceof Date) && t[1] === y)
}

// A tuple member that may be a nil.
export function nullRet(t: readonly [number, string | Date | null]): string {
  if (t[1] === null || t[1] instanceof Date) return "d"
  return t[1]
}
export function undefRet(t: readonly [number, string | Date | undefined]): string {
  if (t[1] === undefined || t[1] instanceof Date) return "d"
  return t[1]
}
export function bothRet(t: readonly [number, string | Date | null | undefined]): string {
  if (t[1] === undefined || t[1] === null || t[1] instanceof Date) return "d"
  return t[1]
}
export function nullTruthy(t: readonly [number, string | number | null]): number {
  if (t[1] === null || typeof t[1] === "string") return 100
  return t[1] ? 1 : 0
}
export function bothTruthy(t: readonly [number, string | number | null | undefined]): number {
  if (t[1] === undefined || t[1] === null || typeof t[1] === "string") return 100
  return t[1] ? 1 : 0
}
export function nullTypeof(t: readonly [number, string | number | boolean | null]): string {
  if (t[1] === null || typeof t[1] === "string") return "s"
  return typeof t[1]
}
export function bothTypeof(t: readonly [number, string | number | boolean | null | undefined]): string {
  if (t[1] === undefined || t[1] === null || typeof t[1] === "string") return "s"
  return typeof t[1] === "boolean" ? "b" : "n"
}

// Nothing is narrowed: the read is the union.
export function whole(t: readonly [number, string | Date], xs: readonly (string | Date)[]): string | Date {
  return xs[0] ?? t[1]
}

export function boundWhole(xs: readonly (string | Date)[]): string | Date {
  if (xs[0] === undefined) return "d"
  const y = xs[0]
  return y
}
export function boundText(xs: readonly string[]): number {
  if (xs[0] === undefined) return 100
  const y = xs[0]
  return y.length
}

// Predicates that lie: the narrowed read of a `Date` is a model failure, never a string.
function claims(x: string | Date | undefined): x is string {
  return x !== undefined
}
export function liedMember(t: readonly [number, string | Date]): string {
  return claims(t[1]) ? t[1] : "none"
}
export function liedElem(xs: readonly (string | Date)[]): string {
  return claims(xs[0]) ? xs[0] : "none"
}
export function liedBound(xs: readonly (string | Date)[]): string {
  if (!claims(xs[0])) return "none"
  const y = xs[0]
  return y
}
