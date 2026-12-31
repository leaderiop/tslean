/** An empty list as the other value of an array (T-P6-326): the checker types `s.match(r) ?? []` as `RegExpMatchArray | []`. */
export function counted(s: string): number { return (s.match(/a/g) ?? []).length }
export function byOr(s: string): number { return (s.match(/a/g) || []).length }
export function firstMatch(s: string): number { return (s.match(/(a)(b)?/) ?? []).length }
export function bound(s: string): number {
  const m = s.match(/a/g) ?? []
  if (m.length === 0) return -1
  return m.length
}
export function first(s: string): string | undefined { return (s.match(/a+/g) ?? [])[0] }
export function captures(s: string): readonly (string | undefined)[] { return s.match(/(a)|(b)/) ?? [] }
export function looped(s: string): number {
  let n = 0
  for (const x of s.match(/a+/g) ?? []) n += x.length
  return n
}
export function destructured(s: string): string {
  const [, a, b] = s.match(/(a)(b)?/) ?? []
  return (a ?? "x") + (b ?? "y")
}
export function inField(s: string): number {
  const o = { m: s.match(/a/g) ?? [] }
  return o.m.length
}
export function each(xs: readonly string[]): readonly number[] { return xs.map((s) => (s.match(/a/g) ?? []).length) }
export function written(x: number[] | []): number { return x.length === 0 ? -1 : x.length }
export function writtenNever(x: never[] | number[]): number { return x.length }
export function optional(x: readonly number[] | [] | undefined): number { return x === undefined ? -1 : x.length }
export function besideText(x: string | string[] | []): number { return x.length }

/** Under a comment of the compiler, which is no specification. */
export function commented(s: string): number {
  //@ts-ignore
  return (s.match(/a/g) ?? []).length
}

/** A match array where strings are expected, with an empty list beside it or without (T-P6-356). */
export function alone(s: string): readonly string[] { const m = s.match(/a/g); return m === null ? ["n"] : m }
export function listed(s: string): readonly string[] { return s.match(/[ab]/g) ?? [] }
export function lengths(s: string): readonly number[] { return (s.match(/a+/g) ?? []).map((x) => x.length) }
export function kept(s: string): readonly string[] { return (s.match(/[ab]/g) ?? []).filter((x) => x !== "b") }
export function spread(s: string): readonly string[] { return ["x", ...(s.match(/a/g) ?? [])] }
