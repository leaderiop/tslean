// T-FLOW-16 (CCR-EL-225): `x as T` from `Option T` to `T` is the same total unwrap as `x!` (a model failure on `none`).
// Each function is run in Node (this file is imported by the test) and, when it is extracted, in Lean
// (`cast-option-unwrap.test.ts`).
//
// `noUncheckedIndexedAccess` is on, so `xs[i]` is `number | undefined` (an `Option`) and `xs[i] as number` is the
// cast of an option to its payload.

export interface Rule {
  readonly condition: string
  readonly effect: string
}
export interface NotedRule {
  readonly condition: string
  readonly effect: string
  readonly note?: string
}
export interface Hole {
  readonly a: number
}
export type Tag = { readonly _tag: "A"; readonly note?: string } | { readonly _tag: "B" }
export interface RA {
  readonly _tag: "A"
}
export type Shape = { readonly _tag: "Circle"; readonly r: number } | { readonly _tag: "Square"; readonly s: number }

// --- the option-to-payload casts (each a converting row) -------------------------------------------------------

/** An index read cast to its element type. */
export const okAt = (xs: number[], i: number): number => xs[i] as number

/** `Map#get` cast to the value type, used in arithmetic. */
export const getOr = (m: Map<string, number>, k: string): number => (m.get(k) as number) + 1

/** An optional record cast to the record, then a field read. */
export const recField = (r: Rule | undefined): string => (r as Rule).condition

/** The cast is the index of another read: the index is a `JsNum`, never an `Option`. */
export const idx = (a: number[], xs: number[]): number | undefined => a[xs[0] as number]

/** `NonNullable<typeof x>` as the cast target. */
export const nn = (x: number | undefined): number => x as NonNullable<typeof x>

/** An optional array cast to the array. */
export const arr = (xs: number[] | undefined): number => (xs as number[]).length

/** The cast value lands in a `let` of another record declaration (the rebuild after the unwrap drops `note`). */
export const recDrop = (r: NotedRule | undefined): string => {
  const n: Rule = r as NotedRule
  return n.effect
}

/** `x!` and `x as T` side by side: the same unwrap. */
export const bang = (x: number | undefined): number => x!
export const cast = (x: number | undefined): number => x as number

// --- the same unwrap at other positions (each a converting row) ----------------------------------------------------

/** The cast is a call argument. */
export const arg = (xs: number[], i: number): number => Math.abs(xs[i] as number)
/** The cast is initialised into a local (the local is a `number`, not the kept `Option` of an index read). */
export const letCast = (xs: number[], i: number): number => {
  const v = xs[i] as number
  return v + 1
}
/** The cast is a conditional arm: only the taken arm unwraps. */
export const cond = (xs: number[], i: number): number => (i > 0 ? (xs[i] as number) : 0)
/** The cast is the receiver of a further read: an optional array cast, then an element cast. */
export const dbl = (xs: number[] | undefined, i: number): number => (xs as number[])[i] as number
/** The cast is a callback result. */
export const lam = (xs: string[], m: Map<string, number>): number[] => xs.map((x) => m.get(x) as number)
/** The cast is over an optional-chain result. */
export const chain = (o: Hole | undefined): number => o?.a as number
/** An array of optionals: the read is joined to one `Option`, and the cast unwraps it once. */
export const nested = (xs: (number | undefined)[], i: number): number => xs[i] as number
/** A map of records: the value is the record. */
export const retCast = (m: Map<string, Rule>, k: string): Rule => m.get(k) as Rule
/** An option whose absent value is `null`. */
export const nullCast = (x: number | null): number => x as number
/** A string index read. */
export const strCast = (s: string, i: number): string => s[i] as string
/** A union value cast to its own union. */
export const unionCast = (t: Tag | undefined): string => (t as Tag)._tag

// --- shapes the front-end or the exactness check refuses before the translator ---------------------------------

/** The cast fills an optional field the value may carry as an excess key: R-Exact refuses (TSL-E305), as for `r!`. */
export const widenFill = (r: Rule | undefined): string => (r as NotedRule).condition
/** The same, injected into a union variant. */
export const injectCast = (r: RA | undefined): string => {
  const u: Tag = r as RA
  return u._tag
}
/** A type assertion in angle brackets: the same cast as `xs[i] as number` (T-FLOW-23). */
export const angle = (xs: number[], i: number): number => <number>xs[i]
/** A thrown cast value is the thrown-value rule's (TSL-E116 for `Error`). */
export const thrown = (e: Error | undefined): never => {
  throw e as Error
}

// --- the sweep of other `as` shapes (outcome recorded, none changes) --------------------------------------------

/** payload -> option: a widening, the flow converts with `some`. */
export const widen = (x: number): number | undefined => x as number | undefined
/** option -> the same option: the identity. */
export const keep = (x: number | undefined): number | undefined => x as number | undefined
/** the same type. */
export const same = (x: number): number => x as number
/** through `unknown`. */
export const viaUnknown = (x: string): number => x as unknown as number
/** variant narrowing is not an option unwrap: the union-arm projection (T-FLOW-24). */
export const variant = (s: Shape): number => (s as { readonly _tag: "Circle"; readonly r: number }).r
/** `as const`. */
export const literal = (): number => {
  const t = [1, 2] as const
  return t.length
}
/** an array cast to the array type. */
export const arrSame = (xs: number[]): number => (xs as number[]).length
/** a cast over an array cast to its own type, then over an index read of it. */
export const arrElem = (xs: number[]): number => (xs as number[])[0] as number
/** `as any`. */
export const toAny = (x: number): number => x as any
