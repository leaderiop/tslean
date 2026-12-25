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
/** A value the checker infers as records with no tag, at the record its context demands. */
export interface Loose {
  readonly a?: string
  readonly b?: string
}
export function chosen(c: boolean): Loose {
  const x = { a: "1" }
  const y = { b: "2" }
  return c ? x : y
}
export function chosenOrNone(n: number): Loose | undefined {
  const x = { a: "1" }
  const y = { b: "2" }
  return n === 0 ? undefined : n === 1 ? x : y
}
export function listed(): readonly Loose[] {
  const x = { a: "1" }
  const y = { b: "2" }
  return [x, y]
}
export function merged(c: boolean): Loose {
  const x = { a: "1" }
  const y = { b: "2" }
  return { ...(c ? x : y) }
}
export function listedOrNone(c: boolean): readonly Loose[] | undefined {
  const x = { a: "1" }
  const y = { b: "2" }
  return c ? [x, y] : undefined
}
export function listedAsOption(): readonly Loose[] | undefined {
  const x = { a: "1" }
  const y = { b: "2" }
  return [x, y]
}
export function mergedOrNone(c: boolean): Loose | undefined {
  const x = { a: "1" }
  const y = { b: "2" }
  return { ...(c ? x : y) }
}
export function mergedBeside(c: boolean): string | Loose {
  const x = { a: "1" }
  const y = { b: "2" }
  return { ...(c ? x : y) }
}
/** The same inside a literal, whose own type then holds the open record (T-P6-160, review F1). */
export interface Held {
  readonly p: Loose
}
export function heldInField(c: boolean): Held {
  const x = { a: "1" }
  const y = { b: "2" }
  return { p: c ? x : y }
}
export function heldLiterals(c: boolean): { readonly p: Loose; readonly n: number } {
  return { p: c ? { a: "1" } : { b: "2" }, n: 1 }
}
export function heldInTuple(c: boolean): readonly [Loose, number] {
  const x = { a: "1" }
  const y = { b: "2" }
  return [c ? x : y, 1]
}
export function heldTwice(c: boolean): { readonly q: Held } {
  const x = { a: "1" }
  const y = { b: "2" }
  return { q: { p: c ? x : y } }
}
export function nameOfHeld(h: Held): string {
  return `${h.p.a ?? "none"} ${h.p.b ?? "none"}`
}
export function heldInArgument(c: boolean): string {
  const x = { a: "1" }
  const y = { b: "2" }
  return nameOfHeld({ p: c ? x : y })
}
export function heldInList(): { readonly ps: readonly Loose[] } {
  const x = { a: "1" }
  const y = { b: "2" }
  return { ps: [x, y] }
}
export function heldInBinding(c: boolean): string {
  const x = { a: "1" }
  const y = { b: "2" }
  const z: Held = { p: c ? x : y }
  return nameOfHeld(z)
}
export function heldInCallback(cs: readonly boolean[]): readonly Held[] {
  const x = { a: "1" }
  const y = { b: "2" }
  return cs.map((c): Held => ({ p: c ? x : y }))
}
export function heldInOptional(c: boolean): { readonly p?: Loose; readonly n: number } {
  const x = { a: "1" }
  const y = { b: "2" }
  return { p: c ? x : y, n: 1 }
}
export function heldAsOption(c: boolean): Held | undefined {
  const x = { a: "1" }
  const y = { b: "2" }
  return { p: c ? x : y }
}
export function heldBeside(c: boolean): string | Held {
  const x = { a: "1" }
  const y = { b: "2" }
  return { p: c ? x : y }
}
export function heldInSum(n: number): { readonly p: string | Loose } {
  const x = { a: "1" }
  const y = { b: "2" }
  return { p: n === 0 ? "s" : n === 1 ? x : y }
}
export function heldCast(c: boolean): Held {
  const x = { a: "1" }
  const y = { b: "2" }
  return { p: c ? x : y } as Held
}
export function heldSatisfies(c: boolean): Held {
  const x = { a: "1" }
  const y = { b: "2" }
  return { p: c ? x : y } satisfies Held
}
const X = { a: "1" }
const Y = { b: "2" }
export const HELD_LIST: { readonly ps: readonly Loose[] } = { ps: [X, Y] }
export function heldInConstant(): readonly Loose[] {
  return HELD_LIST.ps
}
/** The context names no record that has the literal's fields: the literal's own type stands. */
export function heldOwn(c: boolean): boolean {
  const x = { a: "1" }
  const y = { b: "2" }
  const o = { p: c ? x : y }
  return o.p ? true : false
}
/** And with no context, at the open record. */
export function inferred(c: boolean): boolean {
  const x = { a: "1" }
  const y = { b: "2" }
  const z = c ? x : y
  return z ? true : false
}
export const DEFAULT_STYLE: StyleObj = { date: "full" }
export function fromLiterals(): string {
  return `${formatText({ date: "full" })} ${formatText("long")} ${valueOf({ value: "v", max: 1 })} ${formatText(DEFAULT_STYLE)}`
}
