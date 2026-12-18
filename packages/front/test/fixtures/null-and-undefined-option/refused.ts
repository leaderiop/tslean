// T-P6-56: forms over `T | null | undefined` the translator has no emission for. Each is refused at translation
// (TSL-E500), never emitted as Lean that conflates the nils or fails to elaborate.

export function sameNilable(a?: number | null, b?: number | null): boolean {
  return a === b
}
export function againstValue(a?: number | null): boolean {
  return a === 3
}
export function concat(a?: string | null): string {
  return `${a}`
}
export function typeOfIt(a?: number | null): string {
  return typeof a
}
export function andIt(a?: number | null): number | null | undefined {
  return a && 1
}
export function chainNullField(b?: { readonly v: number | null } | null): number | null | undefined {
  return b?.v
}
// An element read of an array of `T | null` (`T | null | undefined` with `noUncheckedIndexedAccess`): `null` is an
// element and `undefined` the missing index; the read has no emission that keeps them apart (T-BLT-15).
export function elementAt(xs: readonly (number | null)[], i: number): number | null | undefined {
  return xs[i]
}
