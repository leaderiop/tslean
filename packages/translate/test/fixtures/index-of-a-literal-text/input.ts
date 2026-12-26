// T-P6-228: an element of a text, and a `for…of` over one, where the checker gives the text a literal type or a union of
// literals. The value is a string, so the read is a string's.

export type Lit = "xyz"
export type Text = string
export type Two = "abc" | "d€"
export interface Held {
  readonly lit: "xyz"
  readonly maybe?: "xyz"
  readonly nil: "xyz" | null
}

// --- an element by its index
export function param(s: "xyz", i: number): string | undefined {
  return s[i]
}
export function alias(s: Lit, i: number): string | undefined {
  return s[i]
}
export function wide(s: Text, i: number): string | undefined {
  return s[i]
}
export function empty(s: "", i: number): string | undefined {
  return s[i]
}
/** Code units: each half of the pair is an element. */
export function units(s: "a😀b", i: number): string | undefined {
  return s[i]
}
export function inPlace(i: number): string | undefined {
  return "xyz"[i]
}
export function orUndefined(s: "xyz" | undefined, i: number): string | undefined {
  return s?.[i]
}
export function orNull(s: "xyz" | null, i: number): string | undefined {
  return s?.[i]
}
export function orBoth(s: Lit | null | undefined, i: number): string | undefined {
  return s?.[i]
}
/** The index throws: it runs only when the receiver is present. */
export function thrown(s: "xyz" | undefined, i: number): string | undefined {
  return s?.[at(i)]
}
export function at(i: number): number {
  if (i < 0) throw new Error("negative")
  return i
}
export function ofField(h: Held, i: number): string | undefined {
  return h.lit[i]
}
export function ofOptionalField(h: Held, i: number): string | undefined {
  return h.maybe?.[i]
}
export function ofNullField(h: Held, i: number): string | undefined {
  return h.nil?.[i]
}
export function ofElement(xs: readonly "xyz"[], i: number): string | undefined {
  return xs[0]?.[i]
}
export function ofTuple(t: readonly [1, "xyz"], i: number): string | undefined {
  return t[1][i]
}
/** A member of an `enum` of texts. */
export enum Coin {
  Head = "head",
}
export function ofMember(s: Coin.Head, i: number): string | undefined {
  return s[i]
}
/** An element of an element. */
export function ofItself(s: "xyz", i: number): string | undefined {
  return s[i]?.[0]
}
/** A `string` the checker narrowed to a literal. */
export function narrowed(s: string, i: number): string | undefined {
  if (s === "xyz") return s[i]
  return "other"
}

// --- the element, tested and narrowed
export function asserted(s: "xyz"): string {
  return s[0]!
}
export function bound(s: "xyz", i: number): number {
  const c = s[i]
  return c === undefined ? 0 : c.length
}
export function tested(s: "xyz"): string {
  return s[0] === "x" ? s[0] : "no"
}
export function orElse(s: "xyz", i: number): string {
  return s[i] ?? "none"
}
export function truthy(s: "xyz", i: number): number {
  return s[i] ? 1 : 0
}
/** Read at `undefined`: the element is checked to be absent. */
export function absent(s: "xyz"): undefined {
  if (s[5] === undefined) return s[5]
  return undefined
}
/** A predicate that is wrong about the element `"x"`. */
export function isGone(x: string | undefined): x is undefined {
  return x === undefined || x === "x"
}
export function claimedGone(s: "xyz"): undefined {
  return isGone(s[0]) ? s[0] : undefined
}

// --- `length`
export function lengthOf(s: Lit): number {
  return s.length
}
export function lengthOfTwo(s: Two): number {
  return s.length
}
export function lengthOfMaybeTwo(s: Two | undefined): number | undefined {
  return s?.length
}

// --- `for…of`, by code points
export function each(s: "a😀b"): string[] {
  const out: string[] = []
  for (const c of s) out.push(c)
  return out
}
export function eachAlias(s: Lit): string[] {
  const out: string[] = []
  for (const c of s) out.push(c)
  return out
}
export function eachOfTwo(s: Two): string[] {
  const out: string[] = []
  for (const c of s) out.push(c)
  return out
}
export function eachInPlace(): string[] {
  const out: string[] = []
  for (const c of "xyz") out.push(c)
  return out
}
export function eachNarrowed(s: string): string[] {
  const out: string[] = []
  if (s === "xyz") for (const c of s) out.push(c)
  return out
}
export function eachOrElse(s: "xyz" | null): string[] {
  const out: string[] = []
  for (const c of s ?? "abc") out.push(c)
  return out
}
/** The binding is written, and the loop left from a nested one. */
export function eachWritten(s: Two): string {
  let last = ""
  outer: for (let c of s) {
    c = c + "!"
    for (const d of [1, 2]) {
      if (c === "b!") break outer
      last = last + c
    }
  }
  return last
}

// --- constants
export const text = "xyz"
export const typed: string = "xyz"
export const element = text[0]
export const first = (text[0] ?? "").length + 1
export const firstTyped = (typed[0] ?? "").length + 1
export const beyond = (text[7] ?? "none").length + 1
export const held: Held = { lit: "xyz", nil: null }
export const ofHeld = (held.lit[1] ?? "").length + 1
export const ofAbsent = (held.nil?.[1] ?? "none").length + 1
