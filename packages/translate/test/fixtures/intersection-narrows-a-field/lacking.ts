/** T-P6-438: the record that is stored has no such field, and nothing gives it: no value of Lean is that of Node, which has none either. */
interface A { readonly _tag: "A"; readonly at: number }
interface Bare { readonly at: number }
const isA = (b: Bare): b is Bare & A => b.at >= 0
const sum = (a: A): number => a.at + (a._tag === "A" ? 100 : 200)
export function updated(n: number): number { const b: Bare = { at: n }; if (isA(b)) { const a: A = { ...b, at: 3 }; return sum(a) } return 0 }
export function merged(n: number): number { const b: Bare = { at: n }; const p = { at: 3 }; if (isA(b)) { const a: A = { ...b, ...p }; return sum(a) } return 0 }
export function copied(n: number): number { const b: Bare = { at: n }; if (isA(b)) { const a: A = { ...b }; return sum(a) } return 0 }
interface More { readonly at: number; readonly more: number }
const isMore = (b: Bare): b is Bare & More => b.at >= 0
export function moreUpdated(n: number): number { const b: Bare = { at: n }; if (isMore(b)) { const a: More = { ...b, at: 3 }; return a.more } return 0 }
export function moreMerged(n: number): number { const b: Bare = { at: n }; const p = { at: 3 }; if (isMore(b)) { const a: More = { ...b, ...p }; return a.more } return 0 }
/** The value may have the field all the same: leaving it out of the copy would not be the answer of Node. */
interface Perhaps { readonly at: number; readonly more?: number }
export function moreLeftOut(n: number): number { const wide = { at: n, more: 7 }; const b: Bare = wide; const p = { at: 3 }; if (isMore(b)) { const a: Perhaps = { ...b, ...p }; return a.more ?? 0 } return 0 }
