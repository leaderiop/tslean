// T-P6-22: a union of a string and arrays of strings (`string | string[] | RegExpMatchArray`) is a sum discriminated by
// `typeof` / `Array.isArray`; the reads its members share (`length`, `x[i]`) lower to a match over it. The
// `compareSegments` shape is compare-versions@497a7e0 `src/utils.ts` (its `compareStrings` needs `String` of a union,
// T-P6-18, so a string comparison stands in for it). `noUncheckedIndexedAccess` is on here; `flag-off/` has it off.

const compareStrings = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

export function compareSegments(a: string | string[], b: string | string[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const r = compareStrings(a[i] || "0", b[i] || "0")
    if (r !== 0) return r
  }
  return 0
}

/** The census shape itself: the match array is a third member, the same `Array.isArray` kind as `string[]`. */
export function compareMatched(a: string | string[] | RegExpMatchArray, b: string | string[] | RegExpMatchArray): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const r = compareStrings(a[i] || "0", b[i] || "0")
    if (r !== 0) return r
  }
  return 0
}

export function segLength(a: string | string[]): number {
  return a.length
}

export function segAt(a: string | string[], i: number): string | undefined {
  return a[i]
}

export function matchedAt(a: string | string[] | RegExpMatchArray, i: number): string | undefined {
  return a[i]
}

export function kindOf(a: string | string[]): string {
  return typeof a === "string" ? "s" + a.length : "a" + a.length
}

export function isList(a: string | string[]): boolean {
  return Array.isArray(a)
}

export function listFirst(a: string | string[]): string {
  if (Array.isArray(a)) return a[0] ?? "-"
  return a
}

export function optionalIsList(a?: string | string[]): boolean {
  return Array.isArray(a)
}

/** Of both nils (`TsLean.Nilable`), `Array.isArray` is not emitted: the translator refuses it (TSL-E500). */
export function nilIsList(a?: string | string[] | null): boolean {
  return Array.isArray(a)
}

/** `?.` on the union itself (never absent) is the plain read. */
export function chainedLength(a: string | string[]): number {
  return a?.length
}

export function chainedAt(a: string | string[], i: number): string | undefined {
  return a?.[i]
}

/** An optional chain on an optional string (no union) is unchanged. */
export function optionalStringLength(s?: string): number | undefined {
  return s?.length
}

export function isObject(a: string | string[]): boolean {
  return typeof a === "object"
}

export function truthy(a: string | string[]): boolean {
  return a ? true : false
}

export function optionalLength(a?: string | string[]): number {
  return a === undefined ? -1 : a.length
}

/** A string, its split segments and its match array cross into the unions at the call sites (the conversion catalogue). */
export function splitAgainst(v: string, w: string): number {
  return compareSegments(v.split("."), w)
}

export function splitIntoMatched(v: string, w: string): number {
  return compareMatched(v.split("."), w.split("."))
}

export function matchAgainst(v: string, w: string): number {
  const m = v.match(/(\d+)\.(\d+)(?:\.(\d+))?/)
  if (!m) return -2
  return compareMatched(m, w)
}

export function numberOrList(a: number | string[]): number {
  return typeof a === "number" ? a : a.length
}

// Refused: each read the members do not share, or a use that needs one kind (TSL-E214, TSL-E303, TSL-E219).
export function sliced(a: string | string[]): number {
  return a.slice(1).length
}

export function sameSegments(a: string | string[], b: string | string[]): boolean {
  return a === b
}

export function shown(a: string | string[]): string {
  return `${a}`
}

export function picked(a: string | string[], b: string | string[], c: boolean): number {
  return (c ? a : b).length
}

export function optionalChain(a?: string | string[]): number | undefined {
  return a?.length
}

export function optionalChainAt(a?: string | string[]): string | undefined {
  return a?.[0]
}

/** A property both kinds have other than `length` (`Object.prototype`'s): not a read the model shares. */
export function constructorOf(a: string | string[]): boolean {
  return a.constructor === Array
}
