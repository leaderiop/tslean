// T-P6-22 with `noUncheckedIndexedAccess` off (compare-versions' own setting): the checker types `a[i]` as `string`, so
// each member's existing rule decides the shared read (T-P6-27): the option where the use takes `undefined`, refused
// `TSL-E246` where it needs the element.

export function segOr(a: string | string[], i: number): string {
  return a[i] ?? "0"
}

export function segOrFalsy(a: string | string[], i: number): string {
  return a[i] || "0"
}

export function segLength(a: string | string[] | RegExpMatchArray): number {
  return a.length
}
