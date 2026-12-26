// T-P6-297: a key that is there and holds `undefined` or `null`, where a record flows into a union of records with no tag.
// `"b" in u` is `true` for it in Node; the open record of the union has the key only with a value.
export type U = { readonly a: number } | { readonly b: string }
export type V = { readonly a: number; readonly c?: string } | { readonly b: string }
export type Rec = { readonly a: number } | { readonly b: { readonly n: number } }
export type Tagged = { readonly k: "x"; readonly u: U } | { readonly k: "y" }
export type Absent = "s" | undefined
export type Common = { readonly n: string | undefined; readonly a: string } | { readonly n: string | undefined; readonly b: string }
export type Wide = { readonly a: string } | { readonly b: string } | { readonly n: string }
type Kinds = { readonly k: "x"; readonly a: number; readonly b?: string } | { readonly k: "y"; readonly a: number; readonly b: string }
type Kinded = { readonly k: "x" | "y"; readonly a: number } | { readonly k: "x" | "y"; readonly b: string }
type Nil = { readonly a: number; readonly b: undefined }

export function hasB(u: U): boolean {
  return "b" in u
}

// --- The key may hold no value: refused.
export function local(): boolean {
  const w = { a: 0, b: undefined }
  const u: U = w
  return "b" in u
}
export function literal(): boolean {
  const u: U = { a: 0, b: undefined }
  return "b" in u
}
export function shorthand(b: string | undefined): U {
  return { a: 0, b }
}
export function param(w: Nil): boolean {
  return hasB(w)
}
export function nullKey(w: { readonly a: number; readonly b: null }): U {
  return w
}
export function maybe(w: { readonly a: number; readonly b: string | undefined }): U {
  return w
}
export function maybeBoth(w: { readonly a: number; readonly b: string | null | undefined }): U {
  return w
}
export function aliased(w: { readonly a: number; readonly b: Absent }): U {
  return w
}
export function maybeRecord(w: { readonly a: number; readonly b: { readonly n: number } | undefined }): Rec {
  return w
}
export function optional(w: { readonly a: number; readonly b?: string }): U {
  return w
}
export function optionalOfMember(): V {
  const w: { readonly a: number; readonly c?: string } = { a: 0 }
  return w
}
export function cast(): boolean {
  const w = { a: 0, b: undefined }
  return "b" in (w as U)
}
export function element(xs: readonly Nil[]): readonly U[] {
  return xs
}
export function inList(w: Nil): readonly U[] {
  return [w]
}
export function fieldOfField(): boolean {
  const w = { u: { a: 0, b: undefined } }
  const h: { readonly u: U } = w
  return "b" in h.u
}
export function inVariant(): Tagged {
  const w = { k: "x" as const, u: { a: 0, b: undefined } }
  return w
}
export function mapValue(m: ReadonlyMap<string, Nil>): ReadonlyMap<string, U> {
  return m
}
function make(): Nil {
  return { a: 0, b: undefined }
}
export function ofResult(): boolean {
  return hasB(make())
}
export function functionResult(f: () => Nil): () => U {
  return f
}
export function assigned(w: Nil): boolean {
  let u: U = { a: 1 }
  u = w
  return "b" in u
}
export function besideText(w: Nil): string | U {
  return w
}
export function arm(c: boolean, w: Nil): U {
  return c ? { b: "s" } : w
}
export function copied(): U {
  const w = { a: 0, b: undefined }
  return { ...w }
}
export function merged(c: boolean, b: string | undefined): U {
  return { a: 0, ...(c ? { b } : {}) }
}
export function mergedElse(c: boolean, b: string | undefined): U {
  return { a: 0, ...(c ? {} : { b }) }
}
export function firstArm(n: number, b: string | undefined): U | undefined {
  return n === 0 ? { a: 1, ...(b !== "" ? { b } : {}) } : n === 1 ? undefined : { a: 1, ...(b !== undefined ? { b } : {}) }
}
export function lastArm(n: number, b: string | undefined): U | undefined {
  return n === 0 ? { a: 1, ...(b !== undefined ? { b } : {}) } : n === 1 ? undefined : { a: 1, ...(b !== "" ? { b } : {}) }
}
export function taggedArm(n: number, s: Kinds, b: string | undefined): Kinded | undefined {
  return n === 0 ? s : n === 1 ? undefined : { k: "x", a: 1, ...(b !== undefined ? { b } : {}) }
}
function perhaps(c: boolean, b: string | undefined): { readonly b: string | undefined } | undefined {
  return c ? { b } : undefined
}
export function copiedOrNone(c: boolean, b: string | undefined): U {
  return { ...perhaps(c, b), a: 0 }
}
/** The key of the outer record holds a value, the one of the record below does not. */
export function sameNameBelow(w: Nil, b: string | undefined): { readonly b?: string; readonly u: U } {
  return { u: w, ...(b !== undefined ? { b } : {}) }
}
/** A field that every member of the first union requires, and one member of the second. */
export function requiredElsewhere(c: Common): Wide {
  return c
}
function makeCommon(): Common {
  return { n: undefined, a: "x" }
}
export function copiedRequired(c: boolean): Wide {
  return { a: "x", ...(c ? makeCommon() : {}) }
}
/** The merge is built at the open record itself: the checker gives it no record of its own. */
export function mergedAtUnion(c: boolean): U {
  return { a: 0, ...(c ? { b: undefined } : {}) }
}
export function copiedAtUnion(c: boolean): U {
  const w = { b: undefined }
  return { a: 0, ...(c ? w : {}) }
}
class Held {
  readonly a = 0
  readonly b = undefined
}
export function instance(): U {
  return new Held()
}
const CONSTANT = { a: 0, b: undefined }
export function ofConstant(): U {
  return CONSTANT
}
export function pushed(w: Nil): readonly U[] {
  const xs: U[] = []
  xs.push(w)
  return xs
}
/** Records that hold themselves: the walk meets the two types of the build again below it, where no build shows the key. */
type Chained = { readonly a: number; readonly h: Chain | undefined } | { readonly b: string; readonly h: Chain | undefined }
interface Chain {
  readonly v: Chained
}
interface NilChain {
  readonly v: { a: number; b?: string | undefined; h: NilChain | undefined }
}
export function sameBelow(b: string | undefined, h: NilChain | undefined): Chained {
  return { a: 0, h, ...(b !== undefined ? { b } : {}) }
}
export function sameBelowOrNone(n: number, b: string | undefined, h: NilChain | undefined): Chained | undefined {
  return n === 0 ? undefined : { a: 0, h, ...(b !== undefined ? { b } : {}) }
}
export function sameBelowBesideText(b: string | undefined, h: NilChain | undefined): string | Chained {
  return { a: 0, h, ...(b !== undefined ? { b } : {}) }
}
type Listed = { readonly a: number; readonly h: List } | { readonly b: string; readonly h: List }
interface List {
  readonly vs: readonly Listed[]
}
interface NilList {
  readonly vs: readonly { a: number; b?: string | undefined; h: NilList }[]
}
export function sameBelowInList(b: string | undefined, h: NilList): Listed {
  return { a: 0, h, ...(b !== undefined ? { b } : {}) }
}

