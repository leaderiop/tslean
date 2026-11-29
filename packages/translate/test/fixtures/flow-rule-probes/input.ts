// T-FLOW-19: one end-to-end probe per conversion rule the `flow-conversions` fixture does not name: `result`,
// `thrown`, `slot` and `element`. Each is run in Node (this file is imported by the test) and, when extracted, in Lean
// (`flow-conversions.test.ts`). `NotedRule` has an optional `note` that `Rule` lacks, so landing one at the other is
// the field-by-field rebuild that drops it.

export interface Rule {
  readonly condition: string
  readonly effect: string
}
export interface NotedRule {
  readonly condition: string
  readonly effect: string
  readonly note?: string
}
export interface Slot {
  readonly inner?: string
  readonly n: number
}

// --- result: `return v` and a lambda's expression body land at the enclosing function's declared result ----------

export function resultRule(nr: NotedRule): Rule {
  return nr
}

export function resultLambda(nr: NotedRule): Rule {
  const f = (): Rule => nr
  return f()
}

// --- thrown: `throw v` lands at the function's declared thrown type --------------------------------------------
// The thrown type of a function is the type of what it throws (a function throwing two distinct types is refused,
// TSL-E240), so in extracted programs the thrown conversion is the identity; the test also re-targets the thrown type
// of the extracted TSIR to prove the rule converts.

export function thrownRule(nr: NotedRule, n: number): number {
  if (n > 0) throw nr
  return n
}

/** The thrown operand is the non-null unwrap of an option: the unwrap, then the throw. */
export function thrownUnwrap(nr: NotedRule | undefined): number {
  throw nr!
}

// --- slot: a field of a conditional spread lands at the merged record's slot (optional slot: `Option T`) --------------

export function slotCond(s: string, n: number): Slot {
  const o: Slot = { n, ...(n > 0 ? { inner: s } : {}) }
  return o
}

// --- element: an array-literal item and an array spread land at the element type of an optional-element array -------

export function elementItem(s: string): (string | undefined)[] {
  return [s, undefined]
}

export function elementSpread(xs: string[]): (string | undefined)[] {
  const ys: (string | undefined)[] = [...xs]
  return ys
}

// --- T-FLOW-20: the castTo rule -----------------------------------------------------------------------------------
// `castTo` is the check-only second site of an `assumeCast` operand: it exists only when the cast's target `to`
// differs from the expression's `type`. The front end lowers `x!` and `x as T` with `type` equal to `to` (both the
// type mapped at the node), so no real-TypeScript form reaches the rule (forms tried: `x!`, `x as T` over an option, over
// an option of a related record; the same with the target a related record). These two are the nearest real forms:
// the operand lands at the cast's type by the unwrap (the `self` site), and the test re-targets `to` of the extracted
// TSIR to make a `castTo` site exist (`flow-conversions.test.ts`), then proves the translator does not convert there.

export function castBang(nr: NotedRule | undefined): Rule {
  return nr!
}

export function castRecord(nr: NotedRule | undefined): Rule {
  return nr as Rule
}

// --- T-FLOW-20: the thrown tripwire -------------------------------------------------------------------------------
// Two distinct thrown types are refused (TSL-E240), which is why the `thrown` rule is the identity on real TypeScript.
// The test asserts the refusal; the day it stops, the TSIR-retargeted `thrown` probe is replaced.

export function thrownTwo(nr: NotedRule, r: Rule, n: number): number {
  if (n > 0) throw nr
  if (n < 0) throw r
  return n
}

// --- T-FLOW-20: the spread-merge slot emitter (`spreadReadAt`) ----------------------------------------------------
// A REQUIRED field of a spread source is read into the merged record's slot through the conversion catalogue. The
// `//@ exact` parameters are provably exact, so the front end accepts the widening instead of refusing it TSL-E305.

export interface Counter {
  readonly n: number
}
export interface OptCounter {
  readonly n?: number
}
export interface NotedHolder {
  readonly rule: NotedRule
  readonly k: number
}
export interface RuleHolder {
  readonly rule: Rule
  readonly k: number
}
export interface Holder {
  readonly rule?: Rule
  readonly k: number
}
export interface OptHolder {
  readonly rule?: Rule
}

