// Destructuring declarations with a type annotation (T-P6-137): the value flows into the annotation, as the value of
// `const x: T = e` does, and each name is read from it at `T`. Checked against Node by `annotated-pattern.test.ts`.

export interface Wide {
  readonly n: number
  readonly m?: number
}
export interface Options {
  readonly size: number
}

/** A record literal without the optional field. */
export function missingField(n: number): number {
  const { n: a, m }: Wide = { n }
  return m === undefined ? a + 1 : m
}
export function missingDefault(n: number): number {
  const { n: a, m = 7 }: Wide = { n }
  return a + m
}
export function presentField(n: number): number {
  const { n: a, m = 7 }: Wide = { n, m: 2 }
  return a + m
}
/** A `string` flows into a union of primitives. */
export function unionTest(s: string): string {
  const { a }: { a: string | number } = { a: s }
  return typeof a === "string" ? a : "number"
}
export function unionKind(s: string, n: number, first: boolean): string {
  const { a }: { a: string | number } = first ? { a: s } : { a: n }
  return typeof a
}
export function unionValue(n: number): string | number {
  const { a }: { a: string | number } = { a: n }
  return a
}
/** Each member of a union with a record. */
export function recordMember(n: number): string {
  const { o }: { o: string | Options } = { o: { size: n } }
  return typeof o
}
export function textMember(s: string): string {
  const { o }: { o: string | Options } = { o: s }
  return typeof o === "string" ? o : "record"
}
/** A value into an option. */
export function optional(n: number): number {
  const { a, b }: { a: number | undefined; b: number | null } = { a: n, b: n }
  return (a ?? 100) + (b ?? 100)
}
/** Array patterns over an array and a tuple annotation (a tuple whose members change type has no conversion, with a pattern or not). */
export function arrayPattern(s: string, n: number): string {
  const [a, b, c]: (string | number)[] = [s, n]
  return `${typeof a} ${typeof b} ${typeof c}`
}
export function tuplePattern(s: string, n: number): string {
  const [a, , b = 4]: readonly [string, boolean, number] = [s, true, n]
  return `${a} ${b}`
}
/** Nested patterns, the inner temp at the inner annotation. */
export function nested(s: string, n: number): string {
  const { o: { a, w: { m = 5 } }, xs: [x] }: { o: { a: string | number; w: Wide }; xs: (string | number)[] } = { o: { a: s, w: { n } }, xs: [n, s] }
  return `${typeof a} ${m} ${typeof x}`
}
/** `let`: a name takes another member of its declared union. */
export function reassigned(s: string, n: number): string {
  let { a }: { a: string | number } = { a: s }
  const before = typeof a
  a = n
  return `${before} ${typeof a}`
}
/** A `for` initialiser. */
export function loopHead(s: string, n: number): string {
  let out = ""
  for (let { i, a }: { i: number; a: string | number } = { i: 0, a: s }; i < n; i++) {
    out = `${out}${typeof a}`
  }
  return out
}
