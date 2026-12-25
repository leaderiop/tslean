// T-P6-22 edges of the array member: what maps to it, and what keeps the existing refusal.

/** A local type named like the ES match array is no match array: a union of it with a string has a record member, as any other
 * record's has (T-P6-206). */
interface RegExpMatchArray {
  readonly hit: number
}

export function shadowed(a: string | RegExpMatchArray): number {
  return typeof a === "string" ? 0 : a.hit
}

/** An array of another element is not the array member (out of scope): TSL-E103 as before. */
export function numbers(a: string | number[]): number {
  return typeof a === "string" ? 0 : a.length
}

/** Arrays nested in arrays: not an array of strings. */
export function nested(a: string | string[][]): number {
  return typeof a === "string" ? 0 : a.length
}

/** Two array members that differ (here in `readonly`) cannot be told apart by `Array.isArray`: refused, named. */
export function twoArrays(a: string | string[] | readonly string[]): number {
  return typeof a === "string" ? 0 : a.length
}

/** A read-only array of strings is the array member, read-only. */
export function readonlyList(a: string | readonly string[]): number {
  return a.length
}

/** An array of a union of string literals (an enum of strings) is the array member, of that element. */
export function tags(a: string | ("x" | "y")[]): number {
  return a.length
}

/** An array of objects, and of symbols, is not the array member: the mapping tried for it is rolled back (no record
 * declaration and no element refusal is left behind), and the union keeps TSL-E103. */
export function records(a: string | { x: number }[]): number {
  return typeof a === "string" ? 0 : a.length
}

export function symbols(a: string | symbol[]): number {
  return typeof a === "string" ? 0 : a.length
}

/** The `exec` match array is a match array too: the array member is its `(string | undefined)[]`. */
export function execLen(a: string | RegExpExecArray): number {
  return a.length
}

/** `re.exec(s)` crosses into the union at the call site, once its `null` is ruled out. */
export function execAgainst(v: string): number {
  const m = /(\d+)\.(\d+)/.exec(v)
  if (m === null) return -1
  return execLen(m)
}