/** Non-identity, term: a required `n` into the merged record's optional slot is `some`. */
//@ exact a
export function spreadSome(c: boolean, a: Counter): OptCounter {
  return { ...(c ? a : {}) }
}

/** Non-identity, nested: a required `NotedRule` field into an optional `Rule` slot is rebuilt, then `some`. */
//@ exact a
export function spreadRebuild(c: boolean, a: NotedHolder): Holder {
  return { ...(c ? a : { k: 1 }) }
}

/** Non-identity in a multi-source merge: the required base `a.rule` (a `NotedRule`) is rebuilt as the merged `Rule`; the
 * later optional `o.rule` refines it. */
//@ exact a
//@ exact o
export function spreadRebuildMulti(a: NotedHolder, o: OptHolder): Holder {
  return { ...a, ...o }
}

/** Identity: two required sources of one type, the later wins. */
//@ exact a
//@ exact b
export function spreadSame(a: Counter, b: Counter): Counter {
  return { ...a, ...b }
}

/** Two optional sources into an optional slot: the later one, when `some`, wins; otherwise the earlier stays. */
//@ exact a
//@ exact o
export function spreadOptRefine(a: OptCounter, o: OptCounter): OptCounter {
  return { ...a, ...o }
}

export interface OptNotedHolder {
  readonly rule?: NotedRule
  readonly k: number
}

/** Refused TSL-E512: the rebuild would fill `note` with `none`, a position nothing checks for an excess key. */
//@ exact a
export function spreadAbsent(c: boolean, a: RuleHolder): OptNotedHolder {
  return { ...(c ? a : { k: 1 }) }
}

// --- T-FLOW-26: an OPTIONAL spread source's field converts at the merged slot, under the `match`'s `some v` arm --------
// TypeScript types `{ ...a, ...o }` at the reduced field type (`Rule | NotedRule` is `Rule`), so each merge below lands at
// a `Rule` slot, and an optional `NotedRule` payload is rebuilt there (the note is dropped).

/** The C01.20 repro: the later optional `o.rule` (a `NotedRule`) refines the required base `a.rule`. The merge is typed
 * `RuleHolder` (a required slot, `some v => <rebuild v>`) and converts to `Holder` at the return. */
//@ exact a
//@ exact o
export function spreadOptRebuild(a: RuleHolder, o: OptNotedHolder): Holder {
  return { ...a, ...o }
}

/** The same merge at its own type: a required `Rule` slot. */
//@ exact a
//@ exact o
export function spreadOptRebuildReq(a: RuleHolder, o: OptNotedHolder): RuleHolder {
  return { ...a, ...o }
}

/** The optional-slot twin: the earlier value is the optional `a.rule`, and `o.rule` refines it under `some`. */
//@ exact a
//@ exact o
export function spreadOptRebuildOpt(a: Holder, o: OptNotedHolder): Holder {
  return { ...a, ...o }
}

/** An optional slot whose FIRST source is an optional `NotedRule` (nothing earlier: `none => none`), refined by `o.rule`. */
//@ exact a
//@ exact o
export function spreadOptFirst(a: OptNotedHolder, o: Holder): Holder {
  return { ...a, ...o }
}

/** The optional-slot twin under a conditional spread: the branch that spreads `o` rebuilds its payload. */
//@ exact a
//@ exact o
export function spreadOptWhen(c: boolean, a: Holder, o: OptNotedHolder): Holder {
  return { ...a, ...(c ? o : { k: 1 }) }
}

/** Identity control: an optional source of the slot's own type is the payload itself (`some v => v`). */
//@ exact a
//@ exact o
export function spreadOptSame(a: RuleHolder, o: Holder): RuleHolder {
  return { ...a, ...o }
}

/** Tripwire: a `Rule` payload of an optional source cannot reach a `NotedRule` slot from real TypeScript. The merge is
 * typed at the reduced `Rule` slot, and its widening to `OptNotedHolder` is refused by the front (TSL-E305, R-Exact). */
//@ exact a
//@ exact o
export function spreadOptAbsent(a: OptNotedHolder, o: Holder): OptNotedHolder {
  return { ...a, ...o }
}
