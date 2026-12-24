// T-P6-112: an array literal of only `undefined` and `null` (and the empty one) where an `unknown` value is taken. The literal
// has no TSIR type of its own when it holds both nils or nothing: it is the list of `unknown` values it builds.

function isList(v: unknown): boolean { return Array.isArray(v) }
function kindAt(v: unknown, i: number): string {
  if (!Array.isArray(v)) return "no list"
  const list: readonly unknown[] = v
  if (i >= list.length) return "past the end"
  const e = list[i]
  return e === null ? "null" : e === undefined ? "undefined" : "other"
}
function elementKind(list: readonly unknown[], i: number): string {
  const e = list[i]
  return e === null ? "null" : e === undefined ? "undefined" : "other"
}

export const BOTH = isList([undefined, null])
export const NUL = isList([null])
export const UND = isList([undefined])
export const EMPTY = isList([])
export const BOTH_0 = kindAt([undefined, null], 0)
export const BOTH_1 = kindAt([undefined, null], 1)
export const BOTH_2 = kindAt([undefined, null], 2)
export const SWAP_0 = kindAt([null, undefined], 0)
export const SWAP_1 = kindAt([null, undefined], 1)
export const NUL_0 = kindAt([null], 0)
export const UND_0 = kindAt([undefined], 0)
export const EMPTY_0 = kindAt([], 0)
export const LIST_0 = elementKind([undefined, null], 0)
export const LIST_1 = elementKind([undefined, null], 1)

const NULLS: readonly null[] = [null, null]
function make(): unknown { return [undefined, null] }
interface Box { readonly held: unknown }

export function both(i: number): string { return kindAt([undefined, null], i) }
export function swapped(i: number): string { return kindAt([null, undefined], i) }
export function nul(i: number): string { return kindAt([null], i) }
export function und(i: number): string { return kindAt([undefined], i) }
export function empty(i: number): string { return kindAt([], i) }
export function bound(i: number): string { const v: unknown = [null, undefined]; return kindAt(v, i) }
export function returned(i: number): string { return kindAt(make(), i) }
export function spread(i: number): string { return kindAt([...NULLS, undefined], i) }
export function chosen(i: number): string { return kindAt(i > 0 ? [undefined, null] : [null, undefined], i) }
export function field(i: number): string { const b: Box = { held: [undefined, null] }; return kindAt(b.held, i) }