// --- The key holds a value whenever it is there: admitted.
export function valued(b: string): U {
  return { a: 0, b }
}
export function every(w: { readonly a: number; readonly b: string }): U {
  return w
}
export function leftOut(a: number, b: string | undefined): U {
  return { a, ...(b !== undefined ? { b } : {}) }
}
export function leftOutInArm(c: boolean, b: string | undefined): U {
  return c ? { b: "s" } : { a: 1, ...(b !== undefined ? { b } : {}) }
}
export function leftOutOrNone(c: boolean, b: string | undefined): U | undefined {
  return c ? undefined : { a: 1, ...(b !== undefined ? { b } : {}) }
}
export function leftOutBesideText(b: string | undefined): string | U {
  return { a: 1, ...(b !== undefined ? { b } : {}) }
}
export function leftOutNested(b: string | undefined): U {
  return { a: 1, ...{ ...(b !== undefined ? { b } : {}) } }
}
export function overridden(w: Nil): U {
  return { ...w, b: "x" }
}
export function present(b: string | undefined): U {
  return b === undefined ? { a: 0 } : { a: 0, b }
}
export function leftOutInArms(n: number, b: string | undefined): U | undefined {
  return n === 0 ? { a: 1, ...(b !== undefined ? { b } : {}) } : n === 1 ? undefined : { a: 2, ...(b === undefined ? {} : { b }) }
}
export function overriddenInside(c: boolean): U {
  const w = { b: undefined }
  return { a: 1, ...(c ? { ...w, b: "x" } : {}) }
}
export function leftOutTagged(n: number, b: string | undefined): Kinded | undefined {
  return n === 0 ? { k: "x", a: 1, ...(b !== undefined ? { b } : {}) } : n === 1 ? undefined : { k: "y", a: 2, b: "s" }
}
export function copiedUnion(u: U): U {
  return { ...u }
}
/** The merge is itself records with no tag, each with an `n`. */
export function builtCommon(c: boolean, n: string | undefined): Common {
  return { n, ...(c ? { a: "x" } : { b: "y" }) }
}
/** Every member requires `n`, so its key is there in every value. */
export function common(w: { readonly n: string | undefined; readonly a: string; readonly b: string }): Common {
  return w
}
/** A union of records with no tag into a wider one: an optional field of the first is under the same rule. */
function wide(): U {
  return { a: 1 }
}
export function wider(): { readonly a: number } | { readonly b: string } | { readonly d: number } {
  return wide()
}
/** A record that is no union keeps its rule: an absent key and one that is `undefined` are one there. */
export function closed(w: Nil): { readonly a: number; readonly b?: string | undefined } {
  return w
}
export function closedMerge(c: boolean): { readonly a: number; readonly b?: string | undefined } {
  return { a: 0, ...(c ? { b: undefined } : {}) }
}
export function widerInList(): readonly ({ readonly a: number } | { readonly b: string } | { readonly d: number })[] {
  const us: readonly U[] = [{ a: 1 }]
  return us
}
interface FullChain {
  readonly v: { a: number; b: string; h: FullChain | undefined }
}
export function fullBelow(b: string | undefined, h: FullChain | undefined): Chained {
  return { a: 0, h, ...(b !== undefined ? { b } : {}) }
}
export function ownBelow(b: string | undefined, h: Chain | undefined): Chained {
  return { a: 0, h, ...(b !== undefined ? { b } : {}) }
}
