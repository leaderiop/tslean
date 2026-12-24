// T-FLOW-05: every flow site converts, or the declaration is refused. Each function is run in Node (this file is
// imported by the test) and, when it is extracted, in Lean (`flow-conversions.test.ts`).
//
// `noUncheckedIndexedAccess` is on: `xs[i]` is `number | undefined`, so `xs[i]!` unwraps an `Option` (C01.10).

export interface Rule {
  readonly condition: string
  readonly effect: string
}
export interface NotedRule {
  readonly condition: string
  readonly effect: string
  readonly note?: string
}
export interface RA {
  readonly _tag: "A"
}
export type Tag = { readonly _tag: "A"; readonly note?: string } | { readonly _tag: "B" }
export interface Plain {
  readonly n: number
}
export interface Holder {
  readonly inner: NotedRule
  readonly n: number
}
export interface Holder2 {
  readonly inner: Rule
  readonly n: number
}
export interface Cell {
  readonly a: number
}
export interface Cells {
  readonly a: number[]
}
export interface Slot {
  readonly inner?: string
}

// --- the non-null assertion (C01.10) -------------------------------------------------------------------------

export const qNonNull = (r: Rule | undefined): string => r!.condition

export function idxNonNull(a: number[], xs: number[]): number | undefined {
  return a[xs[0]!]
}

export function idxNonNullField(xs: Cell[], i: number): number {
  return xs[i]!.a
}

export function idxNonNullPlus(xs: number[], i: number): number {
  return xs[i]! + 1
}

export function idxNonNullChain(o: Cells | undefined, xs: number[]): number | undefined {
  return o?.a[xs[0]!]
}

export function bangIdentity(x: number): number {
  return x!
}

/** `!` over an option of a record, converted to the declared record at the same time: the parameter `r` is not
 * exact, so reading `note` as absent is refused (R-Exact, TSL-E305). */
export function bangRecord(r: Rule | undefined): string {
  const n: NotedRule = r!
  return n.note ?? n.condition
}

/** The same unwrap and a rebuild that fills no field (the record loses `note`): converts. */
export function bangRecordDrop(r: NotedRule | undefined): string {
  const n: Rule = r!
  return n.condition
}

/** An `as` cast unwraps like `!` (T-FLOW-16, CCR-EL-225): a model failure on `undefined`. Refused TSL-E512 until then. */
export function castOption(x: number | undefined): number {
  return x as number
}

// --- variant injection from a separately declared record --------------------------------------------------

function tagText(u: Tag): string {
  if (u._tag === "A") return u.note ?? "absent"
  return "b"
}

export function qTagExact(n: number): string {
  const ra: RA = { _tag: "A" }
  const u: Tag = ra
  return n > 0 ? tagText(u) : "zero"
}

export function qTagNonExact(r: RA): string {
  const u: Tag = r
  return tagText(u)
}

// --- the whole-local assignment ----------------------------------------------------------------------------

export function assignExact(n: number): string {
  const ra: RA = { _tag: "A" }
  let u: Tag = { _tag: "B" }
  if (n > 0) u = ra
  return tagText(u)
}

export function assignNonExact(r: RA, n: number): string {
  let u: Tag = { _tag: "B" }
  if (n > 0) u = r
  return tagText(u)
}

// --- a spreadMerge `props` field -----------------------------------------------------------------------------

/** The `props` field `inner` lands in a record whose slot has a `note` the value's type lacks: a nested local is
 * not provably exact, so R-Exact refuses it (TSL-E305). */
export function mergeExact(n: number): number {
  const p: Plain = { n: 1 }
  const q: Plain = { n }
  const r: Rule = { condition: "c", effect: "e" }
  const h: Holder = { ...p, ...q, inner: r }
  return h.inner.note === undefined ? h.n : -1
}

export function mergeNonExact(r: Rule, n: number): number {
  const p: Plain = { n: 1 }
  const q: Plain = { n }
  const h: Holder = { ...p, ...q, inner: r }
  return h.inner.note === undefined ? h.n : -1
}

/** The same `props` field with a rebuild that fills no field (`note` is dropped): converts. */
export function mergeDrop(nr: NotedRule, n: number): string {
  const p: Plain = { n: 1 }
  const q: Plain = { n }
  const h: Holder2 = { ...p, ...q, inner: nr }
  return h.inner.condition
}

// --- a logic operand, an array item, an optional slot ------------------------------------------------------

export function logicOperand(a: NotedRule | undefined, b: Rule): string {
  const v: Rule = a ?? b
  return v.condition
}

export function logicOperandAbsent(a: Rule | undefined, b: NotedRule): string {
  const v: NotedRule = a ?? b
  return v.note ?? v.condition
}

export function arrayItem(nr: NotedRule): string {
  const xs: Rule[] = [nr]
  return xs[0]?.condition ?? "none"
}

