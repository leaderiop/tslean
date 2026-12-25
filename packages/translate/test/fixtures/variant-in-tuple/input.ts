// T-P6-166: a tuple whose members are narrower than the declared tuple's: one variant of a tagged union, alone or beside
// a nil. The checker types the literal by what it holds (`[{ _tag: "A" }, number]`); the value lands at the declared tuple.

export type U = { readonly _tag: "A"; readonly a: number } | { readonly _tag: "B"; readonly b: string }
export type Pair = readonly [U, number]
export type Noted = { readonly _tag: "N"; readonly n: number; readonly note?: string } | { readonly _tag: "M" }
export interface Holder {
  readonly p: readonly [U, number]
}
/** A record of another declaration that is a value of the variant `A`. */
export interface Apart {
  readonly _tag: "A"
  readonly a: number
}

// The variant alone, in each place of the tuple.
export const one = (n: number): readonly [U, number] => [{ _tag: "A", a: n }, n]
export const last = (n: number): readonly [number, U] => [n, { _tag: "B", b: "bee" }]
export const middle = (n: number): readonly [string, U, number] => ["m", { _tag: "A", a: n }, n]
export const two = (n: number): readonly [U, U] => [{ _tag: "A", a: n }, { _tag: "B", b: "bee" }]
export const single = (n: number): readonly [U] => [{ _tag: "A", a: n }]

// Beside a nil.
export const withUndefined = (n: number): readonly [U | undefined, number] => [n > 0 ? { _tag: "A", a: n } : undefined, n]
export const withNull = (n: number): readonly [U | null, number] => [n > 0 ? { _tag: "A", a: n } : null, n]
export const withBoth = (n: number): readonly [U | null | undefined, number] => [n > 0 ? { _tag: "A", a: n } : n === 0 ? null : undefined, n]
export const presentBoth = (n: number): readonly [U | null | undefined, number] => [{ _tag: "A", a: n }, n]
export const oneNilOfBoth = (n: number): readonly [U | null | undefined, number] => [n > 0 ? { _tag: "A", a: n } : null, n]
// Only the nil: nothing in the literal names the union.
export const onlyUndefined = (n: number): readonly [U | undefined, number] => [undefined, n]
export const onlyNull = (n: number): readonly [number, U | null] => [n, null]
export const onlyNullOfBoth = (n: number): readonly [U | null | undefined, U] => [null, { _tag: "A", a: n }]
export const onlyNils = (n: number): readonly [U | undefined, U | null, number] => [undefined, null, n]

// The other places that give the declared tuple.
export function returned(n: number): readonly [U, number] {
  return [{ _tag: "A", a: n }, n]
}
export function annotated(n: number): readonly [U, number] {
  const p: readonly [U, number] = [{ _tag: "A", a: n }, n]
  return p
}
export function annotatedNil(n: number): readonly [U | undefined, number] {
  const p: readonly [U | undefined, number] = [undefined, n]
  return p
}
export function assigned(n: number): readonly [U, number] {
  let p: readonly [U, number] = [{ _tag: "B", b: "bee" }, 0]
  if (n > 0) p = [{ _tag: "A", a: n }, n]
  return p
}
const tagOf = (p: readonly [U | null | undefined, number]): string => (p[0] === null ? "null" : p[0] === undefined ? "undefined" : p[0]._tag)
export const argument = (n: number): string => tagOf([n > 0 ? { _tag: "A", a: n } : null, n])
export const alias = (n: number): Pair => [{ _tag: "A", a: n }, n]
export const field = (n: number): Holder => ({ p: [{ _tag: "A", a: n }, n] })
export const element = (n: number): readonly (readonly [U, number])[] => [[{ _tag: "A", a: n }, n], [{ _tag: "B", b: "bee" }, 0]]
export const optional = (n: number): readonly [U, number] | undefined => (n > 0 ? [{ _tag: "A", a: n }, n] : undefined)
export const nested = (n: number): readonly [readonly [U, number], U | null] => [[{ _tag: "A", a: n }, n], { _tag: "B", b: "bee" }]
export const mapped = (n: number): readonly (readonly [U, number])[] => [n, 0].map((x): readonly [U, number] => [{ _tag: "A", a: x }, x])
export const listMember = (n: number): readonly [readonly U[], number] => [[{ _tag: "A", a: n }], n]
export const nilList = (n: number): readonly [readonly (U | undefined)[], U | null] => [[undefined], { _tag: "A", a: n }]
export const optionalField = (n: number): readonly [Noted, number] => [{ _tag: "N", n }, n]
// Nothing but the declared type names the payload of the nil.
export function readBesideNil(n: number): number {
  const p: readonly [U | undefined, number] = [undefined, n]
  return p[1]
}
export function readBesideNull(n: number): number {
  const ps: readonly (readonly [U | null | undefined, number])[] = [[null, n]]
  return ps.length
}
export function singleNil(n: number): number {
  const p: readonly [U | undefined] = [undefined]
  return p.length + n
}
export const nilOfOption = (n: number): readonly [U | undefined, U] => [undefined as U | undefined, { _tag: "A", a: n }]
/** A function of fewer parameters than the member's type, called with both. */
export function callback(n: number): number {
  const p: readonly [(a: number, b: number) => number, U] = [(a) => a + 1, { _tag: "A", a: n }]
  const [f] = p
  return f(n, 5)
}

// A tuple that is not a literal: read once, and converted member by member.
const made = (n: number): readonly [Apart, number] => [{ _tag: "A", a: n }, n + 1]
export const called = (n: number): readonly [U, number] => made(n)
export const passed = (p: readonly [Apart, number]): readonly [U | undefined, number] => p
export const widened = (p: readonly [number, string]): readonly [number | undefined, string | null] => p

// Controls: the literal already has the declared type.
export const bothVariants = (n: number): readonly [U, number] => [n > 0 ? { _tag: "A", a: n } : { _tag: "B", b: "bee" }, n]
export const whole = (u: U, n: number): readonly [U, number] => [u, n]
