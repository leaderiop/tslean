// T-P6-160: records with no tag, run against Node by `packages/translate/test/untagged-record-union.test.ts`. Every function
// here is extracted and translated.

export type Style = "full" | "long" | "short"
/** tempo's `FormatStyleObj` and `Format`. */
export type StyleObj = { date: Style; time: Style } | { date: Style } | { time: Style }
export type Format = Style | StyleObj | (string & {})

export interface AtLeast {
  readonly value: string
  readonly min: number
}
export interface AtMost {
  readonly value: string
  readonly max: number
  readonly note?: string
}
export type Bound = AtLeast | AtMost

// A value of the union: tested, passed, held, and read at the fields every member declares.
export function truthy(x: StyleObj): boolean {
  return x ? true : false
}
export function formatText(x: Format): string {
  return typeof x === "string" ? x : "styled"
}
export function formatKind(x: Format): string {
  return typeof x
}
export function onlyObject(x: Format): string {
  return typeof x === "object" ? formatText(x) : `text ${x}`
}
export function valueOf(x: Bound): string {
  return x.value
}
export function destructured({ value }: Bound): string {
  return value
}
export function absent(x?: Bound): string {
  return x === undefined ? "none" : x.value
}
export function values(xs: readonly Bound[]): readonly string[] {
  return xs.map((x) => x.value)
}
export function first(xs: readonly Bound[]): string {
  const x = xs[0]
  return x === undefined ? "none" : valueOf(x)
}
export function shared(x: { date: Style; time: Style } | { date: Style }): Style {
  return x.date
}
/** One literal value of `kind` in both members: a shared field, no tag. */
export function sameKind(x: { kind: "at"; min: number } | { kind: "at"; max: number }): string {
  return x.kind
}
export function onlyValue(x: Bound): { readonly value: string } {
  return x
}

/** A record that holds the union: one recursive family. */
export interface Tree {
  readonly name: string
  readonly next: { leaf: string } | { sub: Tree }
}
export function treeName(t: Tree): string {
  return t.next ? t.name : "none"
}

// A value into the union: each member, a wider union, a copy.
export function made(which: number): StyleObj {
  if (which === 0) return { date: "full", time: "short" }
  return which === 1 ? { date: "long" } : { time: "short" }
}
export function madeBound(low: boolean, n: number): Bound {
  if (low) return { value: "low", min: n }
  return { value: "high", max: n, note: "n" }
}
export function whole(x: { date: Style; time: Style }): StyleObj {
  return x
}
export function widened(x: { date: Style; time: Style } | { date: Style }): StyleObj {
  return x
}
export function copied(x: Bound): Bound {
  return { ...x, value: "copy" }
}
export function reassigned(b: boolean): string {
  let x: Bound = { value: "a", min: 1 }
  if (b) x = { value: "b", max: 2 }
  return valueOf(x)
}
export const DEFAULT_STYLE: StyleObj = { date: "full" }
export function fromLiterals(): string {
  return `${formatText({ date: "full" })} ${formatText("long")} ${valueOf({ value: "v", max: 1 })} ${formatText(DEFAULT_STYLE)}`
}
