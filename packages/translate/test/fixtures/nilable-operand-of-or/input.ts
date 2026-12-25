// T-P6-184: `||`, `&&` and `??` beside an operand that may be `null` and `undefined`.
type A = { readonly k: "a"; readonly n: number }

// The nilable operand on the right: the left one lands in a `T | null | undefined` value.
export function f1(s: string, q: number | null | undefined): number {
  if (s || q) return 1
  return 0
}
export function f3(m: number, q: number | null | undefined): number | null | undefined {
  return m || q
}
export function f5(s: string, q: string | null | undefined): number {
  if (s || q) return 1
  return 0
}
export function f6(m: number, q: A | null | undefined): number {
  if (m || q) return 1
  return 0
}
export function f8(n: boolean, q: A | null | undefined): number {
  if (n && q) return 1
  return 0
}
export function boolOr(n: boolean, q: number | null | undefined): number {
  if (n || q) return 1
  return 0
}
export function boolAnd(n: boolean, q: number | null | undefined): boolean | number | null | undefined {
  return n && q
}
export function mixed(s: string, q: number | null | undefined): string | number | null | undefined {
  return s || q
}
export function negated(s: string, q: number | null | undefined): number {
  return !(s || q) ? 1 : 0
}
export function bound(s: string, q: number | null | undefined): number {
  const c = s || q
  if (c) return 1
  return 0
}
export function fallible(m: number, q: number | null | undefined): number | null | undefined {
  return m || f3(0, q)
}
// One nil only: an `Option`, tested as itself.
export function oneNil(m: number, q: number | undefined): number | undefined {
  return m || q
}
export function emptyText(s: "" | "a", q: number | null | undefined): string | number | null | undefined {
  return s || q
}
export function zeroOrFive(m: 0 | 5, q: number | null | undefined): number | null | undefined {
  return m || q
}

// The nilable operand on the left: both of its nils select the right one.
export function f7(q: A | null | undefined, a: number | undefined): number {
  if (q || a) return 1
  return 0
}
export function wider(q: string | null | undefined, a: number | undefined): string | number | undefined {
  return q || a
}
export function widerNull(q: string | null | undefined, a: number | null): string | number | null {
  return q || a
}
export function widerBound(q: string | null | undefined, a: number | undefined): number {
  const c = q || a
  if (c) return 1
  return 0
}
export function coalesced(q: string | null | undefined, a: number | undefined): string | number | undefined {
  return q ?? a
}
export function sameKind(q: number | null | undefined, a: number | undefined): number | undefined {
  return q || a
}
export function widerFallible(q: string | null | undefined, a: number | undefined): string | number | undefined {
  return q || sameKind(null, a)
}
export function zeroLeft(q: 0 | null | undefined): number {
  return q || 5
}
export function zeroOrSevenLeft(q: 0 | 7 | null | undefined): number {
  return q || 5
}
export function falseLeft(q: false | null | undefined, a: true | undefined): boolean | undefined {
  return q || a
}
export function flagLeft(q: boolean | null | undefined): boolean | number {
  return q || 5
}
export function zeroLeftOption(q: 0 | null | undefined, a: 5 | undefined): number | undefined {
  return q || a
}
export function emptyLeft(q: "" | "a" | null | undefined, a: number | undefined): string | number | undefined {
  return q || a
}
export function emptyLeftPlain(q: "" | "a" | null | undefined, a: number): string | number {
  return q || a
}
type M = number | undefined
export function aliased(q: number | null | undefined, a: M): M {
  return q || a
}
export function coalescedFallible(q: string | null | undefined, a: number | undefined): string | number | undefined {
  return q ?? sameKind(null, a)
}
export function chain(q: string | null | undefined, m: number, p: number | null | undefined): number {
  if ((q || m) || p) return 1
  return 0
}
export function unionLeft(q: string | number | null | undefined, a: boolean | undefined): string | number | boolean | undefined {
  return q || a
}
export function enumLeft(q: "x" | "y" | null | undefined, a: "z" | undefined): string | undefined {
  return q || a
}
export function arrayLeft(q: readonly string[] | null | undefined, a: number | undefined): number {
  if (q || a) return 1
  return 0
}
export function datesLeft(q: Date | null | undefined, a: number | undefined): number {
  if (q || a) return 1
  return 0
}

// Refused: the model has no truthiness for a `RegExp`.
export function pattern(q: RegExp | null | undefined, a: RegExp): RegExp {
  return q || a
}
