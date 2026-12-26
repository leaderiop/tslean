// T-P6-173: an element of `unknown[]`, and a tuple member of type `unknown`, read where `Array.isArray` narrowed it in place.

type Any = unknown

export function inPlaceTuple(t: [unknown, string]): number { return Array.isArray(t[0]) ? t[0].length : -1 }
export function inPlaceArray(xs: unknown[]): number { return Array.isArray(xs[0]) ? xs[0].length : -1 }
export function secondMember(t: readonly [string, unknown]): number { return Array.isArray(t[1]) ? t[1].length : -1 }
export function readonlyArray(xs: readonly unknown[]): number { return Array.isArray(xs[0]) ? xs[0].length : -1 }
export function aliased(xs: Any[]): number { return Array.isArray(xs[0]) ? xs[0].length : -1 }
export function variableIndex(xs: unknown[], i: number): number { return Array.isArray(xs[i]) ? xs[i].length : -1 }
export function branch(xs: unknown[]): number { if (Array.isArray(xs[0])) return xs[0].length; return -1 }
export function loop(xs: unknown[]): number { let n = 0; if (Array.isArray(xs[0])) { for (const x of xs[0]) { if (typeof x === "string") n += 1 } } return n }
export function callback(t: [unknown, string]): boolean { return Array.isArray(t[0]) && t[0].some((x) => x === null) }
export function callbackParen(xs: unknown[]): boolean { return Array.isArray(xs[0]) && (xs[0]).some((x) => x === null) }
export function stringKey(t: [unknown, string]): number { return Array.isArray(t["0"]) ? t["0"].length : -1 }
export function returned(xs: unknown[]): unknown[] { return Array.isArray(xs[0]) ? xs[0] : [] }

// The elements of a list the checker types `any[]` are `unknown` values too (T-P6-215).
export function nested(xs: unknown[]): number { return Array.isArray(xs[0]) && Array.isArray(xs[0][0]) ? xs[0][0].length : -1 }
