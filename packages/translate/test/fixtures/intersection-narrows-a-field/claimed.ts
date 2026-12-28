/** T-P6-438: a predicate claims an intersection, and the claim is false for `n > 1`. What it says of a field that a later source of the
 * spread replaces decides nothing, so Lean gives the value of Node there too. */
interface Loose { readonly _tag: string | number; readonly at: number }
interface Wide { readonly _tag: string; readonly at: number | null }
interface Text { readonly _tag: string; readonly at: number }
interface A { readonly _tag: "A"; readonly at: number }
interface Opt { readonly _tag?: "A" }
const isLooseA = (l: Loose): l is Loose & A => l.at >= 0
const isWideA = (w: Wide): w is Wide & A => w._tag !== "none"
const isText = (l: Loose): l is Text => l.at >= 0
const isAt = (b: { readonly at: number }): b is { readonly at: number } & A => b.at >= 0
const loose = (n: number): Loose => ({ _tag: n > 1 ? n : "A", at: n })
const sum = (a: A): number => a.at + (a._tag === "A" ? 100 : 200)

export function tagGiven(n: number): number { const l = loose(n); if (isLooseA(l)) { const a: A = { ...l, _tag: "A" }; return sum(a) } return 0 }
export function allGiven(n: number): number { const l = loose(n); if (isLooseA(l)) { const a = { ...l, at: 5, _tag: "A" as const }; return a.at } return 0 }
export function tagSpread(n: number): number { const l = loose(n); const p = { _tag: "A" as const }; if (isLooseA(l)) { const a: A = { ...l, ...p }; return sum(a) } return 0 }
export function tagInBoth(n: number): number { const l = loose(n); if (isLooseA(l)) { const a: A = { ...l, ...(n > 5 ? { _tag: "A" as const, at: 1 } : { _tag: "A" as const }) }; return sum(a) } return 0 }
export function otherGiven(n: number): number { const w: Wide = { _tag: "A", at: n > 1 ? null : n }; const p = { at: 7 }; if (isWideA(w)) { const a: A = { ...w, ...p }; return sum(a) } return 0 }
/** Both fields are claimed, and only the tag is given again: the other claim is checked, and true. */
export function oneGiven(n: number): number { const w: Wide = { _tag: "A", at: n }; const o: Opt = { _tag: "A" }; if (isWideA(w)) { const a: A = { ...w, ...o }; return sum(a) } return 0 }
export function oneGivenAgain(n: number): number { const w: Wide = { _tag: "A", at: n }; if (isWideA(w)) { const a: A = { ...w, _tag: "A" }; return sum(a) } return 0 }
/** The record that is stored has no tag at all. */
export function tagAdded(n: number): number { const b = { at: n }; const p = { _tag: "A" as const }; if (isAt(b)) { const a: A = { ...b, ...p }; return sum(a) } return 0 }
const isAnyA = (b: { readonly at: number | string }): b is { readonly at: number | string } & A => b.at !== ""
export function untaggedGiven(n: number): number { const b: { readonly at: number | string } = { at: n > 1 ? "q" : n }; if (isAnyA(b)) { const a: A = { ...b, _tag: "A", at: 3 }; return sum(a) } return 0 }
export function untaggedSpread(n: number): number { const b: { readonly at: number | string } = { at: n > 1 ? "q" : n }; const p = { _tag: "A" as const, at: 3 }; if (isAnyA(b)) { const a: A = { ...b, ...p }; return sum(a) } return 0 }
/** A claim that is no intersection. */
export function textGiven(n: number): number { const l = loose(n); if (isText(l)) { const t: Text = { ...l, _tag: "B" }; return t.at } return 0 }
export function textSpread(n: number): number { const l = loose(n); const p = { _tag: "B" }; if (isText(l)) { const t: Text = { ...l, ...p }; return t.at } return 0 }
/** Two fields are claimed and one is given again: the other claim is checked, and true. */
interface Both { readonly _tag: string | number; readonly at: number | null }
const isBothText = (b: Both): b is Text => b.at !== null && b._tag !== 0
export function textOfTwo(n: number): number { const b: Both = { _tag: "A", at: n }; if (isBothText(b)) { const t: Text = { ...b, _tag: "B" }; return t.at } return 0 }
export function textOfTwoSpread(n: number): number { const b: Both = { _tag: "A", at: n }; const p = { _tag: "B" }; if (isBothText(b)) { const t: Text = { ...b, ...p }; return t.at } return 0 }
/** Both records say the same tag, which nothing gives again: it is no part of the claim. */
interface KindLoose { readonly kind: "k"; readonly _tag: string | number; readonly at: number }
interface KindText { readonly kind: "k"; readonly _tag: string; readonly at: number }
const isKindText = (l: KindLoose): l is KindText => l.at >= 0
export function kindKept(n: number): number { const l: KindLoose = { kind: "k", _tag: n > 1 ? n : "A", at: n }; if (isKindText(l)) { const t: KindText = { ...l, _tag: "B" }; return t.at + (t.kind === "k" ? 1 : 2) } return 0 }
export function kindKeptSpread(n: number): number { const l: KindLoose = { kind: "k", _tag: n > 1 ? n : "A", at: n }; const p = { _tag: "B" }; if (isKindText(l)) { const t: KindText = { ...l, ...p }; return t.at + (t.kind === "k" ? 1 : 2) } return 0 }
/** Each branch gives the tag again. */
export function textInBoth(n: number): number { const l = loose(n); if (isText(l)) { const t: Text = { ...l, ...(n > 5 ? { _tag: "B" } : { _tag: "C" }) }; return t.at } return 0 }
/** Only one branch gives the number again, or a field that may be missing: the claim is checked, and true. */
export function atInOne(n: number): number { const w: Wide = { _tag: "A", at: n }; if (isWideA(w)) { const a: A = { ...w, ...(n > 1 ? { at: 1 } : {}) }; return sum(a) } return 0 }
export function atPerhaps(n: number): number { const w: Wide = { _tag: "A", at: n }; const p: { readonly at?: number } = n > 1 ? { at: 1 } : {}; if (isWideA(w)) { const a: A = { ...w, ...p }; return sum(a) } return 0 }
/** Enough conditionals to be written once each; the claimed record is inside one, and what replaces its tag is after it. */
type Many = Text & { readonly a?: number; readonly b?: number; readonly c?: number; readonly d?: number }
export function many(n: number): number {
  const l = loose(n)
  if (!isText(l)) return 0
  const zero: Text = { _tag: "x", at: 0 }
  const m: Many = { ...zero, ...(n > 0 ? { a: 1 } : {}), ...(n > 1 ? { b: 2 } : {}), ...(n > 2 ? { c: 4 } : {}), ...(n >= 0 ? { ...l } : {}), ...(n > 3 ? { d: 8 } : {}), _tag: "B" }
  return m.at + (m.a ?? 0) + (m.b ?? 0) + (m.c ?? 0) + (m.d ?? 0)
}
export function manyElse(n: number): number {
  const l = loose(n)
  if (!isText(l)) return 0
  const zero: Text = { _tag: "x", at: 0 }
  const m: Many = { ...zero, ...(n > 0 ? { a: 1 } : {}), ...(n > 1 ? { b: 2 } : {}), ...(n > 2 ? { c: 4 } : {}), ...(n < 0 ? {} : { ...l }), ...(n > 3 ? { d: 8 } : {}), _tag: "B" }
  return m.at + (m.a ?? 0) + (m.b ?? 0) + (m.c ?? 0) + (m.d ?? 0)
}
