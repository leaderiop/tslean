// T-P6-131: external calls whose receiver, argument, callback or result type holds `T | null | undefined`.

type N = number | null | undefined
interface Point { readonly a: number }

// The result: the element is `T | null`, the member adds `undefined`.
export function plainAt(x: (number | null)[]): number | null | undefined { return x.at(0) }
export function plainGet(x: Map<string, number | null>): number | null | undefined { return x.get("a") }
export function point(m: Map<string, Point | null>, k: string): number | undefined { return m.get(k)?.a }

// The receiver's element holds both nils, and so does the result.
export function mget(m: Map<string, Date | null | undefined>, k: string): number | undefined { return m.get(k)?.getTime() }
export function atBoth(x: readonly N[], i: number): N { return x.at(i) }
export function reversed(x: N[]): N[] { return x.toReversed() }

// An argument that holds both, one nil, or none.
export function includes(x: N[], y: N): boolean { return x.includes(y) }
export function includesOptional(x: N[], y?: number): boolean { return x.includes(y) }
export function includesNumber(x: N[], y: number): boolean { return x.includes(y) }
export function includesNullable(x: N[], y: number | null): boolean { return x.includes(y) }
export function includesNull(x: N[]): boolean { return x.includes(null) }
export function includesUndefined(x: N[]): boolean { return x.includes(undefined) }
export function replaced(x: N[], v: N): N[] { return x.with(0, v) }

// A callback whose parameter holds both: a RangeError when an element is `null`.
export function each(x: N[]): void { x.forEach((v) => { if (v === null) "a".repeat(-1) }) }

// A callback whose result holds one nil: the two calls differ in that nil alone.
export function undefinedToNull(x: N[]): (number | null)[] { return x.flatMap((v) => v === undefined ? [null] : [v]) }
export function nullToUndefined(x: N[]): (number | undefined)[] { return x.flatMap((v) => v === null ? [undefined] : [v]) }

// What is done with the result.
export function isUndefined(x: (number | null)[]): boolean { return x.at(0) === undefined }
export function isNull(x: (number | null)[]): boolean { return x.at(0) === null }
export function orDefault(m: Map<string, string | null>, k: string): string { return m.get(k) ?? "none" }
export function narrowed(m: Map<string, number | null>, k: string): number {
  const v = m.get(k)
  if (v === null) return -1
  if (v === undefined) return -2
  return v
}

// Controls: one nil only, so the external stays on `Option`.
export function onlyUndefined(x: Map<string, number>, k: string): number | undefined { return x.get(k) }
export function onlyNull(x: (number | null)[], y: number | null): boolean { return x.includes(y) }

// One nil only, and still not one external: `undefined` sorts last, `null` sorts as the text "null".
export function sortedNulls(x: (string | null)[]): (string | null)[] { return x.toSorted() }
export function sortedUndefineds(x: (string | undefined)[]): (string | undefined)[] { return x.toSorted() }