export function arrayItemAbsent(n: number): string {
  const r: Rule = { condition: "c", effect: "e" }
  const xs: NotedRule[] = [r]
  return n > 0 ? (xs[0]?.note ?? "absent") : "none"
}

export function optionalSlot(s: string): string {
  const o: Slot = { inner: s }
  return o.inner ?? "none"
}

// --- a function value at a calling type of a differing record type ------------------------------------------

// Each function below hands `g` a fresh record. Handing it `r` itself is refused by R-External (T-P3-10, TSL-E309) where
// nothing is known of `g`, as in `applyShared`, private and never called (D-30).
function applyOne(g: (r: NotedRule) => string, r: NotedRule): string {
  return g({ condition: r.condition, effect: r.effect })
}

function applyTwo(g: (r: NotedRule, k: number) => string, r: NotedRule, k: number): string {
  return g({ condition: r.condition, effect: r.effect }, k)
}

function applyShared(g: (r: NotedRule) => string, r: NotedRule): string {
  return g(r)
}

export function etaOne(n: number): string {
  const f = (x: Rule): string => x.condition
  const r: NotedRule = { condition: n > 0 ? "pos" : "neg", effect: "e" }
  return applyOne(f, r)
}

export function etaTwo(n: number): string {
  const f = (x: Rule, k: number): string => (k > 0 ? x.condition : x.effect)
  const r: NotedRule = { condition: "c", effect: "e" }
  return applyTwo(f, r, n)
}

function applyThree(g: (r: NotedRule, k: number, ks: number[]) => string, r: NotedRule): string {
  return g({ condition: r.condition, effect: r.effect }, 1, [2])
}

/** A 1-parameter callback at a 3-parameter calling type of a same-program function: adapted to the declared
 * arity (the extra arguments are dropped, as JavaScript ignores them), never left to Lean's unification. */
export function etaShort(n: number): string {
  const f = (x: Rule): string => x.condition
  const r: NotedRule = { condition: n > 0 ? "pos" : "neg", effect: "e" }
  return applyThree(f, r)
}

// --- an option of a union, narrowed to one variant (F1 of the T-FLOW-05 review) ----------------------------------
//
// The local is declared `Shape | undefined`: the `let` / assignment converts the variant record to the union under
// the option, and a use at the variant unwraps the option and then narrows the union.

export interface Circ {
  readonly kind: "c"
  readonly r: number
}
export type Shape = { readonly kind: "c"; readonly r: number } | { readonly kind: "s"; readonly side: number }

function shapeText(s: Shape): string {
  return s.kind === "c" ? "C" : "S"
}

export function optCond(n: number): string {
  const c: Circ = { kind: "c", r: n }
  const s: Shape | undefined = n > 0 ? c : undefined
  return s === undefined ? "u" : shapeText(s)
}

export function optLetAssign(n: number): string {
  const c: Circ = { kind: "c", r: n }
  let s: Shape | undefined = undefined
  if (n > 0) {
    s = c
  }
  if (s === undefined) return "u"
  return shapeText(s)
}

export function optDirect(n: number): string {
  const c: Circ = { kind: "c", r: n }
  const s: Shape | undefined = c
  if (s === undefined) return "u"
  return shapeText(s)
}

export function optVariantField(n: number): number {
  const c: Circ = { kind: "c", r: n }
  const s: Shape | undefined = n > 0 ? c : undefined
  if (s !== undefined && s.kind === "c") return s.r
  return -1
}

export function optBang(n: number): string {
  const c: Circ = { kind: "c", r: n }
  const s: Shape | undefined = c
  return shapeText(s!)
}

export function optParam(s: Shape | undefined): number {
  if (s !== undefined && s.kind === "c") return s.r
  return -1
}

// --- choices recorded at one type (the review's F2): the accepted, same-width cases --------------------------------

function notedText(r: NotedRule): string {
  return r.condition + (r.note ?? "-")
}

export function sameWidthLet(n: number): string {
  const a: Rule = { condition: "a", effect: "e" }
  const c: Rule = { condition: "c", effect: "e" }
  const m: NotedRule = n > 0 ? a : c
  return notedText(m)
}

export function sameWidthArgument(n: number): string {
  const a: Rule = { condition: "a", effect: "e" }
  const c: Rule = { condition: "c", effect: "e" }
  return notedText(n > 0 ? a : c)
}

export function sameWidthAssign(n: number): string {
  const a: Rule = { condition: "a", effect: "e" }
  const c: Rule = { condition: "c", effect: "e" }
  let m: NotedRule = { condition: "m", effect: "e" }
  m = n > 0 ? a : c
  return notedText(m)
}

/** Both arms are the wide type: nothing is widened. */
export function bothWide(n: number): string {
  const b: NotedRule = { condition: "b", effect: "e", note: "n" }
  const d: NotedRule = { condition: "d", effect: "e" }
  const m: NotedRule = n > 0 ? b : d
  return notedText(m)
}
