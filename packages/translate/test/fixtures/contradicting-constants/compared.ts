// T-P6-572: functions that went from refused to accepted with T-P6-398 and had no comparison with Node, as their fixtures write them, each with
// the calls that a run compares. `nil-key-at-open-union`:
type Built = { a: number; b?: string }
type U = { readonly a: number } | { readonly b: string }
type Pair = { readonly k: "x"; readonly u: { readonly a: number; readonly b?: string | undefined } } | { readonly k: "y"; readonly u: U }
type PairFull = { readonly k: "x"; readonly u: Built } | { readonly k: "y"; readonly u: Full }
type Full = { readonly a: number; readonly b: string }
type Outcome = { readonly ok: true; readonly u: { readonly a: number; readonly b?: string | undefined } } | { readonly ok: false; readonly u: U }
export function variantsApart(c: boolean, b: string | undefined, w: Built): Pair {
  return c ? { k: "x", u: w } : { k: "y", u: { a: 0, ...(b !== undefined ? { b } : {}) } }
}
export function variantsByType(c: boolean, b: string | undefined, p: { readonly k: "x"; readonly u: Built } | { readonly k: "y"; readonly u: Full }): Pair {
  return c ? p : { k: "y", u: { a: 0, ...(b !== undefined ? { b } : {}) } }
}
export function narrowedApart(c: boolean, b: string | undefined, p: PairFull): { readonly v: Pair } {
  if (p.k === "y") return { v: p }
  return { v: c ? p : { k: "y", u: { a: 0, ...(b !== undefined ? { b } : {}) } } }
}
export function booleansApart(c: boolean, b: string | undefined, w: Built): Outcome {
  return c ? { ok: true, u: w } : { ok: false, u: { a: 0, ...(b !== undefined ? { b } : {}) } }
}
export function variantsApart1(): Pair { return variantsApart(true, "s", { a: 1, b: "w" }) }
export function variantsApart2(): Pair { return variantsApart(true, undefined, { a: 2 }) }
export function variantsApart3(): Pair { return variantsApart(false, "s", { a: 1 }) }
export function variantsApart4(): Pair { return variantsApart(false, undefined, { a: 2, b: "w" }) }
export function variantsByType1(): Pair { return variantsByType(true, "s", { k: "x", u: { a: 1, b: "w" } }) }
export function variantsByType2(): Pair { return variantsByType(true, "s", { k: "x", u: { a: 1 } }) }
export function variantsByType3(): Pair { return variantsByType(true, undefined, { k: "y", u: { a: 3, b: "v" } }) }
export function variantsByType4(): Pair { return variantsByType(false, "s", { k: "x", u: { a: 1 } }) }
export function variantsByType5(): Pair { return variantsByType(false, undefined, { k: "x", u: { a: 1 } }) }
export function narrowedApart1(): { readonly v: Pair } { return narrowedApart(true, "s", { k: "y", u: { a: 3, b: "v" } }) }
export function narrowedApart2(): { readonly v: Pair } { return narrowedApart(true, "s", { k: "x", u: { a: 1 } }) }
export function narrowedApart3(): { readonly v: Pair } { return narrowedApart(false, "s", { k: "x", u: { a: 1 } }) }
export function narrowedApart4(): { readonly v: Pair } { return narrowedApart(false, undefined, { k: "x", u: { a: 1, b: "w" } }) }
export function booleansApart1(): Outcome { return booleansApart(true, "s", { a: 1, b: "w" }) }
export function booleansApart2(): Outcome { return booleansApart(true, "s", { a: 1 }) }
export function booleansApart3(): Outcome { return booleansApart(false, "s", { a: 1 }) }
export function booleansApart4(): Outcome { return booleansApart(false, undefined, { a: 1, b: "w" }) }
// `panic-survivors`:
type Both = { readonly _tag: "a"; readonly kind: "x"; readonly n: number } | { readonly _tag: "b"; readonly kind: "y"; readonly s: string }
export const bothKind = (b: Both): string => b.kind
export function bothKind1(): string { return bothKind({ _tag: "a", kind: "x", n: 1 }) + bothKind({ _tag: "b", kind: "y", s: "t" }) }
// `narrowed-nilable-variant`:
type Two = { readonly _tag: "A"; readonly kind: "k"; readonly a: number } | { readonly _tag: "B"; readonly kind: "l" }
export function second(u: Two | undefined): string | undefined { return u?.kind }
export function second1(): string { return (second({ _tag: "A", kind: "k", a: 1 }) ?? "none") + (second({ _tag: "B", kind: "l" }) ?? "none") + (second(undefined) ?? "none") }
// `unknown-field-by-union-key`:
type K = "a" | "b"
type First = { readonly kind: "2"; readonly code: "1" }
type Next = { readonly kind: "1"; readonly code: "2" }
type Codes = First | Next | { readonly kind: "1"; readonly code: "3" }
export function tagOther(k: K, s: Codes, d: Codes): string { const t: { readonly a: Codes; readonly b: Codes } = { a: s, b: d }; if (t[k].code === "3") return ""; const x = t[k]; return x.code }
export function tagOther1(): string { return tagOther("a", { kind: "2", code: "1" }, { kind: "1", code: "3" }) + tagOther("b", { kind: "2", code: "1" }, { kind: "1", code: "2" }) }
export function tagOther2(): string { return `[${tagOther("b", { kind: "2", code: "1" }, { kind: "1", code: "3" })}]` }
// `untagged-presence-test`:
type S = "full" | "long"
type StyleObj = { date: S; time: S } | { date: S } | { time: S }
type Three = { a: number; t: number } | { b: number } | { c: number }
const isDate = (x: StyleObj): x is { date: S } => true
const timed = (x: StyleObj): boolean => "time" in x
export const spreadByPredicate = (x: StyleObj): boolean => (isDate(x) ? timed({ ...x }) : false)
export const spreadAfterTest = (x: StyleObj): StyleObj => ("date" in x ? { ...x } : x)
export const spreadField = (h: { f: StyleObj }): StyleObj => ("date" in h.f ? { ...h.f } : h.f)
export const spreadBeside = (x: StyleObj): StyleObj => ("date" in x ? { ...x, date: "long" } : x)
export const spreadInParens = (x: StyleObj): StyleObj => ("date" in x ? { ...((x)) } : x)
export const spreadNested = (x: StyleObj): StyleObj => ("date" in x ? { ...{ ...x } } : x)
export const spreadSatisfies = (x: StyleObj): StyleObj => ("date" in x ? { ...(x satisfies StyleObj) } : x)
export const spreadConditional = (x: Three, k: boolean): Three => ("a" in x ? x : { ...(k ? x : x) })
function styleText(x: StyleObj): string { return `${"date" in x ? x.date : "-"}${"time" in x ? x.time : "-"}` }
function threeText(x: Three): string { return ("a" in x ? `a${x.a}` : "-") + ("b" in x ? `b${x.b}` : "-") + ("c" in x ? `c${x.c}` : "-") }
export function spreadByPredicate1(): string { return `${spreadByPredicate({ date: "full" })}${spreadByPredicate({ date: "full", time: "long" })}${spreadByPredicate({ time: "long" })}` }
export function spreadAfterTest1(): string { return styleText(spreadAfterTest({ date: "full" })) + styleText(spreadAfterTest({ date: "full", time: "long" })) + styleText(spreadAfterTest({ time: "long" })) }
export function spreadField1(): string { return styleText(spreadField({ f: { date: "full" } })) + styleText(spreadField({ f: { date: "full", time: "long" } })) + styleText(spreadField({ f: { time: "long" } })) }
export function spreadBeside1(): string { return styleText(spreadBeside({ date: "full" })) + styleText(spreadBeside({ date: "full", time: "full" })) + styleText(spreadBeside({ time: "full" })) }
export function spreadInParens1(): string { return styleText(spreadInParens({ date: "full" })) + styleText(spreadInParens({ date: "full", time: "long" })) + styleText(spreadInParens({ time: "long" })) }
export function spreadNested1(): string { return styleText(spreadNested({ date: "full" })) + styleText(spreadNested({ date: "full", time: "long" })) + styleText(spreadNested({ time: "long" })) }
export function spreadSatisfies1(): string { return styleText(spreadSatisfies({ date: "full" })) + styleText(spreadSatisfies({ date: "full", time: "long" })) + styleText(spreadSatisfies({ time: "long" })) }
export function spreadConditional1(): string { return threeText(spreadConditional({ a: 1, t: 2 }, true)) + threeText(spreadConditional({ b: 3 }, true)) + threeText(spreadConditional({ c: 4 }, false)) }
